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
