import { z } from 'zod';
const name = z.string().trim().min(1);
export const orgParams = z.object({ orgId: z.uuid() });
export const newOrganization = z.strictObject({
  name,
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
export const createdOrganization = z.object({ id: z.uuid() });
export const me = z.object({
  userId: z.uuid(),
  organizations: z.array(
    z.object({
      name: z.string(),
      slug: z.string(),
      id: z.uuid(),
      role: z.string(),
    }),
  ),
});
export const newFacility = z.strictObject({
  isDemo: z.boolean().default(false),
  name,
  timezone: z.string().refine((zone) => {
    if (!/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export const facility = z.object({
  isDemo: z.boolean(),
  name: z.string(),
  timezone: z.string(),
  currency: z.string(),
  id: z.uuid(),
  organizationId: z.uuid(),
});
export const facilities = z.array(facility);
export const apiError = z.object({
  error: z.object({
    code: z.enum([
      'unauthorized',
      'forbidden',
      'not_found',
      'validation_failed',
      'conflict',
      'demo_required',
      'no_candidate',
      'cell_taken',
      'space_history',
      'grid_full',
      'plate_inside',
      'space_occupied',
      'space_unavailable',
      'missing_tariff',
      'profile_required',
      'listing_incomplete',
      'booking_unavailable',
      'own_listing',
      'booking_state',
      'payment_qr_missing',
      'payment_state',
      'too_early',
      'too_late',
      'too_far',
      'payment_not_accepted',
      'low_accuracy',
      'space_reserved',
      'already_closed',
      'shift_open',
      'shift_required',
      'pending_qr',
      'payment_conflict',
      'request_in_progress',
      'idempotency_mismatch',
      'internal_error',
      'unavailable',
    ]),
    message: z.string(),
  }),
});

export const vehicleType = z.enum(['car', 'motorcycle', 'truck']);
const status = z.enum(['active', 'out_of_service']);
export const newSpaces = z.strictObject({
  vehicleType,
  zone: name.default('General'),
  prefix: z.string().trim().max(60),
  from: z.int().min(0).max(2147483400),
  count: z.int().min(1).max(200),
});
export const spaceUpdate = z.strictObject({ status });
export const space = z.object({
  id: z.uuid(),
  label: name,
  zone: name,
  vehicleType,
  status,
  occupied: z.boolean(),
});
const cents = z
  .string()
  .regex(/^(0|[1-9]\d{0,18})$/)
  .refine((s) => s.length < 19 || s <= '9223372036854775807');
const prices = {
  vehicleType,
  freeMinutes: z.int().min(0).max(2147483647),
  fractionMinutes: z
    .int()
    .positive()
    .refine((n) => 60 % n === 0),
  fractionCents: cents,
  hourCents: cents,
  dayCents: cents,
};
export const newTariff = z
  .strictObject(prices)
  .refine(
    (t) =>
      BigInt(t.fractionCents) <= BigInt(t.hourCents) &&
      BigInt(t.hourCents) <= BigInt(t.dayCents),
    { when: (ctx) => z.object(prices).safeParse(ctx.value).success },
  );
export const tariff = z.object({
  ...prices,
  id: z.uuid(),
  currency: z.string(),
  version: z.int(),
});
const normalized = z
  .string()
  .regex(/^[A-Za-z0-9 -]*$/)
  .transform((s) => s.replace(/[ -]/g, '').toUpperCase());
export const entry = z.strictObject({
  plate: normalized.pipe(z.string().min(3).max(10)),
  vehicleType,
  spaceId: z.uuid().optional(),
});
const sessionStatus = z.enum(['open', 'closed']);
export const search = z.strictObject({
  status: sessionStatus.default('open'),
  plate: normalized.pipe(z.string().max(10)).default(''),
});
export const parkingSession = z.object({
  simulated: z.boolean(),
  id: z.uuid(),
  plate: name,
  vehicleType,
  spaceId: z.uuid().nullable(),
  tariffVersionId: z.uuid(),
  enteredAt: z.iso.datetime(),
  exitedAt: z.iso.datetime().nullable(),
  status: sessionStatus,
  amountCents: z.string().regex(/^\d+$/),
  currency: z.string(),
});
export const openShift = z.strictObject({ openingFloat: cents });
export const closeShift = z.strictObject({
  counted: cents,
  note: z.string().max(500).optional(),
});
export const collect = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal('cash'), received: cents }),
  z.strictObject({ method: z.literal('qr_simulated') }),
]);
export const providerEvent = z.strictObject({
  eventId: z.string().min(1).max(128),
  reference: z.string().min(1).max(128),
  status: z.literal('succeeded'),
});
export const payment = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  method: z.enum(['cash', 'qr_simulated']),
  status: z.enum(['pending', 'succeeded', 'cancelled']),
  amount: cents,
  received: cents.nullable(),
  change: cents.nullable(),
  reference: z.string().nullable(),
  qrPayload: z.string().optional(),
  simulated: z.boolean(),
  canSimulate: z.boolean(),
});
export const currentShift = z.object({
  id: z.uuid(),
  cashCount: z.int(),
  qrCount: z.int(),
  pending: payment.array(),
});
export const closure = z.object({
  id: z.uuid(),
  cashierId: z.uuid(),
  mine: z.boolean(),
  closedAt: z.iso.datetime(),
  expected: cents,
  counted: cents,
  difference: z.string().regex(/^-?\d+$/),
  currency: z.string(),
});
export const unpaid = z.object({
  id: z.uuid(),
  plate: z.string(),
  amount: z.string().regex(/^\d+$/),
  pending: z.boolean(),
});

const axis = z.int().min(0).max(59);
export const layout = z.strictObject({
  x: axis,
  y: axis,
  rotation: z.literal([0, 90, 180, 270]),
});
export const step = z.strictObject({
  action: z.enum(['enter', 'exit', 'fault', 'repair']),
});
export const simulation = step.extend({
  simulated: z.literal(true),
  spaceId: z.uuid(),
});
export const liveMap = z.object({
  isDemo: z.boolean(),
  generatedAt: z.iso.datetime(),
  spaces: z.array(
    space
      .pick({ id: true, label: true, zone: true, vehicleType: true })
      .extend(layout.shape)
      .extend({
        state: z.enum(['free', 'occupied', 'out_of_service']),
        since: z.iso.datetime().optional(),
        simulated: z.boolean().optional(),
      }),
  ),
});
const sum = z.string().regex(/^\d+$/);
export const dashboard = z.object({
  currency: z.string(),
  active: z.int(),
  occupied: z.int(),
  percent: z.int().nullable(),
  unassigned: z.int(),
  cash: sum,
  qr: sum,
  total: sum,
  simulation: z.object({
    simulated: z.literal(true),
    amount: sum,
    open: z.int(),
  }),
  open: z.int(),
  oldest: z.iso.datetime().nullable(),
  incidents: z.array(
    z.object({
      kind: z.enum(['space', 'session', 'shift', 'qr']),
      id: z.uuid(),
      label: z.string().optional(),
      simulated: z.boolean(),
    }),
  ),
});

const listingFields = {
  vehicleType,
  title: z.string().trim().min(3).max(80),
  description: z.string().max(1000),
  address: z.string().trim().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  status: z.enum(['draft', 'published', 'paused']),
};
export const listingKind = z.enum(['private', 'commercial']);
export const newListing = z.strictObject({
  ...listingFields,
  kind: listingKind.default('private'),
  description: listingFields.description.default(''),
  status: listingFields.status.default('draft'),
});
export const editListing = z
  .strictObject(listingFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0);
const clock = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
export const listingWindows = z.strictObject({
  windows: z
    .array(
      z
        .strictObject({
          weekday: z.int().min(0).max(6),
          startsAt: clock,
          endsAt: z.union([clock, z.literal('24:00')]),
        })
        .refine((w) => w.startsAt < w.endsAt),
    )
    .refine((rows) => {
      const ordered = [...rows].sort(
        (a, b) => a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt),
      );
      return ordered.every(
        (w, i) =>
          !i ||
          ordered[i - 1]!.weekday !== w.weekday ||
          ordered[i - 1]!.endsAt <= w.startsAt,
      );
    }),
});
const period = {
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
};
function validPeriod(p: { from: string; to: string }) {
  const start = Date.parse(p.from),
    duration = Date.parse(p.to) - start;
  return start > Date.now() && duration >= 1800000 && duration <= 604800000;
}
export const requestBooking = z
  .strictObject({ ...period, listingId: z.uuid() })
  .refine(validPeriod);
