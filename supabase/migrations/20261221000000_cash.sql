begin;
create table public.cash_shifts(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 cashier_id uuid not null default auth.uid() references auth.users,
 status text not null default 'open',
 opening_float_cents bigint not null check(opening_float_cents>=0),
 currency char(3) not null,
 opened_at timestamptz not null default clock_timestamp(),
 closed_at timestamptz,
 counted_cents bigint check(counted_cents>=0),
 expected_cash_cents bigint check(expected_cash_cents>=0),
 difference_cents bigint check(difference_cents=counted_cents-expected_cash_cents),
 closing_note text check(length(closing_note)<=500),
 check((status='open' and num_nonnulls(closed_at,counted_cents,expected_cash_cents,difference_cents,closing_note)=0)
 or (status='closed' and num_nulls(closed_at,counted_cents,expected_cash_cents,difference_cents)=0)),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 unique(organization_id,facility_id,id)
);
create unique index open_shift on public.cash_shifts(facility_id,cashier_id) where status='open';
create table public.payments(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 session_id uuid not null references public.parking_sessions,
 shift_id uuid not null,
 method text not null check(method in ('cash','qr_simulated')),
 is_simulated boolean not null check(is_simulated=(method='qr_simulated')),
 status text not null check(status in ('pending','succeeded','cancelled')),
 amount_cents bigint not null check(amount_cents>0),
 received_cents bigint,
 change_cents bigint,
 provider_reference text unique,
 created_by uuid not null default auth.uid() references auth.users,
 created_at timestamptz not null default clock_timestamp(),
 confirmed_at timestamptz,
 check((status='succeeded')=(confirmed_at is not null)),
 check((method='cash' and status='succeeded' and provider_reference is null and received_cents is not null and change_cents is not null and received_cents>=amount_cents and change_cents=received_cents-amount_cents)
 or (is_simulated and provider_reference is not null and received_cents is null and change_cents is null)),
 foreign key(organization_id,facility_id,shift_id) references public.cash_shifts(organization_id,facility_id,id),
 unique(organization_id,facility_id,id)
);
create unique index active_payment on public.payments(session_id) where status in ('pending','succeeded');
create index shift_payments on public.payments(organization_id,facility_id,shift_id);
create table public.provider_events(
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 event_id text primary key,
 payment_id uuid not null,
 received_at timestamptz not null default clock_timestamp(),
 foreign key(organization_id,facility_id,payment_id) references public.payments(organization_id,facility_id,id)
);
create index provider_payment on public.provider_events(organization_id,facility_id,payment_id);
do $$
declare t text;
begin
 foreach t in array array['cash_shifts','payments','provider_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('alter table public.%I force row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;
grant select,insert(organization_id,facility_id,opening_float_cents,currency),update(status,closed_at,counted_cents,expected_cash_cents,difference_cents,closing_note) on public.cash_shifts to authenticated;
grant select,insert(organization_id,facility_id,session_id,shift_id,method,is_simulated,status,amount_cents,received_cents,change_cents,provider_reference,confirmed_at),update(status) on public.payments to authenticated;
create policy shift_read on public.cash_shifts for select to authenticated using(app.has_permission(organization_id,'shifts.read_all') or (cashier_id=auth.uid() and app.has_permission(organization_id,'payments.collect')));
create policy shift_open on public.cash_shifts for insert to authenticated with check(app.has_permission(organization_id,'payments.collect') and exists(select from public.facilities f where f.organization_id=cash_shifts.organization_id and f.id=facility_id and f.currency=cash_shifts.currency));
create policy shift_close on public.cash_shifts for update to authenticated using(status='open' and cashier_id=auth.uid() and app.has_permission(organization_id,'payments.collect')) with check(status='closed' and cashier_id=auth.uid() and app.has_permission(organization_id,'payments.collect'));
create policy payment_read on public.payments for select to authenticated using(app.has_permission(organization_id,'payments.collect'));
create policy payment_add on public.payments for insert to authenticated with check(app.has_permission(organization_id,'payments.collect') and (not is_simulated or status='pending'));
create policy payment_cancel on public.payments for update to authenticated using(status='pending' and created_by=auth.uid() and app.has_permission(organization_id,'payments.collect')) with check(status='cancelled' and created_by=auth.uid() and app.has_permission(organization_id,'payments.collect'));

-- La FK simple conserva intacta parking_sessions. El trigger valida el ámbito completo.
create function app.validate_collection() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if not exists(select from public.cash_shifts where organization_id=new.organization_id and facility_id=new.facility_id and id=new.shift_id and cashier_id=auth.uid() and status='open' for update)
 or not exists(select from public.parking_sessions where organization_id=new.organization_id and facility_id=new.facility_id and id=new.session_id and status='closed' and amount_cents=new.amount_cents)
 then raise exception 'Cobro inválido' using errcode='23514'; end if;
 return new;
end $$;
create trigger validate_collection before insert on public.payments for each row execute function app.validate_collection();

grant usage on schema app to parkos_api;
create function app.confirm_simulated_payment(reference text,event_id text) returns text
language plpgsql security definer set search_path=pg_catalog as $$
declare p public.payments;
begin
 select * into p from public.payments where provider_reference=$1 and is_simulated for update;
 if not found then return 'missing'; end if;
 insert into public.provider_events(organization_id,facility_id,event_id,payment_id)
 values(p.organization_id,p.facility_id,$2,p.id) on conflict do nothing;
 if not found then return 'duplicate'; end if;
 if p.status='cancelled' then return 'cancelled'; end if;
 if p.status='pending' then
  update public.payments set status='succeeded',confirmed_at=clock_timestamp()
   where organization_id=p.organization_id and facility_id=p.facility_id and id=p.id and status='pending';
  insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,data)
   values(p.organization_id,p.created_by,'payment.succeeded','payment',p.id,'{}');
  insert into public.outbox_events(organization_id,type,payload)
   values(p.organization_id,'payment.succeeded',jsonb_build_object('paymentId',p.id,'simulated',true));
 end if;
 return 'succeeded';
