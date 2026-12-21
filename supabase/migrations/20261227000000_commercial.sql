begin;
-- Un parqueo comercial publica cuántas plazas tiene libres. Un particular no lo muestra.
alter table public.listings add kind text not null default 'private' check(kind in ('private','commercial'));
grant insert(kind) on public.listings to authenticated;

-- Solo conteos de publicaciones comerciales activas. Sin placas, plazas ni reservas.
create function app.market_live(lid uuid) returns table(kind text,free int,total int)
language sql stable security definer set search_path=pg_catalog as $$
 select l.kind,case when l.kind='commercial' then greatest(0,n.free-n.unassigned)::int end,
 case when l.kind='commercial' then n.total::int end
 from public.listings l cross join lateral (
 select count(*) total,
 count(*) filter(where not exists(select from public.parking_sessions h where h.organization_id=l.organization_id and h.space_id=s.id and h.status='open')
 and not exists(select from public.bookings b where b.organization_id=l.organization_id and b.space_id=s.id and b.status='confirmed'
 and ((lower(b.period)<=statement_timestamp()+interval '15 minutes' and upper(b.period)>statement_timestamp())
 or (b.checked_in_at is not null and b.checked_out_at is null)))) free,
 (select count(*) from public.parking_sessions u where u.organization_id=l.organization_id and u.facility_id=l.facility_id
 and u.vehicle_type=l.vehicle_type and u.status='open' and u.space_id is null) unassigned
 from public.spaces s where s.organization_id=l.organization_id and s.facility_id=l.facility_id
 and s.vehicle_type=l.vehicle_type and s.status='active') n
 where session_user in ('postgres','parkos_api') and auth.uid() is not null and l.id=lid and l.status='published'
$$;
revoke all on function app.market_live(uuid) from public,anon,service_role;
grant execute on function app.market_live(uuid) to authenticated;

-- Igual que en M-L1, salvo el OFFSET: cada vehículo dentro sin plaza asignada ocupa un lugar.
create or replace function app.market_options(lid uuid, a timestamptz, b timestamptz, x float8, y float8, radius float8, vehicle text)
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
 order by p.id limit 1 offset (select count(*) from public.parking_sessions u where u.organization_id=l.organization_id
 and u.facility_id=l.facility_id and u.vehicle_type=l.vehicle_type and u.status='open' and u.space_id is null))s
 where session_user in ('postgres','parkos_api') and auth.uid() is not null and l.status='published'
 and (lid is null or l.id=lid) and (vehicle is null or l.vehicle_type=vehicle)
 and (radius is null or d.km<=radius) and a>statement_timestamp() and b-a between interval '30 minutes' and interval '168 hours'
 and (select range_agg(app.local_window(local_day,w.starts_at,w.ends_at,f.timezone))
 from generate_series(0,8) n cross join lateral (select (a at time zone f.timezone)::date+n local_day) days
 join public.listing_windows w on w.organization_id=l.organization_id and w.listing_id=l.id and w.weekday=extract(dow from local_day))
 @> tstzrange(a,b)
 order by d.km,l.id limit 50
$$;
commit;