const coordinate = z.string().trim().min(1).pipe(z.coerce.number());
export const marketSearch = z
  .strictObject({
    ...period,
    vehicleType,
    lat: coordinate.pipe(listingFields.lat),
    lng: coordinate.pipe(listingFields.lng),
    radiusKm: coordinate.pipe(z.number().positive().max(10)),
  })
  .refine(validPeriod);
export const quote = z.strictObject({
  amountCents: cents,
  currency: z.string().length(3),
});
const locationFields = { lat: listingFields.lat, lng: listingFields.lng };
export const profile = z.strictObject({
  displayName: z.string().trim().min(2).max(60),
  vehiclePlate: z
    .string()
    .regex(/^[A-Z0-9-]{2,12}$/)
    .nullable()
    .default(null),
  phone: z
    .string()
    .regex(/^[+]?[0-9]{7,15}$/)
    .nullable()
    .default(null),
});
export const photoPosition = z.coerce.number().int().min(0).max(5);
export const marketListing = z.strictObject({
  photos: photoPosition.array(),
  id: z.uuid(),
  title: listingFields.title,
  vehicleType,
  distanceKm: z.number(),
  kind: listingKind,
  // Plazas libres en este momento. Solo en parqueos comerciales.
  live: z
    .strictObject({
      free: z.int().nonnegative(),
      total: z.int().nonnegative(),
    })
    .nullable(),
  approximateLocation: z.strictObject(locationFields),
  quote,
  demo: z.boolean(),
});
export const booking = z
  .object({
    id: z.uuid(),
    title: listingFields.title,
    checkedInAt: z.coerce.date().nullable(),
    checkedOutAt: z.coerce.date().nullable(),
    listingId: z.uuid(),
    spaceId: z.uuid(),
    status: z.enum([
      'requested',
      'confirmed',
      'cancelled',
      'expired',
      'rejected',
    ]),
    from: z.coerce.date(),
    to: z.coerce.date(),
    expiresAt: z.coerce.date(),
    quote,
    demo: z.boolean(),
    address: z.string().optional(),
    lat: listingFields.lat.optional(),
    lng: listingFields.lng.optional(),
  })
  .refine(
    (v) =>
      v.status === 'confirmed' ||
      (v.address === undefined && v.lat === undefined && v.lng === undefined),
  );