end $$;
revoke all on function app.confirm_simulated_payment(text,text),app.validate_collection() from public,anon,authenticated,service_role;
grant execute on function app.confirm_simulated_payment(text,text) to parkos_api;
insert into public.permissions(key,description) values
 ('payments.collect','Cobrar'),('shifts.read_all','Consultar cierres');
insert into public.role_permissions select r.id,p.key from public.roles r cross join public.permissions p where
 (r.key in ('owner','admin','operator','cashier') and p.key='payments.collect')
 or (r.key in ('owner','admin') and p.key='shifts.read_all');
create or replace function app.audit(org uuid, action text, entity_type text, entity_id uuid, data jsonb, request_id text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
 if app.is_member(org) is not true then
   raise exception 'Acceso denegado' using errcode='42501';
 end if;
 if jsonb_typeof(data) is distinct from 'object' or data <> '{}'
    or (request_id is not null and request_id !~ '^[a-zA-Z0-9_-]{1,128}$')
    or ( (action='organization.created' and entity_type='organization' and entity_id=org)
      or (action='shift.opened' and entity_type='shift' and app.has_permission(org,'payments.collect') and exists(select from public.cash_shifts f where f.organization_id=$1 and f.status='open' and f.cashier_id=auth.uid() and f.id=$4))
      or (action='shift.closed' and entity_type='shift' and app.has_permission(org,'payments.collect') and exists(select from public.cash_shifts f where f.organization_id=$1 and f.status='closed' and f.cashier_id=auth.uid() and f.id=$4))
      or (action='payment.intent_created' and entity_type='payment' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='pending' and f.created_by=auth.uid() and f.id=$4))
      or (action='payment.succeeded' and entity_type='payment' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='succeeded' and f.created_by=auth.uid() and f.id=$4))
      or (action='payment.cancelled' and entity_type='payment' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='cancelled' and f.created_by=auth.uid() and f.id=$4))
      or (action='facility.created' and entity_type='facility'
          and app.has_permission(org,'facilities.manage')
          and exists(select from public.facilities f where f.id=$4 and f.organization_id=$1))
      or (action='spaces.created' and entity_type='facility' and app.has_permission(org,'spaces.manage')
          and exists(select from public.facilities f where f.id=$4 and f.organization_id=$1))
      or (action='space.updated' and entity_type='space' and app.has_permission(org,'spaces.manage')
          and exists(select from public.spaces f where f.id=$4 and f.organization_id=$1))
      or (action='tariff.created' and entity_type='tariffVersion' and app.has_permission(org,'tariffs.manage')
          and exists(select from public.tariff_versions f where f.id=$4 and f.organization_id=$1))
      or (action='session.opened' and entity_type='session' and app.has_permission(org,'sessions.operate')
          and exists(select from public.parking_sessions f where f.id=$4 and f.organization_id=$1))
      or (action='session.closed' and entity_type='session' and app.has_permission(org,'sessions.operate')
          and exists(select from public.parking_sessions f where f.id=$4 and f.organization_id=$1))
    ) is not true then
   raise exception 'Evento inválido' using errcode='23514';
 end if;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,data,request_id)
 values($1,auth.uid(),$2,$3,$4,$5,$6);
