begin;
create role parkos_worker login noinherit nobypassrls;
grant usage on schema public to parkos_worker;

create table public.outbox_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations,
 type text not null, payload jsonb not null,
 created_at timestamptz not null default now(),
 available_at timestamptz not null default now(),
 attempts int not null default 0 check(attempts >= 0),
 last_error text check(length(last_error)<=500), processed_at timestamptz
);
create index outbox_pending on public.outbox_events(available_at) where processed_at is null;
create table public.processed_events (
 consumer text not null,
 event_id uuid not null references public.outbox_events on delete cascade,
 processed_at timestamptz not null default now(),
 primary key(consumer,event_id)
);
alter table public.outbox_events enable row level security;
alter table public.outbox_events force row level security;
alter table public.processed_events enable row level security;
alter table public.processed_events force row level security;
revoke all on public.outbox_events,public.processed_events from public,anon,authenticated,service_role;
grant select,update(attempts,last_error,available_at,processed_at) on public.outbox_events to parkos_worker;
grant select,insert on public.processed_events to parkos_worker;
create policy worker_read on public.outbox_events for select to parkos_worker using(true);
create policy worker_update on public.outbox_events for update to parkos_worker using(true) with check(true);
create policy worker_receipts on public.processed_events for select to parkos_worker using(true);
create policy worker_insert on public.processed_events for insert to parkos_worker with check(true);

create function app.emit(org uuid,type text,payload jsonb) returns void
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if app.is_member(org) is not true then
   raise exception 'Acceso denegado' using errcode='42501';
 end if;
 if (($2='organization.created' and $3=jsonb_build_object('organizationId',org))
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
      p.key = 'facilities.read'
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
