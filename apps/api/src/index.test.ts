import { test, expect, vi, afterAll } from 'vitest';
import { me, facility, newOrganization, newFacility } from '@parkos/contracts';
import {
  exportSPKI,
  SignJWT,
  generateKeyPair,
  exportJWK,
  UnsecuredJWT,
} from 'jose';
import { Writable } from 'node:stream';
import { createApp } from './index.js';
import { config } from './auth.js';
const settings = {
  DATABASE_URL: 'postgres://parkos_api@127.0.0.1:1/postgres',
  SUPABASE_URL: 'https://auth.example.org',
  PORT: 3001,
  NODE_ENV: 'production',
};
const pair = await generateKeyPair('ES256');
const key = await exportJWK(pair.publicKey);
const payload = {
  iss: settings.SUPABASE_URL + '/auth/v1',
  aud: 'authenticated',
  role: 'authenticated',
  sub: crypto.randomUUID(),
  exp: Math.floor(Date.now() / 1000) + 600,
};
function sign(
  change: Record<string, unknown> = {},
  privateKey = pair.privateKey,
) {
  return new SignJWT({ ...payload, ...change })
    .setProtectedHeader({ alg: 'ES256' })
    .sign(privateKey);
}
const token = await sign();
const headers = { authorization: 'Bearer ' + token };
let logs = '';
const app = createApp(
  settings,
  new Writable({
    write(chunk, _, done) {
      logs += chunk;
      done();
    },
  }),
);
vi.stubGlobal(
  'fetch',
  vi.fn(async () => Response.json({ keys: [key] })),
);
afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
});
test('health and valid JWT', async () => {
  expect((await app.inject('/health')).json()).toEqual({ status: 'ok' });
  expect(
    (await app.inject({ url: '/v1/organizations/bad/facilities', headers }))
      .statusCode,
  ).toBe(400);
  expect(fetch).toHaveBeenCalledWith(
    payload.iss + '/.well-known/jwks.json',
    expect.anything(),
  );
});
test('invalid credentials', async () => {
  const hs = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .sign(crypto.getRandomValues(new Uint8Array(32)));
  for (const bad of [
    '',
    await sign({}, (await generateKeyPair('ES256')).privateKey),
    await sign({ exp: 1 }),
    await sign({ exp: undefined }),
    await sign({ iss: 'other' }),
    await sign({ aud: 'other' }),
    await sign({ role: 'anon' }),
    await sign({ sub: 'bad' }),
    new UnsecuredJWT(payload).encode(),
    hs,
  ]) {
    const res = await app.inject({
      url: '/v1/me',
      headers: bad ? { authorization: 'Bearer ' + bad } : {},
    });
    expect(res.statusCode).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Bearer');
    expect(res.json().error.code).toBe('unauthorized');
  }
  for (const k of ['DATABASE_URL', 'SUPABASE_URL', 'PORT'])
    expect(config.safeParse({ ...settings, [k]: undefined }).success).toBe(
      false,
    );
});
test('redaction', () => {
  app.log.info({ headers });
  expect(logs).toContain('[Redacted]');
  expect(logs).not.toContain(token);
});
test('errors and validation before SQL', async () => {
  const url = '/v1/organizations/' + crypto.randomUUID() + '/facilities';
  for (const [body, status] of [
    ['{', 400],
    ['x'.repeat(1100000), 413],
    [JSON.stringify({ name: 'a', timezone: 'UTC', currency: 'bob' }), 400],
    [JSON.stringify({ name: 'a', timezone: 'bad', currency: 'BOB' }), 400],
  ] as const) {
    const res = await app.inject({
      url,
      method: 'POST',
      headers: {
        ...headers,
        'idempotency-key': crypto.randomUUID(),
        'content-type': 'application/json',
      },
      payload: body,
    });
    expect(res.statusCode).toBe(status);
    expect(res.json().error.code).toBe('validation_failed');
  }
  expect((await app.inject('/missing')).json().error.code).toBe('not_found');
  const db = await app.inject({ url: '/v1/me', headers });
  expect(db.statusCode).toBe(500);
  expect(db.body).not.toMatch(/select|stack|Bearer|postgres/i);
  expect(db.body).not.toContain(token);
});
test('JWKS outage', async () => {
  vi.mocked(fetch).mockRejectedValueOnce(Error('offline'));
  const other = createApp(settings);
  try {
    expect((await other.inject({ url: '/v1/me', headers })).statusCode).toBe(
      503,
    );
  } finally {
    await other.close();
  }
});