end $$;
create or replace function app.emit(org uuid,type text,payload jsonb) returns void
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if app.is_member(org) is not true then
   raise exception 'Acceso denegado' using errcode='42501';
 end if;
 if (($2='organization.created' and $3=jsonb_build_object('organizationId',org))
   or ($2='spaces.created' and app.has_permission(org,'spaces.manage')
     and exists(select from public.facilities f where f.organization_id=$1
       and f.id::text=($3->>'facilityId') and $3=jsonb_build_object('facilityId',f.id)))
   or ($2='space.updated' and app.has_permission(org,'spaces.manage')
     and exists(select from public.spaces f where f.organization_id=$1
       and f.id::text=($3->>'spaceId') and $3=jsonb_build_object('spaceId',f.id)))
   or ($2='tariff.created' and app.has_permission(org,'tariffs.manage')
     and exists(select from public.tariff_versions f where f.organization_id=$1
       and f.id::text=($3->>'tariffVersionId') and $3=jsonb_build_object('tariffVersionId',f.id)))
   or ($2='session.opened' and app.has_permission(org,'sessions.operate')
     and exists(select from public.parking_sessions f where f.organization_id=$1
       and f.id::text=($3->>'sessionId') and $3=jsonb_build_object('sessionId',f.id)))
   or ($2='session.closed' and app.has_permission(org,'sessions.operate')
     and exists(select from public.parking_sessions f where f.organization_id=$1
       and f.id::text=($3->>'sessionId') and $3=jsonb_build_object('sessionId',f.id)))
   or ($2='shift.opened' and app.has_permission(org,'payments.collect') and exists(select from public.cash_shifts f where f.organization_id=$1 and f.status='open' and f.cashier_id=auth.uid() and $3=(jsonb_build_object('shiftId',f.id))))
   or ($2='shift.closed' and app.has_permission(org,'payments.collect') and exists(select from public.cash_shifts f where f.organization_id=$1 and f.status='closed' and f.cashier_id=auth.uid() and $3=(jsonb_build_object('shiftId',f.id)||jsonb_build_object('expected',f.expected_cash_cents::text,'counted',f.counted_cents::text,'difference',f.difference_cents::text))))
   or ($2='payment.intent_created' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='pending' and f.created_by=auth.uid() and $3=(jsonb_build_object('paymentId',f.id)||jsonb_build_object('simulated',f.is_simulated))))
   or ($2='payment.succeeded' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='succeeded' and f.created_by=auth.uid() and $3=(jsonb_build_object('paymentId',f.id)||jsonb_build_object('simulated',f.is_simulated))))
   or ($2='payment.cancelled' and app.has_permission(org,'payments.collect') and exists(select from public.payments f where f.organization_id=$1 and f.status='cancelled' and f.created_by=auth.uid() and $3=(jsonb_build_object('paymentId',f.id)||jsonb_build_object('simulated',f.is_simulated))))
   or ($2='facility.created' and app.has_permission(org,'facilities.manage')
     and exists(select from public.facilities f where f.organization_id=$1
       and f.id::text=($3->>'facilityId') and $3=jsonb_build_object('facilityId',f.id))))
   is not true then
   raise exception 'Evento inválido' using errcode='23514';
 end if;
 insert into public.outbox_events(organization_id,type,payload) values($1,$2,$3);
end $$;
revoke all on function app.emit(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function app.emit(uuid,text,jsonb) to authenticated;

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
      or (r.key in ('owner','admin') and p.key in ('spaces.manage','tariffs.manage','shifts.read_all'))
      or p.key = 'facilities.read'
      or (r.key = 'owner' and p.key = 'org.manage')
      or (r.key in ('owner','admin') and p.key in ('members.manage','facilities.manage'))
      or (r.key in ('owner','admin','auditor') and p.key = 'audit.read')
    );
  insert into public.memberships
    select org, actor, id from public.roles where organization_id = org and key = 'owner';
  perform app.audit(org,'organization.created','organization',org,'{}',nullif(current_setting('app.request_id',true),''));
  perform app.emit(org,'organization.created',jsonb_build_object('organizationId',org));
  return org;
end $$;
commit;

