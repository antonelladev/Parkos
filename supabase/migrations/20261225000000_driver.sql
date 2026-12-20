begin;
alter table public.bookings add unique(organization_id,id),
 add checked_in_at timestamptz, add checked_out_at timestamptz,
 add check_in_distance_m integer check(check_in_distance_m between 0 and 200),
 add final_cents bigint check(final_cents>=quoted_cents),
 add check((checked_in_at is null)=(check_in_distance_m is null) and
 (checked_out_at is null)=(final_cents is null) and
 (checked_in_at is null or status='confirmed') and
 (checked_out_at is null or (checked_in_at is not null and checked_out_at>=checked_in_at)));
grant update(checked_in_at,checked_out_at,check_in_distance_m,final_cents) on public.bookings to authenticated;
create table public.payment_qr_codes(
 organization_id uuid not null references public.organizations, facility_id uuid not null, primary key(organization_id,facility_id),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 image bytea not null check(octet_length(image) between 1 and 1048576),
 mime text not null check(mime in ('image/jpeg','image/png')), updated_at timestamptz not null default now(), is_demo boolean not null);
create table public.booking_payments(
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations, booking_id uuid not null,
 foreign key(organization_id,booking_id) references public.bookings(organization_id,id),
 kind text not null check(kind in ('booking','overtime')), unique(booking_id,kind),
 amount_cents bigint not null check(amount_cents>=0), currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 status text not null default 'pending' check(status in ('pending','submitted','accepted','rejected')),
 proof bytea check(octet_length(proof) between 1 and 1572864), proof_mime text check(proof_mime in ('image/jpeg','image/png')),
 submitted_at timestamptz, decided_at timestamptz, decided_by uuid references auth.users,is_demo boolean not null,
 check((status='pending')=(proof is null) and (proof is null)=(proof_mime is null) and (proof is null)=(submitted_at is null)));
