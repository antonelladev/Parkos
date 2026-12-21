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
  const kind = id ? null : parse(c.newListing, req.body).kind;
  const [row] = id
    ? await sql`update listings set title=coalesce(${data.title ?? null},title),description=coalesce(${data.description ?? null},description),
 address=coalesce(${data.address ?? null},address),lat=coalesce(${data.lat ?? null},lat),lng=coalesce(${data.lng ?? null},lng),
 vehicle_type=coalesce(${data.vehicleType ?? null},vehicle_type),status=coalesce(${data.status ?? null},status)
 where ${scope} and id=${id} returning *`
    : await sql`insert into listings(organization_id,facility_id,kind,vehicle_type,title,description,address,lat,lng,status,is_demo)
 values(${org},${f},${kind},${data.vehicleType!},${data.title!},${data.description!},${data.address!},${data.lat!},${data.lng!},${data.status!},${site.is_demo}) returning *`;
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
    await sql`select m.*,v.kind,v.free,v.total,array(select position from app.public_photos(m.id,null) order by position) photos from app.market_options(${listingId ?? null},${q.from},${q.to},${q.lat},${q.lng},${q.radiusKm},${q.vehicleType}) m cross join lateral app.market_live(m.id) v order by m.distance,m.id`;
  const results = rows.map((r) =>
    c.marketListing.parse({
      id: r.id,
      photos: r.photos,
      title: r.title,
      vehicleType: r.vehicle_type,
      kind: r.kind,
      live: r.free === null ? null : { free: r.free, total: r.total },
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
  if (
    !(await sql`select 1 from driver_profiles where user_id=auth.uid()`).length
  )
    throw new Conflict('profile_required');
  const [r] =
    await sql`select * from app.market_options(${q.listingId},${q.from},${q.to},null,null,null,null)`;
  if (!r) throw new Conflict('booking_unavailable');
  const quote = price(r, q);
  const [booking] =
    await sql`insert into bookings(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo)
 values(${r.organization_id},${r.facility_id},${r.id},${r.space_id},${r.vehicle_type},tstzrange(${q.from},${q.to}),${quote.amountCents},${quote.currency},${r.tariff_id},${r.is_demo} or app.demo_driver())
 returning id,status,is_demo as demo,expires_at as "expiresAt"`;
  return { ...booking, quote };
}
function bookingState(sql: Transaction) {
  return sql`app.booking_title(id) title,case when status='requested' and expires_at<=clock_timestamp() then 'expired' else status end as status`;
}
async function bookings(
  sql: Transaction,
  req: FastifyRequest,
  org?: string,
  decision?: 'confirmed' | 'rejected' | 'cancelled',
) {
  const scope = org ? sql`organization_id=${org}` : sql`driver_id=auth.uid()`;
  if (!decision) {
    const { limit, before, status } = org
      ? parse(c.ownerQuery, req.query)
      : { ...parse(c.bookingQuery, req.query), status: undefined };
    const filter = status
      ? sql`and (case when status='requested' and expires_at<=clock_timestamp() then 'expired' else status end)=${status}`
      : sql``;
    const details = org
      ? sql`vehicle_type "vehicleType",app.owner_driver(${org},id) driver,coalesce((select json_agg(json_build_object('kind',kind,'status',status,'amountCents',amount_cents::text,'submittedAt',submitted_at) order by kind) from booking_payments where organization_id=${org} and booking_id=bookings.id),'[]') payments,`
      : sql``;
    const [time, key] = before?.split('|') ?? [];
    const older = before
      ? sql`and (created_at,id)<(${time!}::text::timestamptz,${key!}::uuid)`
      : sql``;

    const rows =
      await sql`select id,${details}to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')||'|'||id::text as cursor,
 final_cents::text "finalCents",(select p.status from booking_payments p where p.organization_id=bookings.organization_id and p.booking_id=bookings.id order by p.kind desc limit 1) "paymentStatus",
 (select p.kind from booking_payments p where p.organization_id=bookings.organization_id and p.booking_id=bookings.id order by p.kind desc limit 1) "paymentKind",
 checked_in_at "checkedInAt",checked_out_at "checkedOutAt",listing_id as "listingId",space_id as "spaceId",${bookingState(sql)},lower(period) as "from",upper(period) as "to",expires_at as "expiresAt",
 jsonb_build_object('amountCents',quoted_cents::text,'currency',currency) quote,is_demo demo,
 ${org ? sql`null` : sql`app.booking_location(id)`} as location from bookings where ${scope} ${filter} ${older} order by created_at desc,id desc limit ${limit + 1}`;
    return (org ? c.ownerPage : c.bookingPage).parse({
      items: rows.slice(0, limit).map((r) => ({ ...r, ...r.location })),
      nextBefore: rows.length > limit ? rows[limit - 1]!.cursor : null,
    });
  }
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const [target] =
    await sql`select facility_id from bookings where ${scope} and id=${id}`;
  if (!target) throw new Failure(404);
  await sql`select pg_advisory_xact_lock(hashtextextended(${target.facility_id}::uuid::text,0))`;
  const [row] =
    await sql`update bookings set status=${decision} where ${scope} and id=${id}
 and ((status='requested' and expires_at>clock_timestamp()) or (status='confirmed' and ${decision}::text='cancelled'))
 and checked_in_at is null and (${decision}::text<>'cancelled' or lower(period)>clock_timestamp()) returning id,status,is_demo demo`;
  if (!row) throw new Conflict('booking_state');
  return row;
}
export function decodeImage(body: unknown, qr = false) {
  const { mime, base64 } = parse(c.paymentImage, body);
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > (qr ? 1048576 : 1572864)) throw new Failure(413);
  const magic = Buffer.from(
    mime === 'image/png' ? '89504e470d0a1a0a' : 'ffd8ff',
    'hex',
  );
  if (!bytes.subarray(0, magic.length).equals(magic)) throw new Failure(400);
  return { bytes, mime };
}
function image(row?: Record<string, unknown>) {
  if (!row?.image) throw new Failure(404);
  return c.imageResponse.parse({
    base64: Buffer.from(row.image as Uint8Array).toString('base64'),
    mime: row.mime,
    demo: row.demo,
  });
}
async function ownerPayment(
  sql: Transaction,
  org: string,
  req: FastifyRequest,
) {
  const { facilityId, id, kind } = parse(
    z.object({
      facilityId: z.uuid().optional(),
      id: z.uuid().optional(),
      kind: c.paymentKind.optional(),
    }),
    req.params,
  );
  if (facilityId) {
    if (req.method === 'GET' || req.method === 'HEAD')
      return image(
        (
          await sql`select image,mime,is_demo demo from payment_qr_codes where organization_id=${org} and facility_id=${facilityId}`
        )[0],
      );
    const { bytes, mime } = decodeImage(req.body, true);
    const [row] =
      await sql`insert into payment_qr_codes(organization_id,facility_id,image,mime,is_demo)
 select organization_id,id,${bytes},${mime},is_demo from facilities where organization_id=${org} and id=${facilityId}
 on conflict(organization_id,facility_id) do update set image=excluded.image,mime=excluded.mime,updated_at=now() returning facility_id id,is_demo demo`;
    if (!row) throw new Failure(404);
    return row;
  }
  if (!id || !kind) throw new Failure(400);
  const scope = sql`organization_id=${org} and booking_id=${id} and kind=${kind}`;
  if (req.method === 'GET' || req.method === 'HEAD')
    return image(
      (
        await sql`select proof image,proof_mime mime,is_demo demo from booking_payments where ${scope}`
      )[0],
    );
  const [b] =
    await sql`select status from bookings where organization_id=${org} and id=${id} for update`;
  if (!b) throw new Failure(404);
  if (b.status !== 'confirmed') throw new Conflict('booking_state');
  const status = req.routeOptions.url?.endsWith('/accept')
    ? 'accepted'
    : 'rejected';
  const [row] =
    await sql`update booking_payments set status=${status} where ${scope} and status='submitted' returning id,status,is_demo demo`;
  if (!row) throw new Conflict('payment_state');
  return row;
}
export function settlement(
  rate: Record<string, unknown>,
  from: Date,
  to: Date,
  now: Date,
  quoted: string,
) {
  const finalCents = price(rate, {
    from: from.toISOString(),
    to: (now > to ? now : to).toISOString(),
  }).amountCents;
  return { finalCents, excess: String(BigInt(finalCents) - BigInt(quoted)) };
}
async function driver(sql: Transaction, req: FastifyRequest) {
  const { id, kind } = parse(
    z.object({ id: z.uuid(), kind: c.paymentKind.optional() }),
    req.params,
  );
  const own = sql`id=${id} and driver_id=auth.uid()`;
  const [b] =
    await sql`select id,listing_id "listingId",space_id "spaceId",organization_id,${bookingState(sql)},lower(period) "from",upper(period) "to",expires_at "expiresAt",
 jsonb_build_object('amountCents',quoted_cents::text,'currency',currency) quote,is_demo demo,app.booking_location(id) location,
 checked_in_at "checkedInAt",checked_out_at "checkedOutAt",final_cents::text "finalCents" from bookings where ${own} ${req.method === 'GET' || req.method === 'HEAD' ? sql`` : sql`for update`}`;
  if (!b) throw new Failure(404);
  const scope = sql`organization_id=${b.organization_id} and booking_id=${id}`;
  const path = req.routeOptions.url!;
  if (path.endsWith('/:id')) {
    const payments =
      await sql`select kind,status,amount_cents::text "amountCents",currency,is_demo demo from booking_payments where ${scope} order by kind`;
    return c.bookingDetail.parse({
      ...b,
      ...b.location,
      payments,
      overtime: payments.find((p) => p.kind === 'overtime'),
    });
  }
  if (b.status !== 'confirmed') throw new Conflict('booking_state');
  if (path.endsWith('/payment-qr')) {
    const [qr] = await sql`select * from app.driver_qr(${id})`;
    if (!qr) throw new Conflict('payment_qr_missing');
    return image(qr);
  }
  if (kind) {
    const { bytes, mime } = decodeImage(req.body);
    const [row] =
      await sql`update booking_payments set proof=${bytes},proof_mime=${mime},status='submitted' where ${scope} and kind=${kind} and status in ('pending','rejected') returning id,status,is_demo demo`;
    if (!row) throw new Conflict('payment_state');
    return row;
  }
  const now: Date = (await sql`select clock_timestamp() observed`)[0]!.observed;
  if (path.endsWith('/check-in')) {
    const q = parse(c.arrival, req.body);
    if (b.checkedInAt) throw new Conflict('booking_state');
    if (
      !(
        await sql`select id from booking_payments where ${scope} and kind='booking' and status='accepted'`
      ).length
    )
      throw new Conflict('payment_not_accepted');
    if (+now < +b.from - 900000) throw new Conflict('too_early');
    if (now >= b.to) throw new Conflict('too_late');
    if (q.accuracyM > 100) throw new Conflict('low_accuracy');
    const rad = Math.PI / 180;
    const distance =
      12742000 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((q.lat - b.location.lat) * rad) / 2) ** 2 +
              Math.cos(q.lat * rad) *
                Math.cos(b.location.lat * rad) *
                Math.sin(((q.lng - b.location.lng) * rad) / 2) ** 2,
          ),
        ),
      );
    if (distance > 200) throw new Conflict('too_far');
    await sql`update bookings set checked_in_at=${now},check_in_distance_m=${Math.round(distance)} where ${own}`;
    return { id, demo: b.demo, checkedInAt: now };
  }
  if (!b.checkedInAt || b.checkedOutAt) throw new Conflict('booking_state');
  const rate = (await sql`select app.driver_rate(${id}) rate`)[0]!.rate;
  const { finalCents, excess } = settlement(
    rate,
    b.from,
    b.to,
    now,
    b.quote.amountCents,
  );
  await sql`update bookings set checked_out_at=${now},final_cents=${finalCents} where ${own}`;
  return {
    id,
    demo: b.demo,
    checkedOutAt: now,
    finalCents,
    overtimeCents: excess,
  };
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
  const photos = base + '/:listingId/photos/:position';
  for (const [method, url] of [
    ['GET', tenant + '/listings'],
    ['GET', tenant + '/earnings'],
    ['GET', photos],
    ['PUT', photos],
    ['DELETE', photos],
  ] as const) {
    const income = url.endsWith('/earnings');
    app.route({
      method,
      url,
      bodyLimit: 2621440,
      preHandler: permit(
        income ? 'bookings.manage' : 'listings.manage',
        (req) => (sql, org) =>
          income
            ? earnings(sql, org, req)
            : url === photos
              ? photo(sql, req, org)
              : inventory(sql, org),
      ),
      handler: async (req, reply) =>
        reply.code(req.savedStatus ?? 200).send(req.result),
    });
  }
  const qr = tenant + '/facilities/:facilityId/payment-qr',
    payment = managed + '/:id/payments/:kind';
  for (const [method, url] of [
    ['GET', qr],
    ['PUT', qr],
    ['GET', payment + '/proof'],
    ['POST', payment + '/accept'],
    ['POST', payment + '/reject'],
  ] as const) {
    app.route({
      method,
      url,
      ...(method === 'PUT' ? { bodyLimit: 2621440 } : {}),
      preHandler: permit(
        url === qr ? 'listings.manage' : 'bookings.manage',
        (req) => (sql, org) => ownerPayment(sql, org, req),
      ),
      handler: async (req, reply) =>
        reply.code(req.savedStatus ?? 200).send(req.result),
    });
  }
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
    ['GET', '/profile', profile],
    ['PUT', '/profile', profile],
    ['GET', '/listings/:listingId/photos/:position', photo],
    ['GET', '/bookings/:id', driver],
    ['GET', '/bookings/:id/payment-qr', driver],
    ['PUT', '/bookings/:id/payments/:kind/proof', driver],
    ['POST', '/bookings/:id/check-in', driver],
    ['POST', '/bookings/:id/check-out', driver],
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
      ...(method === 'PUT' ? { bodyLimit: 2621440 } : {}),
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

