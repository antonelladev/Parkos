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
