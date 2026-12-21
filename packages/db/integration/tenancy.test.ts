import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { TransactionSql } from 'postgres';
import { connect } from '../src/index.js';

const url = new URL(
  process.env.PARKOS_TEST_DATABASE_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
);
if (
  !['postgresql:', 'postgres:'].includes(url.protocol) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  url.search ||
  url.hash
)
  throw Error('Solo se admite PostgreSQL local sin parámetros');
if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
const db = connect(url.href).$client;
beforeAll(async () => {
  try {
    await db`select 1`;
  } catch (cause) {
    throw Error(
      'Base local inaccesible. Ejecuta pnpm db:start y pnpm db:reset.',
      { cause },
    );
  }
}, 10000);
afterAll(async () => {
  await db.end({ timeout: 1 });
});

type Tx = TransactionSql;
async function identity(tx: Tx, user?: string) {
  if (user) await tx`set local role authenticated`;
  else await tx`set local role anon`;
  await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: user, role: user ? 'authenticated' : 'anon' })},true)`;
}
async function rejected(
  tx: Tx,
  query: (s: Tx) => Promise<unknown>,
  code = '42501',
) {
  await expect(tx.savepoint(query)).rejects.toMatchObject({ code });
}
async function isolated(run: (tx: Tx) => Promise<void>) {
  const rollback = Error('rollback');
  try {
    await db.begin(async (tx) => {
      await run(tx);
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
}
async function user(tx: Tx) {
  const id = randomUUID();
  await tx`reset role`;
  await tx`insert into auth.users(id) values (${id})`;
  await identity(tx, id);
  return id;
}
async function tenant(tx: Tx) {
  const actor = await user(tx);
  const [row] = await tx<
    { id: string }[]
  >`select app.create_organization('Test',${actor}) id`;
  const org = row!.id;
  const roles =
    await tx`select key,id from public.roles where organization_id=${org} and is_system`;
  expect(roles).toHaveLength(5);
  const role = (key: string) => roles.find((r) => r.key === key)!.id as string;
  await facility(tx, org);
  return { actor, org, role };
}
function facility(
  tx: Tx,
  org: string,
  zone = 'America/La_Paz',
  currency = 'BOB',
) {
  return tx`insert into public.facilities(organization_id,name,timezone,currency) values (${org},'Test',${zone},${currency})`;
}
const tables = [
  'listings',
  'listing_windows',
  'driver_profiles',
  'listing_photos',
  'booking_payments',
  'payment_qr_codes',
  'bookings',
  'organizations',
  'permissions',
  'roles',
  'role_permissions',
  'memberships',
  'facilities',
];
it('fuerza RLS y excluye TRUNCATE', async () => {
  const rows =
    await db`select relname,relrowsecurity,relforcerowsecurity,has_table_privilege('authenticated',oid,'truncate') as dangerous from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')`;
  expect(rows.map((r) => r.relname)).toEqual(expect.arrayContaining(tables));
  for (const r of rows)
    expect(r).toMatchObject({
      relrowsecurity: true,
      relforcerowsecurity: true,
      dangerous: false,
    });
});
it('aísla dos organizaciones y aplica la FK compuesta', () =>
  isolated(async (tx) => {
    const b = await tenant(tx),
      a = await tenant(tx);
    for (const table of ['memberships', 'facilities', 'roles']) {
      expect(
        await tx`select * from public.${tx(table)} where organization_id=${b.org}`,
      ).toHaveLength(0);
    }
    expect(
      await tx`select * from public.organizations where id=${b.org}`,
    ).toHaveLength(0);
    expect(
      await tx`select * from public.role_permissions where role_id=${b.role('owner')}`,
    ).toHaveLength(0);
    expect(
      (
        await tx`update public.facilities set name='X' where organization_id=${b.org}`
      ).count,
    ).toBe(0);
    expect(
      (
        await tx`update public.memberships set role_id=${a.role('admin')} where organization_id=${b.org}`
      ).count,
    ).toBe(0);
    for (const table of ['memberships', 'facilities'])
      expect(
        (
          await tx`delete from public.${tx(table)} where organization_id=${b.org}`
        ).count,
      ).toBe(0);
    await rejected(
      tx,
      (s) => s`update public.roles set name='X' where organization_id=${b.org}`,
    );
    await rejected(
      tx,
      (s) => s`delete from public.roles where organization_id=${b.org}`,
    );
    await rejected(tx, (s) => facility(s, b.org));
    await rejected(
      tx,
      (s) =>
        s`insert into public.memberships values(${b.org},${a.actor},${b.role('admin')})`,
    );
    expect(
      (
        await tx`update public.memberships set role_id=${b.role('owner')} where organization_id=${a.org} and user_id=${a.actor}`
      ).count,
    ).toBe(0);
    await tx`reset role`;
    await rejected(
      tx,
      (s) =>
        s`insert into public.memberships values(${a.org},${b.actor},${b.role('admin')})`,
      '23503',
    );
    await identity(tx);
    for (const table of tables)
      await rejected(tx, (s) => s`select * from public.${s(table)}`);
    await rejected(tx, (s) => s`select app.is_member(${a.org})`);
    await rejected(tx, (s) => s`select app.create_organization('X','x')`);
  }));