async function profile(sql: Transaction, req: FastifyRequest) {
  const fields = sql`display_name "displayName",vehicle_plate "vehiclePlate",phone`;
  if (req.method === 'GET' || req.method === 'HEAD')
    return (
      (
        await sql`select ${fields} from driver_profiles where user_id=auth.uid()`
      )[0] ?? null
    );
  const p = parse(c.profile, req.body);
  return (
    await sql`insert into driver_profiles(display_name,vehicle_plate,phone) values(${p.displayName},${p.vehiclePlate},${p.phone})
 on conflict(user_id) do update set display_name=excluded.display_name,vehicle_plate=excluded.vehicle_plate,phone=excluded.phone,updated_at=now() returning ${fields}`
  )[0];
}
async function photo(sql: Transaction, req: FastifyRequest, org?: string) {
  const {
    listingId: id,
    facilityId,
    position,
  } = parse(
    z.object({
      listingId: z.uuid(),
      facilityId: z.uuid().optional(),
      position: c.photoPosition,
    }),
    req.params,
  );
  if (!org)
    return image(
      (await sql`select * from app.public_photos(${id},${position})`)[0],
    );
  const [listing] =
    await sql`select is_demo from listings where organization_id=${org} and facility_id=${facilityId!} and id=${id}`;
  if (!listing) throw new Failure(404);
  const scope = sql`organization_id=${org} and listing_id=${id} and position=${position}`;
  if (req.method === 'GET' || req.method === 'HEAD')
    return image(
      (
        await sql`select image,mime,is_demo demo from listing_photos where ${scope}`
      )[0],
    );
  if (req.method === 'DELETE') {
    if (
      !(await sql`delete from listing_photos where ${scope} returning id`)
        .length
    )
      throw new Failure(404);
  } else {
    const { bytes, mime } = decodeImage(req.body, true);
    await sql`insert into listing_photos(organization_id,listing_id,position,image,mime,is_demo)
 values(${org},${id},${position},${bytes},${mime},${listing.is_demo})
 on conflict(listing_id,position) do update set image=excluded.image,mime=excluded.mime where listing_photos.organization_id=${org}`;
  }
  return { position, demo: listing.is_demo };
}
async function inventory(sql: Transaction, org: string) {
  return c.ownerListings.parse(
    await sql`select l.id,l.facility_id "facilityId",title,description,address,lat::float8 lat,lng::float8 lng,l.kind,l.vehicle_type "vehicleType",l.status,l.is_demo demo,
 array(select position from listing_photos where organization_id=${org} and listing_id=l.id order by position) photos,
 coalesce((select json_agg(json_build_object('weekday',weekday,'startsAt',left(starts_at::text,5),'endsAt',left(ends_at::text,5)) order by weekday,starts_at) from listing_windows where organization_id=${org} and listing_id=l.id),'[]') windows,
 (select count(*)::int from spaces where organization_id=${org} and facility_id=l.facility_id and vehicle_type=l.vehicle_type and status='active') spaces,
 exists(select from payment_qr_codes where organization_id=${org} and facility_id=l.facility_id) "hasPaymentQr",
 (select json_build_object('id',id,'currency',currency,'version',version,'vehicleType',vehicle_type,'freeMinutes',free_minutes,'fractionMinutes',fraction_minutes,'fractionCents',fraction_cents::text,'hourCents',hour_cents::text,'dayCents',day_cents::text) from tariff_versions where organization_id=${org} and facility_id=l.facility_id and vehicle_type=l.vehicle_type order by version desc limit 1) tariff
 from listings l where l.organization_id=${org} order by created_at desc,id limit 50`,
  );
}
async function earnings(sql: Transaction, org: string, req: FastifyRequest) {
  const { from, to } = parse(c.earningsQuery, req.query);
  const rows = await sql`select p.currency,p.is_demo demo,p.status,l.id,l.title,
 (p.decided_at at time zone f.timezone)::date::text as "day",sum(p.amount_cents)::text amount,count(*)::int n
 from booking_payments p join bookings b on b.organization_id=p.organization_id and b.id=p.booking_id
 join listings l on l.organization_id=b.organization_id and l.id=b.listing_id
 join facilities f on f.organization_id=b.organization_id and f.id=b.facility_id
 where p.organization_id=${org} and (p.status in ('submitted','pending') or (p.status='accepted' and p.decided_at>=${from} and p.decided_at<${to}))
 group by p.currency,p.is_demo,p.status,l.id,l.title,"day" order by "day",l.id`;
  function group(currency: string, demo: boolean) {
    const selected = rows.filter(
      (r) => r.currency === currency && r.demo === demo,
    );
    function total(status: string) {
      const items = selected.filter((r) => r.status === status);
      return {
        count: items.reduce((n, r) => n + r.n, 0),
        amountCents: String(items.reduce((n, r) => n + BigInt(r.amount), 0n)),
      };
    }
    const days = new Map<string, bigint>(),
      listings = new Map<
        string,
        { title: string; count: number; acceptedCents: string }
      >();
    for (const r of selected)
      if (r.status === 'accepted') {
        days.set(r.day, (days.get(r.day) ?? 0n) + BigInt(r.amount));
        const prev = listings.get(r.id);
        listings.set(r.id, {
          title: r.title,
          count: (prev?.count ?? 0) + r.n,
          acceptedCents: String(
            BigInt(prev?.acceptedCents ?? 0) + BigInt(r.amount),
          ),
        });
      }
    return {
      accepted: total('accepted'),
      submitted: total('submitted'),
      pending: total('pending'),
      byDay: [...days].map(([date, n]) => ({ date, acceptedCents: String(n) })),
      byListing: [...listings].map(([listingId, v]) => ({ listingId, ...v })),
    };
  }
  return c.earnings.parse(
    [...new Set(rows.map((r) => r.currency))].map((currency) => ({
      currency,
      ...group(currency, false),
      demo: group(currency, true),
    })),
  );
}
