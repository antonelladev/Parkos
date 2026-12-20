import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Transaction } from '@parkos/db';
import * as c from '@parkos/contracts';
import { calculateFee } from '@parkos/domain';
import { z } from 'zod';
import { Failure } from './auth.js';
import { Conflict, parse, type Permission } from './parking.js';
import { createOnce } from './hardening.js';

type Period = { from: string; to: string };
export function price(row: Record<string, unknown>, period: Period) {
  const amount = calculateFee(
    {
      freeMinutes: Number(row.free_minutes),
      fractionMinutes: Number(row.fraction_minutes),
      fractionCents: BigInt(String(row.fraction_cents)),
      hourCents: BigInt(String(row.hour_cents)),
      dayCents: BigInt(String(row.day_cents)),
    },
    new Date(period.from),
    new Date(period.to),
  );
  return parse(c.quote, {
    amountCents: String(amount),
    currency: row.currency,
  });
}
async function listing(sql: Transaction, org: string, req: FastifyRequest) {
  const { facilityId: f, listingId: id } = parse(
    z.object({ facilityId: z.uuid(), listingId: z.uuid().optional() }),
    req.params,
  );
  await sql`select pg_advisory_xact_lock(hashtextextended(${f}::uuid::text,0))`;
  const [site] =
    await sql`select is_demo from facilities where organization_id=${org} and id=${f}`;
  if (!site) throw new Failure(404);
  const scope = sql`organization_id=${org} and facility_id=${f}`;
  const [previous] = id
    ? await sql`select * from listings where ${scope} and id=${id}`
    : [];
  if (id && !previous) throw new Failure(404);
  if (req.method === 'PUT' && id) {
    const { windows } = parse(c.listingWindows, req.body);
    await sql`delete from listing_windows where organization_id=${org} and listing_id=${id}`;
    await sql`insert into listing_windows(organization_id,listing_id,weekday,starts_at,ends_at)
 select ${org},${id},weekday,"startsAt","endsAt" from jsonb_to_recordset(${JSON.stringify(windows)}::text::jsonb) as w(weekday smallint,"startsAt" time,"endsAt" time)`;
  }
  const data = id
    ? req.method === 'PUT'
      ? {}
      : parse(c.editListing, req.body)
    : parse(c.newListing, req.body);
  const [row] = id
    ? await sql`update listings set title=coalesce(${data.title ?? null},title),description=coalesce(${data.description ?? null},description),
 address=coalesce(${data.address ?? null},address),lat=coalesce(${data.lat ?? null},lat),lng=coalesce(${data.lng ?? null},lng),
 vehicle_type=coalesce(${data.vehicleType ?? null},vehicle_type),status=coalesce(${data.status ?? null},status)
 where ${scope} and id=${id} returning *`
    : await sql`insert into listings(organization_id,facility_id,vehicle_type,title,description,address,lat,lng,status,is_demo)
 values(${org},${f},${data.vehicleType!},${data.title!},${data.description!},${data.address!},${data.lat!},${data.lng!},${data.status!},${site.is_demo}) returning *`;
  if (!row) throw new Failure(404);
  if (row.status === 'published') {
    const [ok] =
      await sql`select 1 where exists(select from listing_windows where organization_id=${org} and listing_id=${row.id})
 and exists(select from spaces where ${scope} and status='active' and vehicle_type=${row.vehicle_type})
 and exists(select from tariff_versions where ${scope} and vehicle_type=${row.vehicle_type})`;
    if (!ok) throw new Conflict('listing_incomplete');
  }
  return { id: row.id, status: row.status, demo: row.is_demo };
}
async function search(sql: Transaction, req: FastifyRequest) {
  const { listingId } = parse(
    z.object({ listingId: z.uuid().optional() }),
    req.params,
  );
  const q = parse(c.marketSearch, req.query);
  const rows =
    await sql`select * from app.market_options(${listingId ?? null},${q.from},${q.to},${q.lat},${q.lng},${q.radiusKm},${q.vehicleType})`;
  const results = rows.map((r) =>
    c.marketListing.parse({
      id: r.id,
      title: r.title,
      vehicleType: r.vehicle_type,
      distanceKm: r.distance,
      approximateLocation: { lat: r.approx_lat, lng: r.approx_lng },
      quote: price(r, q),
      demo: r.is_demo,
    }),
  );
  if (listingId && !results.length) throw new Failure(404);
  return listingId ? results[0] : results;
}
async function reserve(sql: Transaction, req: FastifyRequest) {
  const q = parse(c.requestBooking, req.body);
  const [lock] = await sql`select app.lock_listing(${q.listingId}) as own`;
  if (lock?.own == null) throw new Failure(404);
  if (lock.own) throw new Conflict('own_listing');
  const [r] =
    await sql`select * from app.market_options(${q.listingId},${q.from},${q.to},null,null,null,null)`;
  if (!r) throw new Conflict('booking_unavailable');
  const quote = price(r, q);
  const [booking] =
    await sql`insert into bookings(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo)
 values(${r.organization_id},${r.facility_id},${r.id},${r.space_id},${r.vehicle_type},tstzrange(${q.from},${q.to}),${quote.amountCents},${quote.currency},${r.tariff_id},${r.is_demo})
 returning id,status,is_demo as demo,expires_at as "expiresAt"`;
  return { ...booking, quote };
}
async function bookings(
  sql: Transaction,
  req: FastifyRequest,
  org?: string,
  decision?: 'confirmed' | 'rejected' | 'cancelled',
) {
  const scope = org ? sql`organization_id=${org}` : sql`driver_id=auth.uid()`;
  if (!decision) {
    const rows =
      await sql`select id,listing_id as "listingId",space_id as "spaceId",status,lower(period) as "from",upper(period) as "to",expires_at as "expiresAt",
 jsonb_build_object('amountCents',quoted_cents::text,'currency',currency) quote,is_demo demo,
 ${org ? sql`null` : sql`app.booking_location(id)`} as location from bookings where ${scope} order by created_at desc`;
    return rows.map((r) => c.booking.parse({ ...r, ...r.location }));
  }
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const [target] =
    await sql`select facility_id from bookings where ${scope} and id=${id}`;
  if (!target) throw new Failure(404);
  await sql`select pg_advisory_xact_lock(hashtextextended(${target.facility_id}::uuid::text,0))`;
  const [row] =
    await sql`update bookings set status=${decision} where ${scope} and id=${id}
 and ((status='requested' and expires_at>clock_timestamp()) or (status='confirmed' and ${decision}::text='cancelled'))
 and (${decision}::text<>'cancelled' or lower(period)>clock_timestamp()) returning id,status,is_demo demo`;
  if (!row) throw new Conflict('booking_state');
  return row;
}
export function marketplaceRoutes(
  app: FastifyInstance,
  permit: Permission,
  run: (
    req: FastifyRequest,
    fn: (sql: Transaction) => Promise<unknown>,
  ) => Promise<unknown>,
) {
  const tenant = '/v1/organizations/:orgId',
    base = tenant + '/facilities/:facilityId/listings',
    managed = tenant + '/bookings',
    market = '/v1/marketplace';
  for (const [method, url, decision] of [
    ['POST', base],
    ['PATCH', base + '/:listingId'],
    ['PUT', base + '/:listingId/windows'],
    ['GET', managed],
    ['POST', managed + '/:id/confirm', 'confirmed'],
    ['POST', managed + '/:id/reject', 'rejected'],
  ] as const) {
    const owner = url.startsWith(base);
    app.route({
      method,
      url,
      preHandler: permit(
        owner ? 'listings.manage' : 'bookings.manage',
        (req) => (sql, org) =>
          owner ? listing(sql, org, req) : bookings(sql, req, org, decision),
      ),
      handler: async (req, reply) =>
        reply.code(req.savedStatus ?? 200).send(req.result),
    });
  }
  for (const [method, url, effect] of [
    ['GET', '/listings', search],
    ['GET', '/listings/:listingId', search],
    ['POST', '/bookings', reserve],
    ['GET', '/bookings', bookings],
    [
      'POST',
      '/bookings/:id/cancel',
      (sql: Transaction, req: FastifyRequest) =>
        bookings(sql, req, undefined, 'cancelled'),
    ],
  ] as const) {
    app.route({
      method,
      url: market + url,
      handler: async (req, reply) => {
        if (method === 'GET') return run(req, (sql) => effect(sql, req));
        const result = await run(req, async (sql) => {
          const saved = await createOnce(req, sql, () => effect(sql, req));
          req.savedStatus = saved.status;
          return saved.body;
        });
        return reply.code(req.savedStatus ?? 201).send(result);
      },
    });
  }
}