create index booking_payments_scope on public.booking_payments(organization_id,booking_id);
do $$
declare t text;
begin
 foreach t in array array['payment_qr_codes','booking_payments'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('alter table public.%I force row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('create policy api_only on public.%I as restrictive to authenticated using(session_user in (''parkos_api'',''postgres'')) with check(session_user in (''parkos_api'',''postgres''))',t);
 end loop;
end $$;
grant select,insert(organization_id,facility_id,image,mime,is_demo),update(image,mime,updated_at) on public.payment_qr_codes to authenticated;
grant select,update(status,proof,proof_mime) on public.booking_payments to authenticated;
create policy manage on public.payment_qr_codes to authenticated using(app.has_permission(organization_id,'listings.manage'));
create policy related on public.booking_payments to authenticated using(app.has_permission(organization_id,'bookings.manage') or exists(
 select 1 from public.bookings b where b.organization_id=booking_payments.organization_id and b.id=booking_id and b.driver_id=auth.uid()));
-- El permiso de visita no debe permitir confirmar la propia solicitud ni mezclar
-- un cambio de estado con el registro de una entrada.
create policy visit on public.bookings for update to authenticated
 using(driver_id=auth.uid() and status='confirmed')
 with check(driver_id=auth.uid() and status='confirmed');

create function app.guard_visit() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.status<>old.status then
   if old.checked_in_at is not null or new.checked_in_at is not null
      or (new.status='confirmed' and not app.has_permission(new.organization_id,'bookings.manage')) then
     raise exception 'Reserva inválida' using errcode='P4009';
   end if;
   return new;
 end if;
 if auth.uid() is distinct from old.driver_id or old.status<>'confirmed' or old.checked_out_at is not null then
   raise exception 'Visita inválida' using errcode='P4009';
 end if;
 if old.checked_in_at is null then
   if new.checked_in_at is null or new.checked_out_at is not null
     or new.checked_in_at < lower(old.period)-interval '15 minutes'
     or new.checked_in_at >= upper(old.period)
     or not exists(select from public.booking_payments p
       where p.organization_id=old.organization_id and p.booking_id=old.id
       and p.kind='booking' and p.status='accepted') then
     raise exception 'Entrada inválida' using errcode='P4009';
   end if;
 elsif new.checked_out_at is null or new.checked_in_at is distinct from old.checked_in_at
   or new.check_in_distance_m is distinct from old.check_in_distance_m then
   raise exception 'Salida inválida' using errcode='P4009';
 end if;
 return new;
end $$;
create trigger guard_visit before update of status,checked_in_at,checked_out_at,check_in_distance_m,final_cents
 on public.bookings for each row execute function app.guard_visit();

-- Cubrir también confirmaciones anteriores a M-L2.
insert into public.booking_payments(organization_id,booking_id,kind,amount_cents,currency,is_demo)
 select organization_id,id,'booking',quoted_cents,currency,is_demo from public.bookings where status='confirmed';
create function app.payment_due() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_op='UPDATE' and old.status<>'confirmed' and new.status='confirmed' then
 insert into public.booking_payments(organization_id,booking_id,kind,amount_cents,currency,is_demo)
 values(new.organization_id,new.id,'booking',new.quoted_cents,new.currency,new.is_demo);
 elsif new.final_cents>new.quoted_cents then
 insert into public.booking_payments(organization_id,booking_id,kind,amount_cents,currency,is_demo)
 values(new.organization_id,new.id,'overtime',new.final_cents-new.quoted_cents,new.currency,new.is_demo);
 end if;
 return new;
end $$;
create trigger due after update of status,final_cents on public.bookings for each row execute function app.payment_due();
create function app.payment_transition() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.status in ('pending','rejected') and new.status='submitted' and exists(select from public.bookings where organization_id=new.organization_id and id=new.booking_id and driver_id=auth.uid() and status='confirmed') then
 new.submitted_at=clock_timestamp(); new.decided_at=null; new.decided_by=null;
 elsif old.status='submitted' and new.status in ('accepted','rejected') and app.has_permission(new.organization_id,'bookings.manage') and new.proof=old.proof and new.proof_mime=old.proof_mime then
 new.decided_at=clock_timestamp(); new.decided_by=auth.uid();
 else raise exception 'Pago inválido' using errcode='P4009'; end if;
 return new;
end $$;
create trigger transition before update on public.booking_payments for each row execute function app.payment_transition();
create or replace function app.market_event() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare metadata jsonb := '{}'; kind text; resource uuid; event text; demo boolean; org uuid;
begin
   resource=new.id; org=new.organization_id; demo=new.is_demo;
   if tg_table_name='listings' then
     kind='listing'; event=case when tg_op='INSERT' then 'listing.created' else 'listing.updated' end;
   elsif tg_table_name='booking_payments' then kind='booking'; resource=new.booking_id; event='booking.payment_'||new.status;
   elsif tg_nargs=1 then kind='booking'; event=tg_argv[0];
   else
     kind='booking'; event='booking.'||new.status;
   end if;
 if event not in ('listing.created','listing.updated','booking.requested','booking.confirmed','booking.rejected','booking.cancelled','booking.expired','booking.payment_submitted','booking.payment_accepted','booking.payment_rejected','booking.checked_in','booking.checked_out') then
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
create trigger paid after update of status on public.booking_payments for each row execute function app.market_event();
create trigger arrival after update of checked_in_at on public.bookings for each row execute function app.market_event('booking.checked_in');
create trigger departure after update of checked_out_at on public.bookings for each row execute function app.market_event('booking.checked_out');
create function app.driver_qr(bid uuid) returns table(image bytea,mime text,demo boolean) language sql stable security definer set search_path=pg_catalog as $$
 select q.image,q.mime,q.is_demo from public.payment_qr_codes q join public.bookings b using(organization_id,facility_id)
 where session_user in ('postgres','parkos_api') and b.id=bid and b.driver_id=auth.uid() and b.status='confirmed'
$$;
create function app.driver_rate(bid uuid) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('free_minutes',t.free_minutes,'fraction_minutes',t.fraction_minutes,'fraction_cents',t.fraction_cents::text,'hour_cents',t.hour_cents::text,'day_cents',t.day_cents::text,'currency',t.currency)
 from public.tariff_versions t join public.bookings b on b.organization_id=t.organization_id and b.tariff_version_id=t.id
 where session_user in ('postgres','parkos_api') and b.id=bid and b.driver_id=auth.uid() and b.status='confirmed'
$$;
create function app.space_reserved(org uuid,sid uuid) returns boolean language sql security definer set search_path=pg_catalog as $$
 select session_user in ('postgres','parkos_api') and (app.has_permission(org,'sessions.operate') or app.has_permission(org,'spaces.manage')) and exists(
 select from public.bookings where organization_id=org and space_id=sid and status='confirmed' and lower(period)<=clock_timestamp()+interval '15 minutes' and upper(period)>clock_timestamp())
$$;
revoke all on function app.guard_visit(),app.payment_due(),app.payment_transition(),app.driver_rate(uuid),app.driver_qr(uuid),app.space_reserved(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function app.driver_rate(uuid),app.driver_qr(uuid),app.space_reserved(uuid,uuid) to authenticated;

create or replace function app.lock_listing(lid uuid) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare site uuid; org uuid;
begin
 if session_user not in ('postgres','parkos_api') or auth.uid() is null then return null; end if;
 select facility_id,organization_id into site,org from public.listings where id=lid and status='published';
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(site::text,0));
 update public.bookings set status='expired' where organization_id=org and facility_id=site and status='requested' and expires_at<=clock_timestamp();
 return exists(select from public.memberships m
 where m.organization_id=org and m.user_id=auth.uid());
end $$;

create function app.booking_title(bid uuid) returns text language sql stable security definer set search_path=pg_catalog as $$
 select l.title from public.bookings b join public.listings l on l.organization_id=b.organization_id and l.id=b.listing_id
 where session_user in ('postgres','parkos_api') and b.id=bid and
 (b.driver_id=auth.uid() or app.has_permission(b.organization_id,'bookings.manage'))
$$;
revoke all on function app.booking_title(uuid) from public,anon,service_role;
grant execute on function app.booking_title(uuid) to authenticated;
create index driver_pages on public.bookings(driver_id,created_at desc,id desc);
create index managed_pages on public.bookings(organization_id,created_at desc,id desc);
commit;
