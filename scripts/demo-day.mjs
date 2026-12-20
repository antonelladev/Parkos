// Recorrido de un día completo contra Parkos local (API en 127.0.0.1:3001).
// Crea un usuario, una organización y una instalación DEMO nuevas; no borra ni toca otros datos.
// El tiempo se comprime: cada salida cobra la primera fracción de la tarifa.
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';

const API = process.env.PARKOS_API ?? 'http://127.0.0.1:3001';
const AUTH = 'http://127.0.0.1:54321/auth/v1';
const status = spawnSync('supabase', ['status', '-o', 'env'], {
  encoding: 'utf8',
});
if (status.status !== 0)
  throw Error('Base local apagada. Ejecuta pnpm db:start.');
const env = parseEnv(status.stdout);
const apikey = env.ANON_KEY || env.PUBLISHABLE_KEY;
const tag = Date.now().toString(36);
const log = [];
function ok(step, detail = '') {
  log.push([step, detail]);
  console.log('✓ ' + step + (detail ? ' · ' + detail : ''));
}
async function signup() {
  const res = await fetch(AUTH + '/signup', {
    method: 'POST',
    headers: { apikey, 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'demo-dia-' + crypto.randomUUID() + '@example.com',
      password: crypto.randomUUID(),
    }),
  });
  const data = await res.json();
  assert.ok(data.access_token, 'Auth local no emitió sesión');
  return data.access_token;
}
function client(token) {
  return async (method, path, body, expected, key = crypto.randomUUID()) => {
    const res = await fetch(API + path, {
      method,
      headers: {
        authorization: 'Bearer ' + token,
        ...(method === 'GET' ? {} : { 'idempotency-key': key }),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (expected)
      assert.equal(res.status, expected, method + ' ' + path + ' → ' + text);
    else
      assert.ok(res.ok, method + ' ' + path + ' → ' + res.status + ' ' + text);
    return text ? JSON.parse(text) : null;
  };
}
const call = client(await signup());
const stranger = client(await signup());
const { id: org } = await call('POST', '/v1/organizations', {
  name: 'DEMO día completo ' + tag,
  slug: 'demo-dia-' + tag,
});
const facility = await call('POST', `/v1/organizations/${org}/facilities`, {
  name: 'DEMO Parqueo Centro (simulado)',
  timezone: 'America/La_Paz',
  currency: 'BOB',
  isDemo: true,
});
const f = `/v1/organizations/${org}/facilities/${facility.id}/`;
ok('Organización e instalación demo creadas', 'DEMO día completo ' + tag);

await call('POST', f + 'spaces', {
  vehicleType: 'car',
  prefix: 'A',
  from: 1,
  count: 20,
});
await call('POST', f + 'spaces', {
  vehicleType: 'motorcycle',
  zone: 'Motos',
  prefix: 'M',
  from: 1,
  count: 5,
});
for (const vehicleType of ['car', 'motorcycle'])
  await call('POST', f + 'tariffs', {
    vehicleType,
    freeMinutes: 0,
    fractionMinutes: 15,
    fractionCents: vehicleType === 'car' ? '300' : '150',
    hourCents: '1000',
    dayCents: '8000',
  });
ok('Plazas y tarifas', '20 autos, 5 motos, Bs 3 y Bs 1,50 por fracción');

await call('POST', f + 'shifts', { openingFloat: '10000' });
ok('Caja abierta', 'fondo Bs 100');

const spaces = await call('GET', f + 'spaces');
const cars = spaces.filter((s) => s.vehicleType === 'car');
const sessions = [];
for (let i = 1; i <= 12; i++) {
  const moto = i > 10;
  sessions.push(
    await call('POST', f + 'sessions', {
      plate: 'DEM' + String(i).padStart(3, '0'),
      vehicleType: moto ? 'motorcycle' : 'car',
      ...(i <= 6 ? { spaceId: cars[i - 1].id } : {}),
    }),
  );
}
await call(
  'POST',
  f + 'sessions',
  { plate: 'DEM001', vehicleType: 'car' },
  409,
);
ok('Entradas de la mañana', '12 vehículos, placa repetida rechazada');

const plan = [
  'enter',
  'enter',
  'enter',
  'enter',
  'enter',
  'fault',
  'fault',
  'repair',
  'exit',
  'exit',
];
for (const action of plan)
  await call('POST', f + 'simulation/step', { action });
const map = await call('GET', f + 'map');
const simOpen = map.spaces.filter(
  (s) => s.state === 'occupied' && s.simulated,
).length;
assert.equal(
  map.spaces.filter((s) => s.state === 'occupied' && !s.simulated).length,
  6,
);
assert.equal(simOpen, 3);
assert.equal(map.spaces.filter((s) => s.state === 'out_of_service').length, 1);
assert.ok(
  !JSON.stringify(map).includes('DEM0'),
  'el mapa no debe mostrar placas',
);
ok(
  'Simulador y mapa',
  '6 reales y 3 simulados ocupando plazas, 1 fuera de servicio, sin placas',
);

const simulatedOpen = await call('GET', f + 'sessions?status=open&plate=SIM');
await call('POST', f + `sessions/${simulatedOpen[0].id}/exit`, undefined, 404);
ok('Lo simulado no se cobra', 'salida real de un SIM rechazada');

let cash = 0n,
  qr = 0n;
for (const s of sessions.slice(0, 10)) {
  const closed = await call('POST', f + `sessions/${s.id}/exit`);
  const amount = BigInt(closed.amountCents);
  assert.ok(amount > 0n);
  const index = sessions.indexOf(s);
  if (index < 7) {
    const key = crypto.randomUUID();
    const body = { method: 'cash', received: String(amount + 200n) };
    const paid = await call(
      'POST',
      f + `sessions/${s.id}/payments`,
      body,
      201,
      key,
    );
    assert.deepEqual(
      await call('POST', f + `sessions/${s.id}/payments`, body, 201, key),
      paid,
    );
    await call('POST', f + `sessions/${s.id}/payments`, body, 409);
    assert.equal(paid.change, '200');
    cash += amount;
  } else {
    const intent = await call('POST', f + `sessions/${s.id}/payments`, {
      method: 'qr_simulated',
    });
    if (index === 9) {
      await call('POST', f + `payments/${intent.id}/cancel`);
      await call('POST', f + `sessions/${s.id}/payments`, {
        method: 'cash',
        received: String(amount),
      });
      cash += amount;
    } else {
      await call('POST', f + `payments/${intent.id}/simulate-confirmation`);
      qr += amount;
    }
  }
}
await call('POST', f + `sessions/${sessions[0].id}/exit`, undefined, 409);
assert.deepEqual(await call('GET', f + 'sessions/unpaid'), []);
ok(
  'Salidas y cobros',
  `8 en efectivo (Bs ${Number(cash) / 100}), 2 por QR simulado (Bs ${Number(qr) / 100}), 1 QR cancelado y cobrado en efectivo, sin cobros dobles`,
);

const board = await call('GET', f + 'dashboard');
assert.equal(board.cash, String(cash));
assert.equal(board.qr, String(qr));
assert.equal(board.open, 2);
ok(
  'Panel del dueño',
  `efectivo ${board.cash}, QR ${board.qr}, 2 vehículos reales dentro`,
);

const expected = 10000n + cash;
const closure = await call('POST', f + 'shifts/current/close', {
  counted: String(expected - 500n),
  note: 'Faltan Bs 5 (prueba)',
});
assert.equal(closure.expected, String(expected));
assert.equal(closure.difference, '-500');
const after = await call('GET', f + 'dashboard');
assert.ok(after.incidents.some((i) => i.kind === 'shift'));
ok(
  'Cierre de caja',
  `esperado ${closure.expected}, contado ${closure.counted}, diferencia ${closure.difference} visible en el panel`,
);

await stranger('GET', f + 'map', undefined, 404);
await stranger('GET', f + 'dashboard', undefined, 404);
await stranger(
  'POST',
  f + 'sessions',
  { plate: 'INTRUS', vehicleType: 'car' },
  404,
);
ok('Aislamiento', 'otra cuenta no ve ni opera esta instalación');
console.log(
  `\nDía completo correcto: ${log.length} etapas. Instalación: "${facility.name}" en "DEMO día completo ${tag}".`,
);
