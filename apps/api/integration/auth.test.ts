import { spawnSync } from 'node:child_process';
import { test, expect } from 'vitest';
import { connect, localUrls } from '@parkos/db';
import { createApp } from '../src/index.js';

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
      ) {
        const res = await app.inject({
          method: payload ? 'POST' : 'GET',
          url,
          headers: token ? { authorization: 'Bearer ' + token } : {},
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
      const { id } = await call(a.token, root, 201, first);
      const other = await call(b.token, root, 201, {
        name: 'B',
        slug: slugs[1],
      });
      expect((await call(a.token, root, 409, first)).error.code).toBe(
        'conflict',
      );
      const path = root + '/' + id + '/facilities',
        foreign = root + '/' + other.id + '/facilities';
      const body = {
        name: 'Parking',
        timezone: 'America/La_Paz',
        currency: 'BOB',
      };
      await call('', path, 401);
      await call(a.token, root + '/bad/facilities', 400);
      await call(a.token, path, 400, { ...body, currency: 'bob' });
      await call(a.token, path, 400, { ...body, timezone: 'invalid' });
      await call(b.token, foreign, 201, body);
      await call(a.token, foreign, 404);
      await call(a.token, foreign, 404, body);
      const created = await call(a.token, path, 201, body);
      expect(await call(a.token, path, 200)).toEqual([created]);
      expect(await call(a.token, '/v1/me', 200)).toEqual({
        userId: a.id,
        organizations: [{ ...first, id, role: 'owner' }],
      });
      for (const role of ['operator', 'admin']) {
        await sql`insert into memberships(organization_id,user_id,role_id) select organization_id,${member.id},id from roles where organization_id=${id} and key=${role} on conflict(organization_id,user_id) do update set role_id=excluded.role_id`;
        await call(member.token, path, role === 'operator' ? 403 : 201, body);
      }
    } finally {
      await app.close();
    }
  } finally {
    try {
      if (users.length)
        await sql.begin(async (tx) => {
          for (const {
            id,
          } of await tx`select id from organizations where slug in ${tx(slugs)}`) {
            await tx`delete from facilities where organization_id=${id}`;
            await tx`delete from memberships where organization_id=${id}`;
            await tx`delete from role_permissions where role_id in (select id from roles where organization_id=${id})`;
            await tx`delete from roles where organization_id=${id}`;
            await tx`delete from organizations where id=${id}`;
          }
          await tx`delete from auth.users where id in ${tx(users)}`;
        });
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
}, 45000);