it('distingue operator y admin y protege al owner', () =>
  isolated(async (tx) => {
    const member = await user(tx),
      other = await user(tx);
    const { actor, org, role } = await tenant(tx);
    await tx`insert into public.memberships values(${org},${member},${role('operator')})`;
    await identity(tx, member);
    const [existing] =
      await tx`select id from facilities where organization_id=${org}`;
    await rejected(
      tx,
      (s) =>
        s`select app.emit(${org},'facility.created',jsonb_build_object('facilityId',${existing!.id}::uuid))`,
      '23514',
    );
    await rejected(tx, (s) => facility(s, org));
    await identity(tx, actor);
    expect(
      (
        await tx`update public.memberships set role_id=${role('admin')} where organization_id=${org} and user_id=${member}`
      ).count,
    ).toBe(1);
    await identity(tx, member);
    expect((await facility(tx, org)).count).toBe(1);
    await rejected(tx, (s) => facility(s, org, 'Invalid/Zone'), '23514');
    await rejected(tx, (s) => facility(s, org, 'UTC', 'bob'), '23514');
    expect(
      (
        await tx`update public.memberships set role_id=${role('owner')} where organization_id=${org} and user_id=${member}`
      ).count,
    ).toBe(0);
    expect(
      (await tx`delete from public.memberships where organization_id=${org}`)
        .count,
    ).toBe(0);
    await rejected(
      tx,
      (s) =>
        s`insert into public.memberships values(${org},${other},${role('owner')})`,
    );
    await rejected(
      tx,
      (s) =>
        s`insert into public.role_permissions values(${role('admin')},'org.manage')`,
    );
    expect(
      (await tx`update public.organizations set name='X' where id=${org}`)
        .count,
    ).toBe(0);
  }));

it('auditoría protegida también ante postgres', () =>
  isolated(async (tx) => {
    const a = await tenant(tx);
    const b = await tenant(tx);
    expect(
      await tx`select id from audit_log where organization_id=${a.org}`,
    ).toHaveLength(0);
    await tx`reset role`;
    await tx`insert into memberships values(${a.org},${b.actor},${a.role('operator')})`;
    await identity(tx, b.actor);
    expect(
      await tx`select id from audit_log where organization_id=${a.org}`,
    ).toHaveLength(0);
    await rejected(
      tx,
      (s) =>
        s`insert into audit_log(organization_id,actor_user_id,action,entity_type) values(${a.org},${b.actor},'x','x')`,
    );
    await rejected(
      tx,
      (s) =>
        s`select app.audit(${a.org},'unknown','organization',${a.org},'{}',null)`,
      '23514',
    );
    await tx`reset role`;
    expect(
      await tx`select id from audit_log where organization_id=${a.org}`,
    ).toHaveLength(1);
    await rejected(
      tx,
      (s) => s`update audit_log set data='{}' where organization_id=${a.org}`,
      'P0001',
    );
    await rejected(
      tx,
      (s) => s`delete from audit_log where organization_id=${a.org}`,
      'P0001',
    );
    await rejected(tx, (s) => s`truncate audit_log`, 'P0001');
  }));