export const driverErrors = {
  payment_qr_missing: 'El dueño aún no cargó su QR',
  payment_state: 'El pago ya cambió de estado',
  too_early: 'Aún no abre el ingreso',
  too_late: 'Terminó el período',
  too_far: 'Acércate a menos de 200 m',
  payment_not_accepted: 'Falta la aprobación del pago',
  low_accuracy: 'Mejora la precisión del GPS',
  space_reserved: 'La plaza está reservada',
};
export const paymentKind = z.enum(['booking', 'overtime']);
export const paymentImage = z.strictObject({
  mime: z.enum(['image/png', 'image/jpeg']),
  base64: z.base64().min(4),
});
export const imageResponse = paymentImage.extend({ demo: z.boolean() });
export const arrival = z.strictObject({
  ...locationFields,
  accuracyM: z.number().nonnegative(),
});
export const bookingPayment = quote.extend({
  kind: paymentKind,
  status: z.enum(['pending', 'submitted', 'rejected', 'accepted']),
  demo: z.boolean(),
});
export const bookingDetail = booking.safeExtend({
  payments: bookingPayment.array(),
  checkedInAt: z.coerce.date().nullable(),
  checkedOutAt: z.coerce.date().nullable(),
  finalCents: cents.nullable(),
  overtime: bookingPayment.optional(),
});
export const driverResult = z.object({ id: z.uuid(), demo: z.boolean() });

