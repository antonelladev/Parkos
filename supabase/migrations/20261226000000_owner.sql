create table public.driver_profiles (
 user_id uuid primary key references auth.users on delete cascade default auth.uid(),
 display_name text not null check(char_length(display_name) between 2 and 60 and display_name !~ '^[[:space:]]|[[:space:]]$'),
 vehicle_plate text check(vehicle_plate ~ '^[A-Z0-9-]{2,12}$'),
 phone text check(phone ~ '^[+]?[0-9]{7,15}$'),
 updated_at timestamptz not null default now()
);
create table public.listing_photos (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, listing_id uuid not null,
 position smallint not null check(position between 0 and 5), unique(listing_id,position),
 image bytea not null check(octet_length(image) between 1 and 1048576),
 mime text not null check(mime in ('image/jpeg','image/png')),
 created_at timestamptz not null default now(), is_demo boolean not null,
 foreign key(organization_id,listing_id) references public.listings(organization_id,id)
);
do $$ declare t text; begin
 foreach t in array array['driver_profiles','listing_photos'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('alter table public.%I force row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('create policy api_only on public.%I as restrictive to authenticated using(session_user in (''parkos_api'',''postgres''))',t);
 end loop;
end $$;
grant select,insert(display_name,vehicle_plate,phone),update(display_name,vehicle_plate,phone,updated_at) on public.driver_profiles to authenticated;
grant select,delete,insert(organization_id,listing_id,position,image,mime,is_demo),update(image,mime) on public.listing_photos to authenticated;
create policy titular on public.driver_profiles to authenticated using(user_id=auth.uid());
create policy manage on public.listing_photos to authenticated using(app.has_permission(organization_id,'listings.manage'));

create function app.public_photos(lid uuid,pos int) returns table("position" smallint,image bytea,mime text,demo boolean)
language sql stable security definer set search_path=pg_catalog as $$
 select p.position,case when pos is not null then p.image end,p.mime,p.is_demo
 from public.listings l join public.listing_photos p on (p.organization_id,p.listing_id)=(l.organization_id,l.id)
 where session_user in ('postgres','parkos_api') and auth.uid() is not null and l.id=lid and l.status='published'
 and (pos is null or p.position=pos)
$$;
create function app.owner_driver(org uuid,bid uuid) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('displayName',coalesce(p.display_name,'Conductor sin nombre'),'vehiclePlate',p.vehicle_plate,
 'completedVisits',(select count(*) from public.bookings v where v.driver_id=b.driver_id and v.checked_out_at is not null))
 || case when b.status='confirmed' and p.phone is not null then jsonb_build_object('phone',p.phone) else '{}'::jsonb end
 from public.bookings b left join public.driver_profiles p on p.user_id=b.driver_id
 where session_user in ('postgres','parkos_api') and b.organization_id=org and b.id=bid and app.has_permission(org,'bookings.manage')
$$;
create function app.demo_driver() returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'parkos_demo'='true')
$$;
revoke all on function app.public_photos(uuid,int),app.owner_driver(uuid,uuid),app.demo_driver() from public,anon,service_role;
grant execute on function app.public_photos(uuid,int),app.owner_driver(uuid,uuid),app.demo_driver() to authenticated;
create or replace function app.market_event() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare metadata jsonb := '{}'; kind text; resource uuid; event text; demo boolean; org uuid;
begin
   resource=new.id; org=new.organization_id; demo=new.is_demo;
   if tg_table_name='listing_photos' then     kind='listing'; resource=coalesce(new.listing_id,old.listing_id); org=coalesce(new.organization_id,old.organization_id); demo=coalesce(new.is_demo,old.is_demo);     event=case when tg_op='DELETE' then 'listing.photo_removed' else 'listing.photo_added' end;   elsif tg_table_name='listings' then
     kind='listing'; event=case when tg_op='INSERT' then 'listing.created' else 'listing.updated' end;
   elsif tg_table_name='booking_payments' then kind='booking'; resource=new.booking_id; event='booking.payment_'||new.status;
   elsif tg_nargs=1 then kind='booking'; event=tg_argv[0];
   else
     kind='booking'; event='booking.'||new.status;
   end if;
 if event not in ('listing.photo_added','listing.photo_removed','listing.created','listing.updated','booking.requested','booking.confirmed','booking.rejected','booking.cancelled','booking.expired','booking.payment_submitted','booking.payment_accepted','booking.payment_rejected','booking.checked_in','booking.checked_out') then
  raise exception 'Evento inválido';
 end if;
 if event='booking.expired' then metadata=jsonb_build_object('actor','system'); end if;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,data,request_id)
 values(org,case when event='booking.expired' then '00000000-0000-0000-0000-000000000000'::uuid else auth.uid() end,
 event,kind,resource,metadata,nullif(current_setting('app.request_id',true),''));
 insert into public.outbox_events(organization_id,type,payload)
 values(org,event,jsonb_build_object(kind||'Id',resource,'demo',demo)||metadata);
 return new;
end $$;
create trigger photo_event after insert or update or delete on public.listing_photos for each row execute function app.market_event();
