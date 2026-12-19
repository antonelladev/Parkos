begin;
create table public.idempotency_keys (
 user_id uuid not null references auth.users on delete cascade,
 key text not null check(length(key) between 8 and 128),
 request_hash text not null, status_code int, response jsonb,
 created_at timestamptz not null default now(), primary key(user_id,key)
);
alter table public.idempotency_keys enable row level security;
alter table public.idempotency_keys force row level security;
create policy own_keys on public.idempotency_keys to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.idempotency_keys from public,anon,authenticated,service_role;
grant select, insert(user_id,key,request_hash), update(request_hash,status_code,response,created_at)
 on public.idempotency_keys to authenticated;

create table public.audit_log (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations,
 actor_user_id uuid not null, action text not null, entity_type text not null,
 entity_id uuid, data jsonb not null default '{}', request_id text,
 created_at timestamptz not null default now()
);
create index on public.audit_log(organization_id,created_at desc);
alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;
create policy audit_read on public.audit_log for select to authenticated
 using(app.has_permission(organization_id,'audit.read'));
revoke all on public.audit_log from public,anon,authenticated,service_role;
revoke all on sequence public.audit_log_id_seq from public,anon,authenticated,service_role;
grant select on public.audit_log to authenticated;

create function app.immutable_audit() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 raise exception 'Auditoría inmutable';
end $$;
revoke all on function app.immutable_audit() from public,anon,authenticated,service_role;
create trigger audit_change before update or delete on public.audit_log
 for each row execute function app.immutable_audit();
create trigger audit_truncate before truncate on public.audit_log
 for each statement execute function app.immutable_audit();

create function app.audit(org uuid, action text, entity_type text, entity_id uuid, data jsonb, request_id text)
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
    ) is not true then
   raise exception 'Evento inválido' using errcode='23514';
 end if;
 insert into public.audit_log(organization_id,actor_user_id,action,entity_type,entity_id,data,request_id)
 values($1,auth.uid(),$2,$3,$4,$5,$6);
end $$;
revoke all on function app.audit(uuid,text,text,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function app.audit(uuid,text,text,uuid,jsonb,text) to authenticated;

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
  return org;
end $$;
commit;
