begin;
create extension if not exists btree_gist;
insert into public.permissions values ('listings.manage','Gestionar publicaciones'),('bookings.manage','Gestionar reservas');
insert into public.role_permissions select r.id,p.key from public.roles r cross join public.permissions p
 where r.key in ('owner','admin') and p.key in ('listings.manage','bookings.manage');

create table public.listings(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 vehicle_type text not null check(vehicle_type in ('car','truck','motorcycle')),
 title text not null check(length(title) between 3 and 80),
 description text not null default '' check(length(description)<=1000),
 address text not null check(length(trim(address))>0),
 lat numeric(9,6) not null check(lat between -90 and 90),
 lng numeric(9,6) not null check(lng between -180 and 180),
 status text not null default 'draft' check(status in ('draft','published','paused')),
 is_demo boolean not null,
 created_at timestamptz not null default now(),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 unique(organization_id,id), unique(organization_id,facility_id,id,vehicle_type), unique(facility_id,vehicle_type)
);
create index listing_search on public.listings(status,lat,lng);
create table public.listing_windows(
 organization_id uuid not null references public.organizations,
 listing_id uuid not null,
 weekday smallint not null check(weekday between 0 and 6),
 starts_at time not null, ends_at time not null check(starts_at<ends_at),
 primary key(organization_id,listing_id,weekday,starts_at),
 foreign key(organization_id,listing_id) references public.listings(organization_id,id),
 exclude using gist(listing_id with =,weekday with =,tsrange(date '2000-01-01'+starts_at,date '2000-01-01'+ends_at) with &&)
);
create table public.bookings(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null, listing_id uuid not null, space_id uuid not null, vehicle_type text not null,
 driver_id uuid not null default auth.uid() references auth.users,
 period tstzrange not null check(not isempty(period) and lower_inc(period) and not upper_inc(period)
   and not upper_inf(period) and upper(period)-lower(period) between interval '30 minutes' and interval '168 hours'),
 status text not null default 'requested' check(status in ('requested','confirmed','rejected','cancelled','expired')),
 expires_at timestamptz not null default clock_timestamp()+interval '15 minutes',
 quoted_cents bigint not null check(quoted_cents>=0), currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 tariff_version_id uuid not null, is_demo boolean not null,
 created_at timestamptz not null default clock_timestamp(), decided_at timestamptz, decided_by uuid references auth.users,
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 foreign key(organization_id,facility_id,listing_id,vehicle_type) references public.listings(organization_id,facility_id,id,vehicle_type),
 foreign key(organization_id,facility_id,space_id,vehicle_type) references public.spaces(organization_id,facility_id,id,vehicle_type),
 foreign key(organization_id,facility_id,tariff_version_id,vehicle_type) references public.tariff_versions(organization_id,facility_id,id,vehicle_type),
 exclude using gist(space_id with =,period with &&) where(status in ('requested','confirmed'))
);
create index booking_scope on public.bookings(organization_id,facility_id,status,expires_at);
create index booking_driver on public.bookings(driver_id);
do $$
declare t text;
begin
 foreach t in array array['listings','listing_windows','bookings'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('alter table public.%I force row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('create policy api_only on public.%I as restrictive to authenticated using(session_user in (''parkos_api'',''postgres'')) with check(session_user in (''parkos_api'',''postgres''))',t);
 end loop;
end $$;
grant select on public.listings,public.listing_windows,public.bookings to authenticated;
grant insert(organization_id,facility_id,vehicle_type,title,description,address,lat,lng,status,is_demo),
 update(title,description,address,lat,lng,status,vehicle_type) on public.listings to authenticated;
grant insert(organization_id,listing_id,weekday,starts_at,ends_at),delete on public.listing_windows to authenticated;
grant insert(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo),
 update(status) on public.bookings to authenticated;
create policy manage on public.listings to authenticated using(app.has_permission(organization_id,'listings.manage'))
 with check(app.has_permission(organization_id,'listings.manage') and exists(select from public.facilities f where f.organization_id=listings.organization_id and f.id=listings.facility_id and f.is_demo=listings.is_demo));
create policy manage on public.listing_windows to authenticated using(app.has_permission(organization_id,'listings.manage'));
create policy visible on public.bookings for select to authenticated using(driver_id=auth.uid() or app.has_permission(organization_id,'bookings.manage'));
create policy request on public.bookings for insert to authenticated with check(driver_id=auth.uid() and status='requested');
create policy decide on public.bookings for update to authenticated using(driver_id=auth.uid() or app.has_permission(organization_id,'bookings.manage'))
 with check((driver_id=auth.uid() and status='cancelled') or (app.has_permission(organization_id,'bookings.manage') and status in ('confirmed','rejected')));

create function app.booking_transition() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if not ((old.status='requested' and (
    (new.status='expired' and old.expires_at<=clock_timestamp()) or
    (new.status in ('confirmed','rejected') and old.expires_at>clock_timestamp())))
    or (old.status in ('requested','confirmed') and new.status='cancelled' and lower(old.period)>clock_timestamp()
        and (old.status='confirmed' or old.expires_at>clock_timestamp()))) then
   raise exception 'Transición inválida' using errcode='P4009';
 end if;
 new.decided_at=clock_timestamp();
 new.decided_by=case when new.status<>'expired' then auth.uid() end;
 return new;
end $$;
create trigger transition before update of status on public.bookings for each row execute function app.booking_transition();

-- Solo los triggers construyen los eventos del marketplace. Ningún texto del usuario entra al payload.
create function app.market_event() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare kind text; resource uuid; event text; demo boolean; org uuid;
begin
   resource=new.id; org=new.organization_id; demo=new.is_demo;
   if tg_table_name='listings' then
     kind='listing'; event=case when tg_op='INSERT' then 'listing.created' else 'listing.updated' end;
   else
     kind='booking'; event='booking.'||new.status;
   end if;
 if event not in ('listing.created','listing.updated','booking.requested','booking.confirmed','booking.rejected','booking.cancelled','booking.expired') then
  raise exception 'Evento inválido';
 end if;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,data,request_id)
 values(org,auth.uid(),event,kind,resource,'{}',nullif(current_setting('app.request_id',true),''));
 insert into public.outbox_events(organization_id,type,payload)
 values(org,event,jsonb_build_object(kind||'Id',resource,'demo',demo));
 return new;
end $$;
revoke all on function app.market_event(),app.booking_transition() from public,anon,authenticated,service_role;
create trigger market_event after insert or update on public.listings for each row execute function app.market_event();
create trigger market_event after insert or update of status on public.bookings for each row execute function app.market_event();

-- Acceso transversal limitado al API. La ubicación exacta solo se entrega al conductor confirmado.
create function app.booking_location(bid uuid) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('address',l.address,'lat',l.lat,'lng',l.lng)
 from public.bookings b join public.listings l on l.organization_id=b.organization_id and l.id=b.listing_id
 where session_user in ('postgres','parkos_api') and b.id=bid and b.driver_id=auth.uid() and b.status='confirmed'
$$;
create function app.lock_listing(lid uuid) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare site uuid; org uuid;
begin
 if session_user not in ('postgres','parkos_api') or auth.uid() is null then return null; end if;
 select facility_id,organization_id into site,org from public.listings where id=lid and status='published';
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(site::text,0));
 update public.bookings set status='expired' where organization_id=org and facility_id=site and status='requested' and expires_at<=clock_timestamp();
 return exists(select from public.memberships m join public.roles r on r.organization_id=m.organization_id and r.id=m.role_id
 where m.organization_id=org and m.user_id=auth.uid() and r.key='owner');
