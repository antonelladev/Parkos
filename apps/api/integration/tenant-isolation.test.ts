import { createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test, expect } from 'vitest';
import { connect, localUrls } from '@parkos/db';
import { createApp } from '../src/index.js';

import { registeredRoutes, checkIsolation } from '../src/hardening.js';
const base = 'http://127.0.0.1:54321';
const auth = base + '/auth/v1';
function credentials() {
  const result = spawnSync('supabase', ['status', '-o', 'env'], {
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' },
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
      PORT: 3013,
      NODE_ENV: 'test',
      SIMULATED_PROVIDER_SECRET: 'test-signing',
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
      const parking = tenant + '/facilities/:facilityId';
      const batch = {
        zone: 'General',
        prefix: 'A-',
        from: 1,
        count: 2,
        vehicleType: 'car',
      };
      const rate = {
        vehicleType: 'car',
        freeMinutes: 0,
        fractionMinutes: 15,
        fractionCents: '125',
        hourCents: '450',
        dayCents: '1500',
      };
      const entry = { plate: 'ab-123', vehicleType: 'car' };
      const webhook = '/v1/providers/simulated/webhook';
      const market = '/v1/marketplace',
        offers = market + '/listings',
        requests = market + '/bookings',
        managed = tenant + '/bookings';
      const cases = [
        { method: 'GET', url: market + '/profile' },
        { method: 'PUT', url: market + '/profile' },
        { method: 'GET', url: offers + '/:listingId/photos/:position' },
        { method: 'GET', url: tenant + '/listings' },
        { method: 'GET', url: tenant + '/earnings' },
        ...(['GET', 'PUT', 'DELETE'] as const).map((method) => ({
          method,
          url: parking + '/listings/:listingId/photos/:position',
        })),
        { method: 'POST', url: requests + '/:id/check-out' },
        { method: 'POST', url: requests + '/:id/check-in' },
        { method: 'PUT', url: requests + '/:id/payments/:kind/proof' },
        { method: 'GET', url: requests + '/:id/payment-qr' },
        { method: 'GET', url: requests + '/:id' },
        { method: 'POST', url: managed + '/:id/payments/:kind/reject' },
        { method: 'POST', url: managed + '/:id/payments/:kind/accept' },
        { method: 'GET', url: managed + '/:id/payments/:kind/proof' },
        { method: 'PUT', url: parking + '/payment-qr' },
        { method: 'GET', url: parking + '/payment-qr' },
        { method: 'POST', url: parking + '/listings' },
        { method: 'PATCH', url: parking + '/listings/:listingId' },
        { method: 'PUT', url: parking + '/listings/:listingId/windows' },
        { method: 'GET', url: offers },
        { method: 'GET', url: offers + '/:listingId' },
        { method: 'GET', url: requests },
        { method: 'POST', url: requests },
        { method: 'POST', url: requests + '/:id/cancel' },
        { method: 'GET', url: managed },
        { method: 'POST', url: managed + '/:id/confirm' },
        { method: 'POST', url: managed + '/:id/reject' },
        { method: 'GET', url: parking + '/map' },
        { method: 'GET', url: parking + '/dashboard' },
        {
          method: 'PATCH',
          url: parking + '/spaces/:spaceId/layout',
          body: { x: 1, y: 0, rotation: 90 },
        },
        { method: 'DELETE', url: parking + '/spaces/:spaceId' },
        {
          method: 'POST',
          url: parking + '/simulation/step',
          body: { action: 'enter' },
        },
        { method: 'POST', url: webhook, body: {} },
        { method: 'GET', url: parking + '/shifts/current' },
        { method: 'GET', url: parking + '/shifts' },
        { method: 'GET', url: parking + '/sessions/unpaid' },
        { method: 'GET', url: parking + '/payments/:paymentId' },
        {
          method: 'POST',
          url: parking + '/shifts',
          body: { openingFloat: '0' },
        },
        {
          method: 'POST',
          url: parking + '/shifts/current/close',
          body: { counted: '0' },
        },
        {
          method: 'POST',
          url: parking + '/sessions/:sessionId/payments',
          body: { method: 'cash', received: '1' },
        },
        {
          method: 'POST',
          url: parking + '/payments/:paymentId/cancel',
          body: {},
        },
        {
          method: 'POST',
          url: parking + '/payments/:paymentId/simulate-confirmation',
          body: {},
        },

        { method: 'GET', url: parking + '/spaces' },
        { method: 'POST', url: parking + '/spaces', body: batch },
        {
          method: 'PATCH',
          url: parking + '/spaces/:spaceId',
          body: { status: 'active' },
        },
        { method: 'GET', url: parking + '/tariffs' },
        { method: 'POST', url: parking + '/tariffs', body: rate },
        { method: 'GET', url: parking + '/sessions' },
        { method: 'POST', url: parking + '/sessions', body: entry },
        {
          method: 'POST',
          url: parking + '/sessions/:sessionId/exit',
          body: {},
        },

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
(select count(*) from payments where organization_id in (${id},${other.id})) payments,
(select count(*) from cash_shifts where organization_id in (${id},${other.id})) shifts,
 (select count(*) from outbox_events where organization_id in (${id},${other.id})) outbox,
 (select count(*) from facilities where organization_id in (${id},${other.id})) facilities,
 (select count(*) from audit_log where organization_id in (${id},${other.id})) events,
 (select count(*) from memberships where organization_id in (${id},${other.id})) members,
 (select count(*) from organizations where id in (${id},${other.id})) orgs,
 (select count(*) from idempotency_keys where user_id in (${a.id},${b.id})) keys`;
      for (const c of matrix) {
        const url = c.url
          .replace(':orgId', id)
          .replace(':kind', 'booking')
          .replace(':position', '0')
          .replace(/:(facility|space|session|payment|listing)Id|:id/g, () =>
            crypto.randomUUID(),
          );
        const before = await counts();
        const inject = (token?: string) =>
          app.inject({
            method: c.method,
            url,
            payload: 'body' in c ? (c.body as object) : undefined,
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

      const site = path + '/' + created.id;
      const spaces = site + '/spaces',
        tariffs = site + '/tariffs',
        sessions = site + '/sessions';
      await call(b.token, foreign + '/' + created.id + '/spaces', 404);
      expect((await call(a.token, sessions, 409, entry)).error.code).toBe(
        'missing_tariff',
      );
      const [spot] = await call(a.token, spaces, 201, batch);
      await call(a.token, spaces, 409, { ...batch, from: 0 });
      expect(await call(a.token, spaces, 200)).toHaveLength(2);
      const original = await call(a.token, tariffs, 201, rate);
      async function race(first: object, second: object, reason: string) {
        const replies = await Promise.all(
          [first, second].map((payload) =>
            app.inject({
              method: 'POST',
              url: sessions,
              payload,
              headers: {
                authorization: 'Bearer ' + member.token,
                'idempotency-key': crypto.randomUUID(),
              },
            }),
          ),
        );
        expect(replies.map((r) => r.statusCode).sort()).toEqual([201, 409]);
        expect(
          replies.find((r) => r.statusCode === 409)!.json().error.code,
        ).toBe(reason);
        return replies.find((r) => r.statusCode === 201)!.json();
      }
      const opened = await race(
        entry,
        { ...entry, plate: 'AB 123' },
        'plate_inside',
      );
      const assigned = await race(
        { ...entry, plate: 'XYZ1', spaceId: spot.id },
        { ...entry, plate: 'XYZ2', spaceId: spot.id },
        'space_occupied',
      );
      const map = () => call(a.token, site + '/map', 200);
      const live = await map();
      expect(live.spaces[0]).toMatchObject({
        state: 'occupied',
        simulated: false,
      });
      expect(JSON.stringify(live)).not.toMatch(/plate|XYZ/i);
      const change = (url: string, payload?: Record<string, number>) =>
        app.inject({
          method: payload ? 'PATCH' : 'DELETE',
          url,
          payload,
          headers: {
            authorization: 'Bearer ' + a.token,
            'idempotency-key': crypto.randomUUID(),
          },
        });
      expect(
        (
          await change(spaces + '/' + spot.id + '/layout', {
            x: 1,
            y: 0,
            rotation: 90,
          })
        ).statusCode,
      ).toBe(409);
      await call(a.token, site + '/simulation/step', 403, { action: 'enter' });
      const patch = async () =>
        app.inject({
          url: spaces + '/' + spot.id,
          method: 'PATCH',
          headers: {
            authorization: 'Bearer ' + a.token,
            'idempotency-key': crypto.randomUUID(),
          },
          payload: { status: 'out_of_service' },
        });
      expect((await patch()).statusCode).toBe(409);
      expect(
        (await call(a.token, sessions + '?status=open&plate=ab', 200)).map(
          (r: { id: string }) => r.id,
        ),
      ).toEqual([opened.id]);
      await sql`update parking_sessions set entered_at=now()-interval '2 minutes' where organization_id=${id} and id=${opened.id}`;
      const newer = await Promise.all(
        [1, 2].map(() =>
          call(a.token, tariffs, 201, { ...rate, fractionCents: '300' }),
        ),
      );
      expect(newer.map((r) => r.version).sort()).toEqual([2, 3]);
      expect((await call(a.token, tariffs, 200))[0].version).toBe(3);
      const shifts = site + '/shifts',
        current = shifts + '/current',
        close = current + '/close';
      await call(a.token, shifts, 201, { openingFloat: '100' });
      await call(a.token, shifts, 409, { openingFloat: '100' });
      const exit = sessions + '/' + opened.id + '/exit',
        exitKey = crypto.randomUUID();
      const closed = await call(member.token, exit, 201, {}, exitKey);
      expect(closed).toMatchObject({
        status: 'closed',
        plate: 'AB123',
        tariffVersionId: original.id,
        amountCents: '125',
      });
      expect(await call(member.token, exit, 201, {}, exitKey)).toEqual(closed);
      await call(member.token, exit, 409, {});
      expect(await call(a.token, sessions + '?status=closed', 200)).toEqual([
        closed,
      ]);
      await call(a.token, sessions + '/' + assigned.id + '/exit', 201, {});
      expect((await map()).spaces[0].state).toBe('free');
      expect((await change(spaces + '/' + spot.id)).statusCode).toBe(409);
      expect((await change(spaces + '/' + live.spaces[1].id)).statusCode).toBe(
        204,
      );
      expect((await patch()).statusCode).toBe(201);
      expect(
        (await call(a.token, sessions, 409, { ...entry, spaceId: spot.id }))
          .error.code,
      ).toBe('space_unavailable');
      const pay = sessions + '/' + opened.id + '/payments',
        cash = { method: 'cash', received: '200' };
      expect((await call(member.token, pay, 409, cash)).error.code).toBe(
        'shift_required',
      );
      const charges = await Promise.all(
        [1, 2].map(() =>
          app.inject({
            method: 'POST',
            url: pay,
            payload: cash,
            headers: {
              authorization: 'Bearer ' + a.token,
              'idempotency-key': crypto.randomUUID(),
            },
          }),
        ),
      );
      expect(charges.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      expect(charges.find((r) => r.statusCode === 201)!.json().change).toBe(
        '75',
      );
      const qrPath = sessions + '/' + assigned.id + '/payments';
      const cancelled = await call(a.token, qrPath, 201, {
        method: 'qr_simulated',
      });
      await call(
        a.token,
        site + '/payments/' + cancelled.id + '/cancel',
        201,
        {},
      );
      const qr = await call(a.token, qrPath, 201, { method: 'qr_simulated' });
      expect(qr.simulated).toBe(true);
      await call(a.token, close, 409, { counted: '200' });
      const blind = await call(a.token, current, 200);
      expect(Object.keys(blind).sort()).toEqual([
        'cashCount',
        'id',
        'pending',
        'qrCount',
      ]);
      expect(blind.pending[0].id).toBe(qr.id);
      function notify(reference: string) {
        const payload = JSON.stringify({
          reference,
          eventId: crypto.randomUUID(),
          status: 'succeeded',
        });
        return (secret: string) =>
          app.inject({
            url: webhook,
            method: 'POST',
            payload,
            headers: {
              'content-type': 'application/json',
              'x-signature': createHmac('sha256', secret)
                .update(payload)
                .digest('hex'),
            },
          });
      }
      expect(
        (await notify(cancelled.reference)('test-signing')).statusCode,
      ).toBe(409);
      const post = notify(qr.reference);
      expect((await post('bad')).statusCode).toBe(401);
      expect(
        (await call(a.token, site + '/payments/' + qr.id, 200)).status,
      ).toBe('pending');
      for (let i = 0; i < 2; i++)
        expect((await post('test-signing')).statusCode).toBe(200);
      expect(
        (await call(a.token, site + '/payments/' + qr.id, 200)).status,
      ).toBe('succeeded');
      expect(
        (await emitted()).filter((e) => e.type === 'payment.succeeded'),
      ).toHaveLength(2);
      expect(await call(a.token, sessions + '/unpaid', 200)).toEqual([]);
      expect(await call(a.token, close, 201, { counted: '200' })).toMatchObject(
        { expected: '225', difference: '-25' },
      );
      expect(await call(a.token, site + '/dashboard', 200)).toMatchObject({
        cash: '125',
        qr: '125',
        total: '250',
        incidents: expect.arrayContaining([
          expect.objectContaining({ kind: 'shift' }),
        ]),
      });
      const demo =
        path +
        '/' +
        (
          await call(a.token, path, 201, {
            ...body,
            name: 'Demo',
            isDemo: true,
          })
        ).id;
      await call(a.token, demo + '/spaces', 201, { ...batch, count: 1 });
      await call(a.token, demo + '/tariffs', 201, rate);
      const publish = async (
        method: 'PATCH' | 'PUT' | 'DELETE',
        url: string,
        payload: Record<string, unknown>,
        status = 201,
      ) => {
        const res = await app.inject({
          method,
          url,
          payload,
          headers: {
            authorization: 'Bearer ' + a.token,
            'idempotency-key': crypto.randomUUID(),
          },
        });
        expect(res.statusCode).toBe(status);
      };
      const exact = {
        address: 'Calle privada 123',
        lat: -16.512347,
        lng: -68.123456,
      };
      const offer = await call(a.token, demo + '/listings', 201, {
        ...exact,
        title: 'Garaje',
        vehicleType: 'car',
      });
      const item = demo + '/listings/' + offer.id;
      expect(offer.demo).toBe(true);
      const photo = item + '/photos/0',
        visible = offers + '/' + offer.id + '/photos/0',
        pic = { mime: 'image/png', base64: 'iVBORw0KGgo=' };
      await publish('PUT', photo, { ...pic, mime: 'image/jpeg' }, 400);
      await publish('PUT', photo, pic);
      await publish('PUT', photo, pic);
      await call(b.token, visible, 404);
      expect(await call(a.token, photo, 200)).toMatchObject(pic);
      await call(member.token, photo, 403);
      await call(b.token, photo.replace(id, other.id), 404);
      const orgPath = root + '/' + id;
      expect(await call(a.token, orgPath + '/listings', 200)).toMatchObject([
        { photos: [0], spaces: 1, tariff: rate },
      ]);
      await call(member.token, orgPath + '/listings', 403);
      await call(member.token, orgPath + '/earnings', 403);
      await publish('PATCH', item, { status: 'published' }, 409);
      const day = new Date(Date.now() + 3 * 86400000);
      day.setUTCHours(14, 0, 0, 0);
      const interval = {
        from: day.toISOString(),
        to: new Date(+day + 3600000).toISOString(),
      };
      const query =
        '?' +
        new URLSearchParams({
          ...interval,
          vehicleType: 'car',
          lat: '-16.512',
          lng: '-68.123',
          radiusKm: '1',
        });
      const detail = offers + '/' + offer.id + query;
      await call(b.token, detail, 404);
      await publish('PUT', item + '/windows', {
        windows: [
          { weekday: day.getUTCDay(), startsAt: '10:00', endsAt: '11:00' },
        ],
      });
      await publish('PATCH', item, { status: 'published' });
      expect(await call(b.token, visible, 200)).toMatchObject(pic);
      await publish('DELETE', photo, {});
      await call(b.token, visible, 404);
      const result = await call(b.token, detail, 200);
      expect(result).toEqual({
        photos: [],
        id: offer.id,
        title: 'Garaje',
        vehicleType: 'car',
        kind: 'private',
        live: null,
        demo: true,
        distanceKm: expect.any(Number),
        approximateLocation: { lat: -16.512, lng: -68.123 },
        quote: { currency: 'BOB', amountCents: '450' },
      });
      expect(await call(b.token, offers + query, 200)).toContainEqual(result);
      const requestBody = { listingId: offer.id, ...interval };
      await call(a.token, requests, 409, requestBody);
      expect(
        (await call(member.token, requests, 409, requestBody)).error.code,
      ).toBe('own_listing');
      const visitor = await signup();
      const profile = market + '/profile',
        phone = '+59170000000';
      expect(await call(b.token, profile, 200)).toBeNull();
      expect((await call(b.token, requests, 409, requestBody)).error.code).toBe(
        'profile_required',
      );
      for (const u of [b, visitor]) {
        const res = await app.inject({
          method: 'PUT',
          url: profile,
          headers: {
            authorization: 'Bearer ' + u.token,
            'idempotency-key': crypto.randomUUID(),
          },
          payload: { displayName: 'Conductor prueba', phone },
        });
        expect(res.statusCode).toBe(201);
        expect(await call(u.token, profile, 200)).toMatchObject({ phone });
      }
      expect(await call(a.token, profile, 200)).toBeNull();
      const inbox = async (status: string) =>
        (await call(a.token, orgPath + '/bookings?status=' + status, 200))
          .items[0].driver;
      const bookingRace = await Promise.all(
        [b, visitor].map((user) =>
          app.inject({
            method: 'POST',
            url: requests,
            payload: requestBody,
            headers: {
              authorization: 'Bearer ' + user.token,
              'idempotency-key': crypto.randomUUID(),
            },
          }),
        ),
      );
      expect(bookingRace.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      const [driver, stranger] =
        bookingRace[0]!.statusCode === 201 ? [b, visitor] : [visitor, b];
      expect(await inbox('requested')).not.toHaveProperty('phone');
      const winner = bookingRace.find((r) => r.statusCode === 201)!.json();
      expect(winner).toMatchObject({
        demo: true,
        status: 'requested',
        quote: result.quote,
      });
      const decision = root + '/' + id + '/bookings/' + winner.id;
      await call(member.token, decision + '/confirm', 403, {});
      await call(
        stranger.token,
        requests + '/' + winner.id + '/cancel',
        404,
        {},
      );
      expect((await call(stranger.token, requests, 200)).items).toEqual([]);
      expect(
        (await call(driver.token, requests, 200)).items[0],
      ).not.toHaveProperty('address');
      await sql.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: stranger.id })},true)`;
        expect(
          await tx`select id from bookings where id=${winner.id}`,
        ).toHaveLength(0);
        expect(
          await tx`update bookings set status='cancelled' where id=${winner.id} returning id`,
        ).toHaveLength(0);
      });
      await expect(sql`insert into bookings(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo,driver_id)
 select organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo,driver_id from bookings where id=${winner.id}`).rejects.toMatchObject(
        { code: '23P01' },
      );
      await sql`update bookings set expires_at=now()-interval '1 minute' where id=${winner.id}`;
      await call(a.token, decision + '/confirm', 409, {});
      expect(
        await call(driver.token, requests + '/' + winner.id, 200),
      ).toMatchObject({ status: 'expired' });
      expect((await call(driver.token, requests, 200)).items[0].status).toBe(
        'expired',
      );
      expect(
        (await call(a.token, root + '/' + id + '/bookings', 200)).items[0]
          .status,
      ).toBe('expired');
      expect(await inbox('expired')).not.toHaveProperty('phone');
      const next = await call(driver.token, requests, 201, requestBody);
      expect(
        (await call(a.token, root + '/' + id + '/bookings', 200)).items,
      ).toContainEqual(
        expect.objectContaining({ id: winner.id, status: 'expired' }),
      );
      await call(
        a.token,
        root + '/' + id + '/bookings/' + next.id + '/confirm',
        201,
        {},
      );
      expect((await call(driver.token, requests, 200)).items).toContainEqual(
        expect.objectContaining({
          ...exact,
          id: next.id,
          status: 'confirmed',
          demo: true,
        }),
      );
      expect((await call(stranger.token, requests, 200)).items).toEqual([]);
      expect(await inbox('confirmed')).toMatchObject({ phone });
      await call(driver.token, requests + '/' + next.id + '/cancel', 201, {});
      expect(await inbox('cancelled')).not.toHaveProperty('phone');
      expect(
        JSON.stringify((await call(driver.token, requests, 200)).items),
      ).not.toContain(exact.address);
      const last = await call(driver.token, requests, 201, requestBody);
      await call(
        a.token,
        root + '/' + id + '/bookings/' + last.id + '/reject',
        201,
        {},
      );
      expect(await inbox('rejected')).not.toHaveProperty('phone');
      expect(JSON.stringify(await emitted())).not.toContain(phone);
      expect(
        JSON.stringify(
          await sql`select data from audit_log where organization_id=${id}`,
        ),
      ).not.toContain(phone);
      expect(JSON.stringify(await emitted())).not.toContain(exact.address);
      expect(
        await sql`select actor_user_id,data from audit_log where entity_id=${winner.id} and action='booking.expired'`,
      ).toMatchObject([
        {
          actor_user_id: '00000000-0000-0000-0000-000000000000',
          data: { actor: 'system' },
        },
      ]);
      expect(
        await sql`select payload from outbox_events where type='booking.expired' and payload->>'bookingId'=${winner.id}`,
      ).toMatchObject([{ payload: { actor: 'system' } }]);
      await sql`update bookings set created_at='2026-12-01 10:00:00.123456+00' where organization_id=${id}`;
      for (const [token, url] of [
        [driver.token, requests],
        [a.token, root + '/' + id + '/bookings'],
      ] as const) {
        await call(token, url + '?limit=51', 400);
        const first = await call(token, url + '?limit=2', 200);
        const second = await call(
          token,
          url + '?limit=2&before=' + encodeURIComponent(first.nextBefore),
          200,
        );
        expect(second.nextBefore).toBeNull();
        expect([...first.items, ...second.items].map((row) => row.id)).toEqual(
          [winner.id, next.id, last.id].sort().reverse(),
        );
      }
      const trip = await call(driver.token, requests, 201, requestBody);
      const own = requests + '/' + trip.id;
      const owner =
        root + '/' + id + '/bookings/' + trip.id + '/payments/booking';
      const bankQrPath = demo + '/payment-qr';
      const proof = own + '/payments/booking/proof';
      const png = { mime: 'image/png', base64: 'iVBORw0KGgo=' };
      const put = async (
        token: string,
        url: string,
        status: number,
        payload = png,
      ) => {
        const res = await app.inject({
          method: 'PUT',
          url,
          payload,
          headers: {
            authorization: 'Bearer ' + token,
            'idempotency-key': crypto.randomUUID(),
          },
        });
        expect(res.statusCode).toBe(status);
      };
      await call(driver.token, own + '/payment-qr', 409);
      await call(
        a.token,
        root + '/' + id + '/bookings/' + trip.id + '/confirm',
        201,
        {},
      );
      expect(
        (await call(driver.token, own + '/payment-qr', 409)).error.code,
      ).toBe('payment_qr_missing');
      await put(a.token, bankQrPath, 400, { ...png, base64: 'AAAA' });
      await put(a.token, bankQrPath, 413, {
        ...png,
        base64: Buffer.alloc(1048577).toString('base64'),
      });
      await put(a.token, bankQrPath, 201);
      expect(await call(a.token, bankQrPath, 200)).toMatchObject(png);
      expect(await call(driver.token, own + '/payment-qr', 200)).toMatchObject({
        ...png,
        demo: true,
      });
      for (const suffix of ['', '/payment-qr'])
        await call(stranger.token, own + suffix, 404);
      for (const suffix of ['/check-in', '/check-out'])
        await call(stranger.token, own + suffix, 404, {});
      await put(stranger.token, proof, 404);
      const point = { lat: exact.lat, lng: exact.lng, accuracyM: 5 };
      const denied = async (code: string, position = point) =>
        expect(
          (await call(driver.token, own + '/check-in', 409, position)).error
            .code,
        ).toBe(code);
      await denied('payment_not_accepted');
      await call(a.token, owner + '/accept', 409, {});
      await put(driver.token, proof, 201);
      await put(driver.token, proof, 409);
      await call(member.token, owner + '/accept', 403, {});
      await call(b.token, owner + '/proof', 404);
      await call(b.token, owner.replace(id, other.id) + '/proof', 404);
      expect(await call(a.token, owner + '/proof', 200)).toMatchObject(png);
      await sql.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: stranger.id })},true)`;
        expect(
          await tx`select proof from booking_payments where booking_id=${trip.id}`,
        ).toHaveLength(0);
        expect(
          await tx`select image from payment_qr_codes where organization_id=${id}`,
        ).toHaveLength(0);
        expect(await tx`select * from app.driver_qr(${trip.id})`).toHaveLength(
          0,
        );
      });
      for (const action of ['/accept', '/reject'])
        await call(b.token, owner.replace(id, other.id) + action, 404, {});
      await call(a.token, owner + '/reject', 201, {});
      await put(driver.token, proof, 201);
      await call(a.token, owner + '/accept', 201, {});
      await put(driver.token, proof, 409);
      await denied('too_early');
      await sql`update bookings set period=tstzrange(now()-interval '61 minutes',now()-interval '1 minute') where id=${trip.id}`;
      await denied('too_late');
      await sql`update bookings set period=tstzrange(now()-interval '50 minutes',now()+interval '10 minutes') where id=${trip.id}`;
      await denied('too_far', { ...point, lat: 0 });
      await denied('low_accuracy', { ...point, accuracyM: 101 });
      const tripInfo = await call(driver.token, own, 200);
      expect(
        (
          await call(a.token, demo + '/sessions', 409, {
            ...entry,
            plate: 'RES123',
            spaceId: tripInfo.spaceId,
          })
        ).error.code,
      ).toBe('space_reserved');
      await call(a.token, demo + '/simulation/step', 409, { action: 'enter' });
      await call(driver.token, own + '/check-in', 201, point);
      await call(driver.token, own + '/check-in', 409, point);
      await sql`update bookings set period=tstzrange(now()-interval '61 minutes',now()-interval '1 minute') where id=${trip.id}`;
      expect(
        await call(driver.token, own + '/check-out', 201, {}),
      ).toMatchObject({ finalCents: '575', overtimeCents: '125' });
      expect((await call(driver.token, own, 200)).overtime).toMatchObject({
        status: 'pending',
        amountCents: '125',
      });
      await call(driver.token, own + '/check-out', 409, {});
      const visitEvents = await emitted();
      for (const event of [
        'payment_submitted',
        'payment_rejected',
        'payment_accepted',
        'checked_in',
        'checked_out',
      ]) {
        expect(visitEvents).toContainEqual({
          type: 'booking.' + event,
          payload: { bookingId: trip.id, demo: true },
        });
      }
      expect(JSON.stringify(visitEvents)).not.toContain(png.base64);
      expect(
        await sql`select check_in_distance_m from bookings where id=${trip.id}`,
      ).toMatchObject([{ check_in_distance_m: 0 }]);
      const income = async () =>
        (
          await call(
            a.token,
            orgPath +
              '/earnings?from=' +
              new Date(Date.now() - 4 * 86400000).toISOString() +
              '&to=' +
              new Date(Date.now() + 86400000).toISOString(),
            200,
          )
        )[0];
      expect((await income()).demo.pending.amountCents).toBe(
        (
          await sql`select sum(amount_cents)::text amount from booking_payments where status='pending' and organization_id=${id} and is_demo`
        )[0]!.amount,
      );
      await put(driver.token, own + '/payments/overtime/proof', 201);
      expect((await income()).demo.submitted.amountCents).toBe('125');
      await call(
        a.token,
        owner.replace('/payments/booking', '/payments/overtime') + '/accept',
        201,
        {},
      );

      const realSite =
        path +
        '/' +
        (
          await call(a.token, path, 201, {
            ...body,
            name: 'Prueba de ingresos',
          })
        ).id;
      await call(a.token, realSite + '/spaces', 201, batch);
      await call(a.token, realSite + '/tariffs', 201, rate);
      const real = await call(a.token, realSite + '/listings', 201, {
        ...exact,
        title: 'Prueba real',
        vehicleType: 'car',
      });
      expect(real.demo).toBe(false);
      const realPath = realSite + '/listings/' + real.id;
      await publish('PUT', realPath + '/windows', {
        windows: [
          { weekday: day.getUTCDay(), startsAt: '00:00', endsAt: '24:00' },
        ],
      });
      await publish('PATCH', realPath, { status: 'published' });
      await sql`update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}')||'{"parkos_demo":true}'::jsonb where id=${stranger.id}`;
      for (const u of [driver, stranger]) {
        const isDemo = u.id === stranger.id;
        const paid = await call(u.token, requests, 201, {
          ...interval,
          listingId: real.id,
        });
        expect(paid.demo).toBe(isDemo);
        const target = orgPath + '/bookings/' + paid.id;
        await call(a.token, target + '/confirm', 201, {});
        await put(
          u.token,
          requests + '/' + paid.id + '/payments/booking/proof',
          201,
        );
        await call(a.token, target + '/payments/booking/accept', 201, {});
      }
      // Copia histórica aislada de la prueba para comprobar el agrupamiento por día.
      await sql`insert into booking_payments(organization_id,booking_id,kind,status,amount_cents,currency,is_demo,proof,proof_mime,submitted_at,decided_at,decided_by)
 select organization_id,${next.id},'overtime',status,amount_cents,currency,is_demo,proof,proof_mime,submitted_at-interval '2 days',decided_at-interval '2 days',decided_by from booking_payments where booking_id=${trip.id} and kind='overtime'`;
      const independent =
        await sql`select sum(amount_cents)::text amount from booking_payments where organization_id=${id} and status='accepted' and is_demo`;
      expect(await income()).toMatchObject({
        accepted: { amountCents: '450', count: 1 },
        demo: { accepted: { amountCents: independent[0]!.amount, count: 4 } },
      });
      expect((await income()).demo.byDay).toHaveLength(2);
      expect(
        (await call(a.token, orgPath + '/bookings?status=confirmed', 200))
          .items,
      ).toContainEqual(
        expect.objectContaining({
          id: trip.id,
          driver: expect.objectContaining({ completedVisits: 1 }),
        }),
      );
      const step = async (action: string) =>
        expect(
          await call(a.token, demo + '/simulation/step', 201, { action }),
        ).toMatchObject({ action, simulated: true });
      await step('enter');
      expect(
        (await call(a.token, demo + '/map', 200)).spaces[0].simulated,
      ).toBe(true);
      await sql`update parking_sessions set entered_at=now()-interval '2 minutes' where organization_id=${id} and is_simulated`;
      await step('exit');
      expect(await call(a.token, demo + '/dashboard', 200)).toMatchObject({
        total: '0',
        simulation: { amount: '125' },
      });
      expect(await call(a.token, demo + '/sessions/unpaid', 200)).toEqual([]);
      await step('fault');
      expect((await call(a.token, demo + '/map', 200)).spaces[0].state).toBe(
        'out_of_service',
      );
      await step('repair');
      expect((await call(a.token, demo + '/map', 200)).spaces[0].state).toBe(
        'free',
      );
      for (const role of ['admin', 'operator', 'cashier', 'auditor']) {
        await sql`update memberships set role_id=(select id from roles where organization_id=${id} and key=${role}) where organization_id=${id} and user_id=${member.id}`;
        await call(member.token, site + '/map', 200);
        await call(
          member.token,
          site + '/dashboard',
          ['admin', 'auditor'].includes(role) ? 200 : 403,
        );
        await call(
          member.token,
          demo + '/simulation/step',
          role === 'admin' ? 201 : 403,
          { action: 'fault' },
        );
        await call(member.token, current, role === 'auditor' ? 403 : 200);
        if (role !== 'auditor')
          expect(
            await call(member.token, shifts + '?status=closed', 200),
          ).toHaveLength(role === 'admin' ? 1 : 0);
        await call(member.token, sessions, 200);
        await call(member.token, spaces, role === 'admin' ? 201 : 403, {
          ...batch,
          prefix: role,
        });
        await call(member.token, tariffs, role === 'admin' ? 201 : 403, rate);
        await call(member.token, sessions, role === 'auditor' ? 403 : 201, {
          ...entry,
          plate: role,
        });
      }
      expect(
        (await emitted()).filter((e) => e.type === 'session.closed'),
      ).toHaveLength(2);
      expect(JSON.stringify(await emitted())).not.toContain('AB123');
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
            await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: users[0] })},true)`;
            await tx`delete from listing_photos where organization_id=${id}`;
            await tx`delete from outbox_events where organization_id=${id}`;
            await tx`delete from audit_log where organization_id=${id}`;
            await tx`delete from provider_events where organization_id=${id}`;
            await tx`delete from payments where organization_id=${id}`;
            await tx`delete from cash_shifts where organization_id=${id}`;
            await tx`delete from parking_sessions where organization_id=${id}`;
            await tx`delete from booking_payments where organization_id=${id}`;
            await tx`delete from payment_qr_codes where organization_id=${id}`;
            await tx`delete from bookings where organization_id=${id}`;
            await tx`delete from listing_windows where organization_id=${id}`;
            await tx`delete from listings where organization_id=${id}`;
            await tx`delete from tariff_versions where organization_id=${id}`;
            await tx`delete from spaces where organization_id=${id}`;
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
