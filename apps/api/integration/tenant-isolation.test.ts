import { spawnSync } from 'node:child_process';
import { test, expect } from 'vitest';
import { connect, localUrls } from '@parkos/db';
import { createApp } from '../src/index.js';

import { registeredRoutes, checkIsolation } from '../src/hardening.js';
const base = 'http://127.0.0.1:54321';
const auth = base + '/auth/v1';
function credentials() {
  const result = spawnSync('supabase', ['status', '-o', 'env'], {
    cwd: new URL('../../../', import.meta.url),
    encoding: 'utf8',
  });
  if (result.status !== 0)
    throw Error('Supabase local inaccesible. Ejecuta pnpm db:start');
  const values = Object.fromEntries(
    [...result.stdout.matchAll(/^([A-Z_]+)="?([^"\r\n]+)"?$/gm)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  const apikey = values.ANON_KEY ?? values.PUBLISHABLE_KEY;
  if (!apikey) throw Error('Falta clave pública de Auth local');
  return apikey;
}
test('Auth real, membresía y permisos de instalaciones', async () => {
  const apikey = credentials();
  const urls = localUrls();
  const sql = connect(urls.admin).$client;
  const users: string[] = [];
  const slugs = [crypto.randomUUID(), crypto.randomUUID()];
  const request = async (path: string, body?: unknown) => {
    const res = await fetch(auth + path, {
      headers: { apikey, 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {
      throw Error('Auth local inaccesible');
    });
    if (!res.ok) throw Error('Auth local ' + path + ' HTTP ' + res.status);
    return res.json();
  };
  async function signup() {
    const data = await request('/signup', {
      email: crypto.randomUUID() + '@example.com',
      password: crypto.randomUUID(),
    });
    const id = data.user?.id ?? data.id;
    if (id) users.push(id);
    if (!id || !data.access_token)
      throw Error('Auth local no emitió sesión al registrar');
    return { id, token: data.access_token as string };
  }
  try {
    await sql`select 1`.catch(() => {
      throw Error('Base local inaccesible');
    });
    const jwks = await request('/.well-known/jwks.json');
    if (!jwks.keys.length) throw Error('JWKS local vacío');
    const app = createApp({
      DATABASE_URL: urls.api,
      SUPABASE_URL: base,
      PORT: 3001,
      NODE_ENV: 'test',
    });
    try {
      const a = await signup(),
        b = await signup(),
        member = await signup();
      async function call(
        token: string,
        url: string,
        status: number,
        payload?: Record<string, unknown>,
        key: string = crypto.randomUUID(),
      ) {
        const res = await app.inject({
          method: payload ? 'POST' : 'GET',
          url,
          headers: token
            ? { authorization: 'Bearer ' + token, 'idempotency-key': key }
            : {},
          payload,
        });
        expect(res.statusCode).toBe(status);
        if (status >= 400) {
          expect(res.body).not.toMatch(
            /postgres|stack|select |insert |Bearer/i,
          );
          if (token) expect(res.body).not.toContain(token);
        }
        return res.json();
      }
      const root = '/v1/organizations';
      const first = { name: 'A', slug: slugs[0] };
      const creationKey = crypto.randomUUID();
      const { id } = await call(a.token, root, 201, first, creationKey);
      expect(
        await call(
          a.token,
          root,
          201,
          { slug: first.slug, name: first.name },
          creationKey,
        ),
      ).toEqual({ id });
      await call(
        a.token,
        root,
        422,
        { ...first, name: 'Changed' },
        creationKey,
      );
      const other = await call(b.token, root, 201, {
        name: 'B',
        slug: slugs[1],
      });
      const failedKey = crypto.randomUUID();
      expect(
        (await call(a.token, root, 409, first, failedKey)).error.code,
      ).toBe('conflict');
      const path = root + '/' + id + '/facilities',
        foreign = root + '/' + other.id + '/facilities';
      const body = {
        name: 'Parking',
        timezone: 'America/La_Paz',
        currency: 'BOB',
      };
      const audit = root + '/' + id + '/audit';
      const tenant = root + '/:orgId';
      const cases = [
        { method: 'GET', url: '/v1/me' },
        { method: 'POST', url: root, body: first },
        { method: 'GET', url: tenant + '/facilities' },
        { method: 'POST', url: tenant + '/facilities', body },
        { method: 'GET', url: tenant + '/audit' },
      ] as const;
      const matrix = [
        ...cases,
        ...cases
          .filter((c) => c.method === 'GET')
          .map((c) => ({ ...c, method: 'HEAD' as const })),
      ];
      checkIsolation(registeredRoutes(app), matrix);
      const counts = async () => sql`select
 (select count(*) from outbox_events where organization_id in (${id},${other.id})) outbox,
 (select count(*) from facilities where organization_id in (${id},${other.id})) facilities,
 (select count(*) from audit_log where organization_id in (${id},${other.id})) events,
 (select count(*) from memberships where organization_id in (${id},${other.id})) members,
 (select count(*) from organizations where id in (${id},${other.id})) orgs,
 (select count(*) from idempotency_keys where user_id in (${a.id},${b.id})) keys`;
      for (const c of matrix) {
        const url = c.url.replace(':orgId', id);
        const before = await counts();
        const inject = (token?: string) =>
          app.inject({
            method: c.method,
            url,
            payload: 'body' in c ? c.body : undefined,
            headers: token
              ? {
                  authorization: 'Bearer ' + token,
                  'idempotency-key': crypto.randomUUID(),
                }
              : {},
          });
        expect((await inject()).statusCode).toBe(401);
        if (c.url.startsWith(tenant))
          expect((await inject(b.token)).statusCode).toBe(404);
        expect(await counts()).toEqual(before);
      }
      expect(
        (
          await app.inject({
            url: path,
            method: 'POST',
            payload: body,
            headers: { authorization: 'Bearer ' + a.token },
          })
        ).statusCode,
      ).toBe(400);
      await call(a.token, root + '/bad/facilities', 400);
      await call(a.token, path, 400, { ...body, currency: 'bob' });
      await call(a.token, path, 400, { ...body, timezone: 'invalid' });
      await call(b.token, foreign, 201, body);
      await call(a.token, foreign, 404);
      await call(a.token, foreign, 404, body);
      const emitted = () =>
        sql`select type,payload from outbox_events where organization_id=${id} order by type`;
      const organizationEvent = {
        type: 'organization.created',
        payload: { organizationId: id },
      };
      expect(await emitted()).toEqual([organizationEvent]);
      const key = failedKey;
      const created = await call(a.token, path, 201, body, key);
      expect(await call(a.token, path, 201, body, key)).toEqual(created);
      expect(await emitted()).toEqual([
        { type: 'facility.created', payload: { facilityId: created.id } },
        organizationEvent,
      ]);
      const events = await call(a.token, audit, 200);
      expect(events).toEqual([
        expect.objectContaining({
          action: 'facility.created',
          entityId: created.id,
          actorUserId: a.id,
          data: {},
          requestId: expect.any(String),
        }),
        expect.objectContaining({
          action: 'organization.created',
          entityId: id,
        }),
      ]);
      expect(
        await call(a.token, audit + '?limit=1&before=' + events[0].id, 200),
      ).toEqual([events[1]]);
      await call(a.token, audit + '?limit=101', 400);
      expect(await call(a.token, path, 200)).toEqual([created]);
      expect(await call(a.token, '/v1/me', 200)).toEqual({
        userId: a.id,
        organizations: [{ ...first, id, role: 'owner' }],
      });
      await sql`update idempotency_keys set created_at=now()-interval '25 hours' where user_id=${a.id} and key=${key}`;
      const results = await Promise.all(
        Array.from({ length: 20 }, () =>
          app.inject({
            url: path,
            method: 'POST',
            payload: { ...body, name: 'Concurrent' },
            headers: {
              authorization: 'Bearer ' + a.token,
              'idempotency-key': key,
            },
          }),
        ),
      );
      const success = results.filter((r) => r.statusCode === 201);
      expect(success.length).toBeGreaterThan(0);
      for (const r of results) {
        if (r.statusCode === 409)
          expect(r.json().error.code).toBe('request_in_progress');
        else {
          expect(r.statusCode).toBe(201);
          expect(r.json()).toEqual(success[0]!.json());
        }
      }
      expect(await call(a.token, path, 200)).toHaveLength(2);
      expect(await call(a.token, audit, 200)).toHaveLength(3);
      const pending = crypto.randomUUID();
      const [stored] =
        await sql`select request_hash from idempotency_keys where user_id=${a.id} and key=${key}`;
      await sql`insert into idempotency_keys(user_id,key,request_hash) values(${a.id},${pending},${stored!.request_hash})`;
      expect(
        (
          await call(
            a.token,
            path,
            409,
            { ...body, name: 'Concurrent' },
            pending,
          )
        ).error.code,
      ).toBe('request_in_progress');
      const memberKey = crypto.randomUUID();
      for (const role of ['admin', 'operator']) {
        await sql`insert into memberships(organization_id,user_id,role_id) select organization_id,${member.id},id from roles where organization_id=${id} and key=${role} on conflict(organization_id,user_id) do update set role_id=excluded.role_id`;
        await call(
          member.token,
          path,
          role === 'operator' ? 403 : 201,
          body,
          memberKey,
        );
        if (role === 'operator') await call(member.token, audit, 403);
      }
    } finally {
      await app.close();
    }
  } finally {
    try {
      if (users.length)
        await sql.begin(async (tx) => {
          await tx`alter table public.audit_log disable trigger audit_change`;
          for (const {
            id,
          } of await tx`select id from organizations where slug in ${tx(slugs)} and id in (select organization_id from audit_log where action='organization.created' and actor_user_id in ${tx(users)})`) {
            await tx`delete from outbox_events where organization_id=${id}`;
            await tx`delete from audit_log where organization_id=${id}`;
            await tx`delete from facilities where organization_id=${id}`;
            await tx`delete from memberships where organization_id=${id}`;
            await tx`delete from role_permissions where role_id in (select id from roles where organization_id=${id})`;
            await tx`delete from roles where organization_id=${id}`;
            await tx`delete from organizations where id=${id}`;
          }
          await tx`alter table public.audit_log enable trigger audit_change`;
          const active =
            await tx`select 1 from pg_trigger where tgrelid='public.audit_log'::regclass and tgname='audit_change' and tgenabled='O'`;
          if (!active.length) throw Error('Trigger de auditoría inactivo');
          await tx`delete from auth.users where id in ${tx(users)}`;
        });
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
}, 45000);
