// Solo en la Mac local. El QR codifica texto sin instrucciones de pago.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';

const API = process.env.PARKOS_API_URL || 'http://127.0.0.1:3013';
assert.ok(
  ['127.0.0.1', 'localhost'].includes(new URL(API).hostname),
  'Solo contra el API local',
);
const AUTH = 'http://127.0.0.1:54321/auth/v1';
const status = spawnSync('supabase', ['status', '-o', 'env'], {
  env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' },
  encoding: 'utf8',
});
if (status.status !== 0)
  throw Error('Base local apagada. Ejecuta pnpm db:start.');
const env = parseEnv(status.stdout);
const apikey = env.ANON_KEY || env.PUBLISHABLE_KEY;
function client(token) {
  return async (method, path, body, expected, key = crypto.randomUUID()) => {
    const res = await fetch(API + path, {
      method,
      redirect: 'error',
      headers: {
        authorization: 'Bearer ' + token,
        ...(method === 'GET' ? {} : { 'idempotency-key': key }),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (expected === 404 && res.status === 404) return null;
    const text = await res.text();
    if (expected && expected !== 404)
      assert.equal(res.status, expected, method + ' ' + path + ' → ' + text);
    else
      assert.ok(res.ok, method + ' ' + path + ' → ' + res.status + ' ' + text);
    return text ? JSON.parse(text) : null;
  };
}

const requestIndex = process.argv.indexOf('--request');
const driver = requestIndex >= 0 || process.argv.includes('--driver-profile');
const approve = process.argv.includes('--approve');
assert.ok(!(driver && approve), 'Elige una operación DEMO');
// Un solo parqueo comercial con 12 plazas y 5 entradas simuladas.
const commercial = process.argv.includes('--commercial');
const near = process.argv.indexOf('--near');
const center = process.argv[near + 1]?.split(',').map(Number);
if (
  !driver &&
  !approve &&
  (near < 0 ||
    center?.length !== 2 ||
    !center.every(Number.isFinite) ||
    Math.abs(center[0]) > 89 ||
    Math.abs(center[1]) > 179)
)
  throw Error('Usa --near lat,lng');
// Archivos privados por ejecución. Sin argumento se usa la última siembra local.
const folder = join(tmpdir(), 'parkos-market-' + process.getuid());
mkdirSync(folder, { mode: 0o700, recursive: true });
const info = lstatSync(folder);
assert.ok(
  info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077),
  'Directorio temporal inseguro',
);
function readOwner() {
  const name =
    process.argv[process.argv.indexOf('--approve') + 1] ??
    readdirSync(folder)
      .filter((n) => /^owner-\d+\.json$/.test(n))
      .sort()
      .at(-1);
  assert.ok(
    name && /^owner-\d+\.json$/.test(name),
    'Primero ejecuta --near lat,lng',
  );
  return JSON.parse(readFileSync(join(folder, name), 'utf8'));
}
const driverFile = join(folder, 'driver.json');
const saved = driver && readdirSync(folder).includes('driver.json');
const state = saved
  ? JSON.parse(readFileSync(driverFile, 'utf8'))
  : approve
    ? readOwner()
    : {
        email: 'demo-market-' + crypto.randomUUID() + '@example.com',
        password: crypto.randomUUID(),
        ids: [],
      };
const res = await fetch(
  AUTH + (approve || saved ? '/token?grant_type=password' : '/signup'),
  {
    method: 'POST',
    headers: { apikey, 'content-type': 'application/json' },
    body: JSON.stringify({ email: state.email, password: state.password }),
  },
);
const { access_token, user } = await res.json();
assert.ok(access_token, 'Sin sesión de dueño local');
const call = client(access_token);
const root = '/v1/organizations';
if (driver) {
  if (!saved)
    writeFileSync(driverFile, JSON.stringify(state), {
      mode: 0o600,
      flag: 'wx',
    });
  const admin = env.SERVICE_ROLE_KEY;
  assert.ok(admin);
  const update = await fetch(AUTH + '/admin/users/' + user.id, {
    method: 'PUT',
    headers: {
      apikey: admin,
      authorization: 'Bearer ' + admin,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ app_metadata: { parkos_demo: true } }),
  });
  assert.ok(update.ok);
  await call(
    'PUT',
    '/v1/marketplace/profile',
    { displayName: 'Conductor DEMO', vehiclePlate: 'DEMO-123' },
    201,
  );
  if (requestIndex >= 0) {
    const listingId = process.argv[requestIndex + 1];
    assert.ok(listingId);
    const start = (Math.floor(Date.now() / 1800000) + 1) * 1800000;
    const booking = await call(
      'POST',
      '/v1/marketplace/bookings',
      {
        listingId,
        from: new Date(start).toISOString(),
        to: new Date(start + 7200000).toISOString(),
      },
      201,
    );
    assert.equal(booking.demo, true);
    console.log('Solicitud DEMO', booking.id);
  }
} else if (approve) {
  const base = root + '/' + state.org + '/bookings';
  let count = 0;
  async function* pages() {
    let url = base;
    while (url) {
      const page = await call('GET', url);
      yield* page.items;
      url = page.nextBefore
        ? base + '?before=' + encodeURIComponent(page.nextBefore)
        : '';
    }
  }
  for await (const b of pages()) {
    if (!b.demo || !state.ids.includes(b.listingId)) continue;
    const path = base + '/' + b.id;
    if (b.status === 'requested' && Date.parse(b.expiresAt) > Date.now()) {
      await call('POST', path + '/confirm', {});
      console.log('DEMO confirmada', b.id);
      count++;
    }
    if (b.status !== 'confirmed') continue;
    for (const kind of ['booking', 'overtime']) {
      const pay = path + '/payments/' + kind;
      if (!(await call('GET', pay + '/proof', undefined, 404))) continue;
      const result = await fetch(API + pay + '/accept', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + access_token,
          'idempotency-key': crypto.randomUUID(),
        },
      });
      if (result.ok) {
        console.log('DEMO aceptado', b.id, kind);
        count++;
      } else assert.equal(result.status, 409);
    }
  }
  console.log('DEMO operaciones realizadas', count);
} else {
  state.org = (
    await call('POST', root, {
      name: 'Dueño DEMO',
      slug: 'demo-market-' + Date.now(),
    })
  ).id;
  const facilities = root + '/' + state.org + '/facilities';
  const qr =
    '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';
  for (let i = 0; i < (commercial ? 1 : 3); i++) {
    const title = commercial
      ? 'DEMO Parqueo Central'
      : 'DEMO Garaje ' + (i + 1);
    const { id } = await call('POST', facilities, {
      name: title,
      timezone: 'America/La_Paz',
      currency: 'BOB',
      isDemo: true,
    });
    const f = facilities + '/' + id;
    const vehicleType = 'car';
    await call('POST', f + '/spaces', {
      vehicleType,
      prefix: 'A',
      from: 1,
      count: commercial ? 12 : 2,
    });
    await call('POST', f + '/tariffs', {
      vehicleType,
      freeMinutes: 0,
      fractionMinutes: 15,
      fractionCents: '300',
      hourCents: '1000',
      dayCents: '8000',
    });
    await call('PUT', f + '/payment-qr', { mime: 'image/png', base64: qr });
    const listing = await call('POST', f + '/listings', {
      vehicleType,
      kind: commercial ? 'commercial' : 'private',
      title,
      address: 'Calle DEMO ' + (i + 1),
      lat: center[0] + (i - 1) * 0.0008,
      lng: center[1],
    });
    const item = f + '/listings/' + listing.id;
    await call('PUT', item + '/windows', {
      windows: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        startsAt: '00:00',
        endsAt: '24:00',
      })),
    });
    await call('PATCH', item, { status: 'published' });
    for (let n = 0; commercial && n < 5; n++)
      await call('POST', f + '/simulation/step', { action: 'enter' });
    state.ids.push(listing.id);
    console.log(title, 'publicado', listing.id);
  }
  const file = 'owner-' + Date.now() + '.json';
  writeFileSync(join(folder, file), JSON.stringify(state), {
    mode: 0o600,
    flag: 'wx',
  });
  console.log(
    'Credenciales temporales privadas. Para aprobar esta siembra ejecuta node scripts/market-demo.mjs --approve ' +
      file,
  );
}