const cursor = z.string().refine((value) => {
  const parts = value.split('|');
  return (
    parts.length === 2 &&
    z.iso.datetime({ precision: 6 }).safeParse(parts[0]).success &&
    z.uuid().safeParse(parts[1]).success
  );
});
export const bookingQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  before: cursor.optional(),
});
export const bookingPage = z.strictObject({
  items: booking
    .safeExtend({
      finalCents: cents.nullable(),
      paymentStatus: bookingPayment.shape.status.nullable(),
      paymentKind: paymentKind.nullable(),
    })
    .array(),
  nextBefore: cursor.nullable(),
});

export const ownerQuery = bookingQuery.extend({
  status: booking.shape.status.optional(),
});
export const ownerPage = bookingPage.extend({
  items: bookingPage.shape.items.element
    .safeExtend({
      vehicleType,
      driver: z.strictObject({
        displayName: z.string(),
        vehiclePlate: z.string().nullable(),
        completedVisits: z.int(),
        phone: z.string().optional(),
      }),
      payments: bookingPayment
        .omit({ currency: true, demo: true })
        .extend({ submittedAt: z.coerce.date().nullable() })
        .array(),
    })
    .array(),
});
export const ownerListings = newListing
  .extend({
    id: z.uuid(),
    facilityId: z.uuid(),
    demo: z.boolean(),
    spaces: z.int(),
    windows: listingWindows.shape.windows,
    photos: photoPosition.array(),
    tariff: tariff.nullable(),
    hasPaymentQr: z.boolean(),
  })
  .array();
export const earningsQuery = z
  .strictObject({
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
  })
  .refine(
    (q) =>
      Date.parse(q.to) > Date.parse(q.from) &&
      Date.parse(q.to) - Date.parse(q.from) <= 366 * 86400000,
  );
const total = z.object({
  amountCents: z.string().regex(/^\d+$/),
  count: z.int(),
});
const breakdown = z.object({
  accepted: total,
  pending: total,
  submitted: total,
  byListing: z
    .object({
      listingId: z.uuid(),
      title: z.string(),
      acceptedCents: z.string(),
      count: z.int(),
    })
    .array(),
  byDay: z.object({ date: z.iso.date(), acceptedCents: z.string() }).array(),
});
export const earnings = breakdown
  .extend({ currency: z.string(), demo: breakdown })
  .array();
/** Explica en palabras simples por qué Supabase Auth rechazó el ingreso o el alta. */
export function authMessage(code: string | undefined, creating: boolean) {
  switch (code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no coinciden.';
    case 'email_not_confirmed':
      return 'Falta confirmar tu correo. Abre el enlace que te enviamos y vuelve a entrar.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Ya existe una cuenta con ese correo. Inicia sesión.';
    case 'weak_password':
      return 'Elige una contraseña más segura.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Ese correo no es válido. Revísalo.';
    case 'email_provider_disabled':
    case 'signup_disabled':
      return 'Las cuentas están desactivadas por el momento. No es un problema con tus datos.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Hubo demasiados intentos. Espera unos minutos y vuelve a probar.';
  }
  return creating
    ? 'No pudimos crear la cuenta. Vuelve a intentarlo en unos minutos.'
    : 'No pudimos iniciar sesión. Vuelve a intentarlo en unos minutos.';
}