end $$;

-- Las ventanas se proyectan sobre cada fecha local antes de unir rangos contiguos.
create function app.local_window(day_date date, opens time, closes time, zone_name text)
returns tstzrange language sql stable strict set search_path=pg_catalog as $$
 select case when lo<hi then tstzrange(lo,hi) else 'empty'::tstzrange end
 from (select (day_date+opens) at time zone zone_name lo,(day_date+closes) at time zone zone_name hi) bounds
$$;
revoke all on function app.local_window(date,time,time,text) from public,anon,authenticated,service_role;

create function app.market_options(lid uuid, a timestamptz, b timestamptz, x float8, y float8, radius float8, vehicle text)
returns table(id uuid,organization_id uuid,facility_id uuid,title text,vehicle_type text,is_demo boolean,
 approx_lat float8,approx_lng float8,distance float8,space_id uuid,tariff_id uuid,currency text,
 free_minutes int,fraction_minutes int,fraction_cents bigint,hour_cents bigint,day_cents bigint)
language sql stable security definer set search_path=pg_catalog as $$
 select l.id,l.organization_id,l.facility_id,l.title,l.vehicle_type,l.is_demo,
 round(l.lat,3)::float8,round(l.lng,3)::float8,d.km,s.id,t.id,t.currency::text,
 t.free_minutes::int,t.fraction_minutes::int,t.fraction_cents,t.hour_cents,t.day_cents
 from public.listings l join public.facilities f on f.organization_id=l.organization_id and f.id=l.facility_id
 cross join lateral (select 6371*acos(least(1.0,greatest(-1.0,
 sin(radians(x))*sin(radians(round(l.lat,3)))+cos(radians(x))*cos(radians(round(l.lat,3)))*cos(radians(y-round(l.lng,3)))))) km)d
 cross join lateral (select v.* from public.tariff_versions v where v.organization_id=l.organization_id and v.facility_id=l.facility_id and v.vehicle_type=l.vehicle_type order by v.version desc limit 1)t
 cross join lateral (select p.id from public.spaces p where p.organization_id=l.organization_id and p.facility_id=l.facility_id
 and p.vehicle_type=l.vehicle_type and p.status='active'
 and not exists(select from public.parking_sessions h where h.organization_id=l.organization_id and h.space_id=p.id and h.status='open')
 and not exists(select from public.bookings z where z.organization_id=l.organization_id and z.space_id=p.id and z.period && tstzrange(a,b)
 and (z.status='confirmed' or (z.status='requested' and z.expires_at>statement_timestamp())))
 order by p.id limit 1)s
 where session_user in ('postgres','parkos_api') and auth.uid() is not null and l.status='published'
 and (lid is null or l.id=lid) and (vehicle is null or l.vehicle_type=vehicle)
 and (radius is null or d.km<=radius) and a>statement_timestamp() and b-a between interval '30 minutes' and interval '168 hours'
 and (select range_agg(app.local_window(local_day,w.starts_at,w.ends_at,f.timezone))
 from generate_series(0,8) n cross join lateral (select (a at time zone f.timezone)::date+n local_day) days
 join public.listing_windows w on w.organization_id=l.organization_id and w.listing_id=l.id and w.weekday=extract(dow from local_day))
 @> tstzrange(a,b)
 order by d.km,l.id limit 50