it('protege las dos tablas y revierte instalación y emisión juntas', () =>
  isolated(async (tx) => {
    const a = await tenant(tx),
      b = await tenant(tx);
    await identity(tx, a.actor);
    for (const table of ['outbox_events', 'processed_events']) {
      await rejected(tx, (s) => s`select * from public.${s(table)} limit 0`);
      await rejected(
        tx,
        (s) => s`insert into public.${s(table)} default values`,
      );
      await rejected(
        tx,
        (s) => s`update public.${s(table)} set processed_at=null where false`,
      );
      await rejected(tx, (s) => s`delete from public.${s(table)} where false`);
    }
    await rejected(
      tx,
      (s) =>
        s`select app.emit(${b.org},'organization.created',jsonb_build_object('organizationId',${b.org}::uuid))`,
    );
    await rejected(
      tx,
      (s) =>
        s`select app.emit(${a.org},'organization.created',jsonb_build_object('organizationId',${a.org}::uuid,'extra',1))`,
      '23514',
    );
    await rejected(
      tx,
      (s) =>
        s`select app.emit(${a.org},'facility.created',jsonb_build_object('facilityId',gen_random_uuid()))`,
      '23514',
    );
    await expect(
      tx.savepoint(async (s) => {
        const [row] =
          await s`insert into facilities(organization_id,name,timezone,currency) values(${a.org},'Rollback','America/La_Paz','BOB') returning id`;
        await s`select app.emit(${a.org},'facility.created',jsonb_build_object('facilityId',${row!.id}::uuid))`;
        await s`reset role`;
        expect(
          await s`select id from outbox_events where organization_id=${a.org} and type='facility.created'`,
        ).toHaveLength(1);
        throw Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    await tx`reset role`;
    expect(
      await tx`select id from outbox_events where organization_id=${a.org} and type='facility.created'`,
    ).toHaveLength(0);
    expect(
      await tx`select id from facilities where organization_id=${a.org} and name='Rollback'`,
    ).toHaveLength(0);
  }));

it('la API de datos de Supabase no ve ni escribe tablas', async () => {
  const policies = await db<
    { tablename: string }[]
  >`select t.tablename from pg_tables t
 where t.schemaname='public' and t.rowsecurity and not exists(select from pg_policies p
 where p.schemaname='public' and p.tablename=t.tablename and p.policyname='api_only' and p.permissive='RESTRICTIVE')`;
  expect(policies).toEqual([]);
  const gateway = new URL(url);
  gateway.username = 'authenticator';
  const outside = connect(gateway.href).$client;
  try {
    await outside.begin(async (tx) => {
      await identity(tx, randomUUID());
      expect(await tx`select key from public.permissions`).toHaveLength(0);
    });
  } finally {
    await outside.end({ timeout: 1 });
  }
  await isolated(async (tx) => {
    await identity(tx, randomUUID());
    expect(
      (await tx`select key from public.permissions`).length,
    ).toBeGreaterThan(0);
  });
});

it('aísla perfiles y fotos y restringe fotos públicas al estado publicado', () =>
  isolated(async (tx) => {
    const a = await tenant(tx);
    await tx`insert into driver_profiles(display_name) values ('Perfil de prueba')`;
    const [listing] =
      await tx`insert into listings(organization_id,facility_id,vehicle_type,title,address,lat,lng,is_demo)
 select organization_id,id,'car','Prueba','Dirección',0,0,is_demo from facilities where organization_id=${a.org} returning id`;
    await tx`insert into listing_photos(organization_id,listing_id,position,image,mime,is_demo) values(${a.org},${listing!.id},0,decode('ffd8ff','hex'),'image/jpeg',false)`;
    const b = await tenant(tx);
    expect(
      await tx`select * from driver_profiles where user_id=${a.actor}`,
    ).toHaveLength(0);
    expect(
      await tx`select * from listing_photos where organization_id=${a.org}`,
    ).toHaveLength(0);
    expect(
      await tx`select * from app.public_photos(${listing!.id},0)`,
    ).toHaveLength(0);
    await rejected(
      tx,
      (s) =>
        s`insert into listing_photos(organization_id,listing_id,position,image,mime,is_demo) values(${b.org},${listing!.id},1,decode('ffd8ff','hex'),'image/jpeg',false)`,
      '23503',
    );
  }));

it('muestra plazas libres solo de parqueos comerciales publicados', () =>
  isolated(async (tx) => {
    const a = await tenant(tx);
    const [site] =
      await tx`select id from facilities where organization_id=${a.org}`;
    const f = site!.id as string;
    const spaces =
      await tx`insert into spaces(organization_id,facility_id,label,vehicle_type,pos_x,pos_y)
 select ${a.org},${f},'A-'||n,'car',n,0 from generate_series(0,2)n returning id`;
    const [rate] =
      await tx`insert into tariff_versions(organization_id,facility_id,vehicle_type,version,free_minutes,fraction_minutes,fraction_cents,hour_cents,day_cents,currency)
 values(${a.org},${f},'car',1,0,15,125,450,1500,'BOB') returning id`;
    const [listing] =
      await tx`insert into listings(organization_id,facility_id,kind,vehicle_type,title,address,lat,lng,is_demo)
 values(${a.org},${f},'commercial','car','Comercial','Dirección',0,0,false) returning id`;
    const id = listing!.id as string;
    await tx`insert into listing_windows(organization_id,listing_id,weekday,starts_at,ends_at)
 select ${a.org},${id},n,'00:00','24:00' from generate_series(0,6)n`;
    const live = async () =>
      (await tx`select kind,free,total from app.market_live(${id})`)[0];
    const offered = async () =>
      (
        await tx`select id from app.market_options(${id},now()+interval '1 day',now()+interval '25 hours',0,0,null,'car')`
      ).length;
    const enter = (plate: string, space: string | null) =>
      tx`insert into parking_sessions(organization_id,facility_id,plate,vehicle_type,space_id,tariff_version_id)
 values(${a.org},${f},${plate},'car',${space},${rate!.id})`;
    expect(await live()).toBeUndefined();
    await tx`update listings set status='published' where id=${id}`;
    expect(await live()).toEqual({ kind: 'commercial', free: 3, total: 3 });
    await enter('AAA111', spaces[0]!.id);
    await enter('BBB222', null);
    expect(await live()).toEqual({ kind: 'commercial', free: 1, total: 3 });
    // Otro usuario ve el conteo, pero no las sesiones ni las plazas.
    await user(tx);
    expect(await live()).toEqual({ kind: 'commercial', free: 1, total: 3 });
    expect(await offered()).toBe(1);
    expect(
      await tx`select id from parking_sessions where organization_id=${a.org}`,
    ).toHaveLength(0);
    await identity(tx, a.actor);
    await enter('CCC333', null);
    expect(await live()).toEqual({ kind: 'commercial', free: 0, total: 3 });
    expect(await offered()).toBe(0);
    await rejected(
      tx,
      (s) => s`update listings set kind='private' where id=${id}`,
      '42501',
    );
    const [home] =
      await tx`insert into facilities(organization_id,name,timezone,currency) values(${a.org},'Casa','America/La_Paz','BOB') returning id`;
    const [garage] =
      await tx`insert into listings(organization_id,facility_id,vehicle_type,title,address,lat,lng,status,is_demo)
 values(${a.org},${home!.id},'car','Garaje','Dirección',0,0,'published',false) returning id`;
    expect((await tx`select * from app.market_live(${garage!.id})`)[0]).toEqual(
      { kind: 'private', free: null, total: null },
    );
  }));