test('SQLSTATE se traduce sin exponer detalles', async () => {
  const server = createApp(
    settings,
    new Writable({
      write(chunk, _, done) {
        logs += chunk;
        done();
      },
    }),
  );
  try {
    const cases = [
      ['23505', 409],
      ['55P03', 503],
      ['23514', 400],
      ['42501', 403],
      ['XX000', 500],
    ] as const;
    for (const [code] of cases) {
      server.get('/' + code, async () => {
        throw Object.assign(Error('SELECT secreto'), {
          code,
          parameters: [token],
          query: 'consulta privada',
          headers,
        });
      });
    }
    for (const [code, status] of cases) {
      const res = await server.inject('/' + code);
      expect(res.statusCode).toBe(status);
      expect(res.body).not.toMatch(/SELECT|secreto|stack/);
      if (status === 500) {
        expect(logs).toContain('"errorCode":"XX000"');
        expect(logs).toContain('"errorName":"Error"');
        expect(logs).not.toMatch(/SELECT|secreto|consulta privada|Bearer/);
        expect(logs).not.toContain(token);
      }
    }
  } finally {
    await server.close();
  }
});

test.each(['development', 'production'])(
  'rechaza HS256 en %s',
  async (NODE_ENV) => {
    const server = createApp({ ...settings, NODE_ENV });
    try {
      for (const secret of [
        crypto.getRandomValues(new Uint8Array(32)),
        new TextEncoder().encode(await exportSPKI(pair.publicKey)),
      ]) {
        const jwt = await new SignJWT(payload)
          .setProtectedHeader({ alg: 'HS256' })
          .sign(secret);
        expect(
          (
            await server.inject({
              url: '/v1/me',
              headers: { authorization: 'Bearer ' + jwt },
            })
          ).statusCode,
        ).toBe(401);
      }
    } finally {
      await server.close();
    }
  },
);
test('HTTPS obligatorio en producción', () => {
  const local = { ...settings, SUPABASE_URL: 'http://localhost:54321' };
  expect(config.safeParse(local).success).toBe(false);
  expect(config.safeParse({ ...local, NODE_ENV: 'development' }).success).toBe(
    true,
  );
});
test('las respuestas preservan las cadenas almacenadas', () => {
  const id = payload.sub;
  const org = { name: '  SQL ', slug: 'SQL_1' };
  const site = { name: '  ', timezone: 'posix/Europe/Madrid', currency: 'EUR' };
  expect(newOrganization.safeParse(org).success).toBe(false);
  expect(newFacility.safeParse({ ...site, name: 'SQL' }).success).toBe(false);
  const profile = {
    userId: id,
    organizations: [{ ...org, id, role: 'owner' }],
  };
  const row = { ...site, isDemo: false, id, organizationId: id };
  expect(me.parse(profile)).toEqual(profile);
  expect(facility.parse(row)).toEqual(row);
});

test('cabeceras inválidas antes de SQL', async () => {
  for (const key of [
    '',
    'short',
    'x'.repeat(129),
    'abcdefgh\tij',
    ['abcdefgh', 'ijklmnop'],
  ]) {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/organizations',
      headers: { ...headers, 'idempotency-key': key },
      payload: { name: 'A', slug: 'valid' },
    });
    expect(res.statusCode).toBe(400);
  }
});
test('paginación inválida antes de SQL', async () => {
  for (const query of [
    'before=abc',
    'before=9223372036854775808',
    'limit=0',
    'limit=101',
  ]) {
    const res = await app.inject({
      url: '/v1/organizations/' + crypto.randomUUID() + '/audit?' + query,
      headers,
    });
    expect(res.statusCode).toBe(400);
  }
});