$$;
revoke all on function app.market_options(uuid,timestamptz,timestamptz,float8,float8,float8,text),app.lock_listing(uuid),app.booking_location(uuid) from public,anon,service_role;
grant execute on function app.market_options(uuid,timestamptz,timestamptz,float8,float8,float8,text),app.lock_listing(uuid),app.booking_location(uuid) to authenticated;
create or replace function app.create_organization(name text, slug text) returns uuid
language plpgsql security definer set search_path = pg_catalog as $$
declare
  org uuid;
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Se requiere usuario' using errcode = '42501';
  end if;
  insert into public.organizations(name, slug) values ($1, $2) returning id into org;
  insert into public.roles(organization_id, key, name, is_system)
    select org, k, initcap(k), true from unnest(array['owner','admin','operator','cashier','auditor']) k;
  insert into public.role_permissions
    select r.id, p.key from public.roles r cross join public.permissions p
    where r.organization_id = org and (
      (r.key in ('owner','admin','operator','cashier','auditor') and p.key='sessions.read')
      or (r.key in ('owner','admin','operator','cashier') and p.key in ('sessions.operate','payments.collect'))
      or (r.key in ('owner','admin') and p.key in ('spaces.manage','tariffs.manage','shifts.read_all','listings.manage','bookings.manage'))
      or p.key = 'facilities.read'
      or (r.key = 'owner' and p.key = 'org.manage')
      or (r.key in ('owner','admin') and p.key in ('members.manage','facilities.manage'))
      or (r.key in ('owner','admin','auditor') and p.key in ('audit.read','dashboard.read'))
    );
  insert into public.memberships
    select org, actor, id from public.roles where organization_id = org and key = 'owner';
  perform app.audit(org,'organization.created','organization',org,'{}',nullif(current_setting('app.request_id',true),''));
  perform app.emit(org,'organization.created',jsonb_build_object('organizationId',org));
  return org;
end $$;
commit;

