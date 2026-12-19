begin;
create schema app;
revoke all on schema app from public, anon, authenticated;
grant usage on schema app to authenticated;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);
create table public.permissions (
  key text primary key,
  description text not null
);
-- Catálogo de referencia: forma parte del esquema, no de los datos de prueba.
-- Sin él, app.create_organization crearía roles sin permisos en producción.
insert into public.permissions(key, description) values
  ('org.manage','Editar organización'),
  ('members.manage','Gestionar membresías'),
  ('facilities.read','Consultar instalaciones'),
  ('facilities.manage','Gestionar instalaciones'),
  ('audit.read','Consultar auditoría');
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  key text not null,
  name text not null,
  is_system boolean not null default false,
  unique (organization_id, key),
  unique (organization_id, id)
);
create table public.role_permissions (
  role_id uuid references public.roles,
  permission_key text references public.permissions,
  primary key (role_id, permission_key)
);
create table public.memberships (
  organization_id uuid references public.organizations,
  user_id uuid references auth.users,
  role_id uuid not null,
  primary key (organization_id, user_id),
  foreign key (organization_id, role_id) references public.roles (organization_id, id)
);
create index memberships_user on public.memberships(user_id);

create function app.valid_timezone(zone_name text) returns boolean
language sql stable set search_path = pg_catalog as $$
  select exists(select from pg_catalog.pg_timezone_names where name = zone_name)
$$;
create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations,
  name text not null,
  timezone text not null check (app.valid_timezone(timezone)),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);
create index facilities_org on public.facilities(organization_id);

-- FORCE RLS exige un propietario que pueda consultar memberships sin recursión.
do $$
begin
  if not exists (select from pg_roles where rolname = current_user and (rolsuper or rolbypassrls)) then
    raise exception 'Ejecutar migraciones con un propietario BYPASSRLS';
  end if;
end $$;

create function app.is_member(org uuid) returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select exists(select from public.memberships
    where organization_id = org and user_id = auth.uid())
$$;
create function app.has_permission(org uuid, perm text) returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select exists(select from public.memberships m
    join public.role_permissions p using (role_id)
    where m.organization_id = org and m.user_id = auth.uid() and p.permission_key = perm)
$$;

create function app.create_organization(name text, slug text) returns uuid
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
  return org;
end $$;

revoke all on all functions in schema app from public, anon, authenticated, service_role;
grant execute on all functions in schema app to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['organizations','permissions','roles','role_permissions','memberships','facilities'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy catalog on public.permissions for select to authenticated using (true);
create policy org_read on public.organizations for select to authenticated using (app.is_member(id));
grant update(name, slug) on public.organizations to authenticated;
create policy org_edit on public.organizations for update to authenticated
  using (app.has_permission(id,'org.manage')) with check (app.has_permission(id,'org.manage'));
create policy role_read on public.roles for select to authenticated using (app.is_member(organization_id));
create policy mappings_read on public.role_permissions for select to authenticated
  using (exists(select from public.roles r where r.id = role_id));
create policy members_read on public.memberships for select to authenticated using (app.is_member(organization_id));

grant insert, update(role_id), delete on public.memberships to authenticated;
create policy members_write on public.memberships for all to authenticated
  using (user_id <> auth.uid() and app.has_permission(organization_id,'members.manage')
    and exists(select from public.roles r where r.id = role_id and r.key <> 'owner'))
  with check (user_id <> auth.uid() and app.has_permission(organization_id,'members.manage')
    and exists(select from public.roles r where r.id = role_id and r.key <> 'owner'));

grant insert(organization_id,name,timezone,currency), update(name,timezone,currency), delete
  on public.facilities to authenticated;
create policy facility_read on public.facilities for select to authenticated
  using (app.has_permission(organization_id,'facilities.read'));
create policy facility_write on public.facilities for all to authenticated
  using (app.has_permission(organization_id,'facilities.manage'))
  with check (app.has_permission(organization_id,'facilities.manage'));
commit;
