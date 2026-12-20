begin;
alter table public.facilities add unique(organization_id,id);

create table public.spaces (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 label text not null check(trim(label)<>''),
 zone text not null default 'General' check(trim(zone)<>''),
 vehicle_type text not null check(vehicle_type in ('car','motorcycle','truck')),
 status text not null default 'active' check(status in ('active','out_of_service')),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 unique(organization_id,facility_id,id,vehicle_type),
 unique(facility_id,label)
);

create table public.tariff_versions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 vehicle_type text not null check(vehicle_type in ('car','motorcycle','truck')),
 version int not null check(version>0),
 free_minutes int not null check(free_minutes>=0),
 fraction_minutes int not null check(fraction_minutes>0 and 60%fraction_minutes=0),
 fraction_cents bigint not null check(fraction_cents>=0),
 hour_cents bigint not null check(hour_cents>=fraction_cents),
 day_cents bigint not null check(day_cents>=hour_cents),
 currency char(3) not null,
 created_by uuid not null default auth.uid() references auth.users,
 created_at timestamptz not null default clock_timestamp(),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 unique(organization_id,facility_id,id,vehicle_type),
 unique(facility_id,vehicle_type,version)
);

create table public.parking_sessions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 facility_id uuid not null,
 plate text not null check(plate collate "C" ~ '^[A-Z0-9]{3,10}$'),
 vehicle_type text not null check(vehicle_type in ('car','motorcycle','truck')),
 space_id uuid,
 tariff_version_id uuid not null,
 entered_at timestamptz not null default date_trunc('milliseconds',clock_timestamp()),
 entered_by uuid not null default auth.uid() references auth.users,
 status text not null default 'open',
 exited_at timestamptz,
 exited_by uuid references auth.users,
 amount_cents numeric(30,0) check(amount_cents>=0),
 check((status='open' and exited_at is null and exited_by is null and amount_cents is null)
 or (status='closed' and exited_at is not null and exited_by is not null and amount_cents is not null and exited_at>=entered_at)),
 foreign key(organization_id,facility_id) references public.facilities(organization_id,id),
 foreign key(organization_id,facility_id,space_id,vehicle_type) references public.spaces(organization_id,facility_id,id,vehicle_type),
 foreign key(organization_id,facility_id,tariff_version_id,vehicle_type) references public.tariff_versions(organization_id,facility_id,id,vehicle_type)
);
create unique index open_plate on public.parking_sessions(facility_id,plate) where status='open';
create unique index open_space on public.parking_sessions(space_id) where status='open';
create index session_search on public.parking_sessions(organization_id,facility_id,status,entered_at desc);

do $$
declare t text;
begin
 foreach t in array array['spaces','tariff_versions','parking_sessions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('alter table public.%I force row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
grant insert(organization_id,facility_id,label,zone,vehicle_type),update(status) on public.spaces to authenticated;
grant insert(organization_id,facility_id,vehicle_type,version,free_minutes,fraction_minutes,fraction_cents,hour_cents,day_cents,currency) on public.tariff_versions to authenticated;
grant insert(organization_id,facility_id,plate,vehicle_type,space_id,tariff_version_id),update(status,exited_at,exited_by,amount_cents) on public.parking_sessions to authenticated;
create policy spaces_read on public.spaces for select to authenticated using(app.has_permission(organization_id,'facilities.read'));
create policy spaces_add on public.spaces for insert to authenticated with check(app.has_permission(organization_id,'spaces.manage'));
create policy spaces_edit on public.spaces for update to authenticated using(app.has_permission(organization_id,'spaces.manage')) with check(app.has_permission(organization_id,'spaces.manage'));
create policy tariff_read on public.tariff_versions for select to authenticated using(app.has_permission(organization_id,'facilities.read'));
create policy tariff_add on public.tariff_versions for insert to authenticated with check(app.has_permission(organization_id,'tariffs.manage') and exists(select from public.facilities f where f.organization_id=tariff_versions.organization_id and f.id=facility_id and f.currency=tariff_versions.currency));
create policy session_read on public.parking_sessions for select to authenticated using(app.has_permission(organization_id,'sessions.read'));
create policy session_add on public.parking_sessions for insert to authenticated with check(app.has_permission(organization_id,'sessions.operate'));
create policy session_close on public.parking_sessions for update to authenticated using(status='open' and app.has_permission(organization_id,'sessions.operate')) with check(status='closed' and exited_by=auth.uid() and app.has_permission(organization_id,'sessions.operate'));

insert into public.permissions(key,description) values
 ('spaces.manage','Administrar plazas'),('tariffs.manage','Administrar tarifas'),
 ('sessions.read','Consultar sesiones'),('sessions.operate','Registrar entradas y salidas');
insert into public.role_permissions select r.id,p.key from public.roles r cross join public.permissions p where (r.key in ('owner','admin','operator','cashier','auditor') and p.key='sessions.read')
      or (r.key in ('owner','admin','operator','cashier') and p.key='sessions.operate')
      or (r.key in ('owner','admin') and p.key in ('spaces.manage','tariffs.manage'));
create or replace function app.audit(org uuid, action text, entity_type text, entity_id uuid, data jsonb, request_id text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
 if app.is_member(org) is not true then
   raise exception 'Acceso denegado' using errcode='42501';
 end if;
 if jsonb_typeof(data) is distinct from 'object' or data <> '{}'
    or (request_id is not null and request_id !~ '^[a-zA-Z0-9_-]{1,128}$')
    or ( (action='organization.created' and entity_type='organization' and entity_id=org)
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
      or (r.key in ('owner','admin','operator','cashier') and p.key='sessions.operate')
      or (r.key in ('owner','admin') and p.key in ('spaces.manage','tariffs.manage'))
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

