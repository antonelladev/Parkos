begin;
alter table public.facilities add column is_demo boolean not null default false;
grant insert(is_demo) on public.facilities to authenticated;
alter table public.spaces
 add column pos_x smallint check(pos_x between 0 and 59),
 add column pos_y smallint check(pos_y between 0 and 59),
 add column rotation smallint not null default 0 check(rotation in (0,90,180,270));
-- Bloques de diez columnas, hasta 600 plazas por bloque.
with ranked as (
 select id,organization_id,row_number() over(partition by facility_id order by zone,label,id)-1 n from public.spaces
)
update public.spaces s set pos_x=n%10+10*(n/600),pos_y=(n/10)%60
from ranked r where s.organization_id=r.organization_id and s.id=r.id;
alter table public.spaces alter column pos_x set not null, alter column pos_y set not null;
create unique index space_cell on public.spaces(facility_id,pos_x,pos_y);
grant insert(pos_x,pos_y),update(pos_x,pos_y,rotation,label,zone),delete on public.spaces to authenticated;
create policy space_delete on public.spaces for delete to authenticated using(app.has_permission(organization_id,'spaces.manage'));

alter table public.parking_sessions add column is_simulated boolean not null default false,
 drop constraint parking_sessions_plate_check,
 add constraint session_plate_format check(case when is_simulated then plate collate "C" ~ '^SIM-[0-9]{4}$' else plate collate "C" ~ '^[A-Z0-9]{3,10}$' end);
grant insert(is_simulated) on public.parking_sessions to authenticated;
create function app.check_demo() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.is_simulated and not exists(select from public.facilities where organization_id=new.organization_id and id=new.facility_id and is_demo)
 then raise exception 'Solo en demostración' using errcode='23514'; end if;
 return new;
end $$;
create trigger check_demo before insert or update on public.parking_sessions for each row execute function app.check_demo();
create policy simulation_insert on public.parking_sessions as restrictive for insert to authenticated
 with check(not is_simulated or app.has_permission(organization_id,'spaces.manage'));
create policy simulation_update on public.parking_sessions as restrictive for update to authenticated
 using(not is_simulated or app.has_permission(organization_id,'spaces.manage'));
create policy real_collection on public.payments as restrictive for insert to authenticated
 with check(exists(select from public.parking_sessions s where s.organization_id=payments.organization_id and s.facility_id=payments.facility_id and s.id=payments.session_id and not s.is_simulated));

insert into public.permissions(key,description) values('dashboard.read','Consultar panel');
insert into public.role_permissions select id,'dashboard.read' from public.roles where key in ('owner','admin','auditor');

-- El auditor recibe únicamente totales y referencias de incidencias de caja.
create function app.dashboard_cash(org uuid, site uuid) returns table(cash text,qr text, differences uuid[],pending uuid[])
language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(sum(p.amount_cents) filter(where p.method='cash' and p.status='succeeded'),0)::text,
 coalesce(sum(p.amount_cents) filter(where p.method='qr_simulated' and p.status='succeeded'),0)::text,
 array(select s.id from public.cash_shifts s where s.organization_id=org and s.facility_id=site and s.difference_cents<>0 and (s.closed_at at time zone f.timezone)::date=(now() at time zone f.timezone)::date),
 coalesce(array_agg(p.id) filter(where p.status='pending' and p.method='qr_simulated' and p.created_at<now()-interval '15 minutes'),'{}')
 from public.facilities f left join public.payments p on p.organization_id=f.organization_id and p.facility_id=f.id
 and (p.status='pending' or (p.confirmed_at at time zone f.timezone)::date=(now() at time zone f.timezone)::date)
 where f.organization_id=org and f.id=site and app.has_permission(org,'dashboard.read')
 group by f.timezone
$$;
revoke all on function app.dashboard_cash(uuid,uuid) from public,anon,service_role;
grant execute on function app.dashboard_cash(uuid,uuid) to authenticated;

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
      or (action='simulation.step' and entity_type='facility' and app.has_permission(org,'spaces.manage')
          and exists(select from public.facilities f where f.id=$4 and f.organization_id=$1 and f.is_demo))
      or (action in ('space.updated','space.moved','space.deleted') and entity_type='space' and app.has_permission(org,'spaces.manage')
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
   or ($2='simulation.step' and app.has_permission(org,'spaces.manage')
     and exists(select from public.facilities f where f.organization_id=$1 and f.is_demo and $3=jsonb_build_object('facilityId',f.id,'simulated',true)))
   or ($2 in ('space.updated','space.moved','space.deleted') and app.has_permission(org,'spaces.manage')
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
      or (r.key in ('owner','admin','auditor') and p.key in ('audit.read','dashboard.read'))
    );
  insert into public.memberships
    select org, actor, id from public.roles where organization_id = org and key = 'owner';
  perform app.audit(org,'organization.created','organization',org,'{}',nullif(current_setting('app.request_id',true),''));
  perform app.emit(org,'organization.created',jsonb_build_object('organizationId',org));
  return org;
end $$;
commit;

