import { sql } from 'drizzle-orm';
import {
  customType,
  time,
  pgTable,
  integer,
  smallint,
  bigint,
  numeric,
  uniqueIndex,
  pgSchema,
  uuid,
  text,
  timestamp,
  boolean,
  char,
  primaryKey,
  foreignKey,
  unique,
  check,
  index,
} from 'drizzle-orm/pg-core';

const users = pgSchema('auth').table('users', { id: uuid().primaryKey() });
const id = () => uuid().defaultRandom().primaryKey();
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
export const organizations = pgTable('organizations', {
  id: id(),
  name: text().notNull(),
  slug: text().unique().notNull(),
  createdAt: createdAt(),
}).enableRLS();
const organizationId = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organizations.id);
export const permissions = pgTable('permissions', {
  key: text().primaryKey(),
  description: text().notNull(),
}).enableRLS();
export const roles = pgTable(
  'roles',
  {
    id: id(),
    organizationId: organizationId(),
    key: text().notNull(),
    name: text().notNull(),
    isSystem: boolean('is_system').default(false).notNull(),
  },
  (t) => [
    unique().on(t.organizationId, t.key),
    unique().on(t.organizationId, t.id),
  ],
).enableRLS();
export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id),
    permissionKey: text('permission_key')
      .notNull()
      .references(() => permissions.key),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionKey] })],
).enableRLS();
export const memberships = pgTable(
  'memberships',
  {
    organizationId: organizationId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    roleId: uuid('role_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    foreignKey({
      columns: [t.organizationId, t.roleId],
      foreignColumns: [roles.organizationId, roles.id],
    }),
    index('memberships_user').on(t.userId),
  ],
).enableRLS();
export const facilities = pgTable(
  'facilities',
  {
    id: id(),
    organizationId: organizationId(),
    name: text().notNull(),
    timezone: text().notNull(),
    isDemo: boolean('is_demo').default(false).notNull(),
    currency: char({ length: 3 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check('facilities_timezone_check', sql`app.valid_timezone(${t.timezone})`),
    check('facilities_currency_check', sql`${t.currency} ~ '^[A-Z]{3}$'`),
    unique().on(t.organizationId, t.id),
    index('facilities_org').on(t.organizationId),
  ],
).enableRLS();

const scoped = () => ({
  id: id(),
  organizationId: organizationId(),
  facilityId: uuid('facility_id').notNull(),
  vehicleType: text('vehicle_type').notNull(),
});
type Scope = {
  organizationId: import('drizzle-orm/pg-core').AnyPgColumn;
  facilityId: import('drizzle-orm/pg-core').AnyPgColumn;
};
const facilityFk = (t: Scope) =>
  foreignKey({
    columns: [t.organizationId, t.facilityId],
    foreignColumns: [facilities.organizationId, facilities.id],
  });
export const spaces = pgTable(
  'spaces',
  {
    ...scoped(),
    posX: smallint('pos_x').notNull(),
    posY: smallint('pos_y').notNull(),
    rotation: smallint().default(0).notNull(),
    zone: text().default('General').notNull(),
    label: text().notNull(),
    status: text().default('active').notNull(),
  },
  (t) => [
    facilityFk(t),
    uniqueIndex('space_cell').on(t.facilityId, t.posX, t.posY),
    unique().on(t.facilityId, t.label),
    unique().on(t.organizationId, t.facilityId, t.id, t.vehicleType),
  ],
).enableRLS();
const money = (column: string) => bigint(column, { mode: 'bigint' }).notNull();
const actor = (column: string) =>
  uuid(column)
    .references(() => users.id)
    .default(sql`auth.uid()`)
    .notNull();
export const tariffVersions = pgTable(
  'tariff_versions',
  {
    ...scoped(),
    version: integer().notNull(),
    freeMinutes: integer('free_minutes').notNull(),
    fractionMinutes: integer('fraction_minutes').notNull(),
    fractionCents: money('fraction_cents'),
    hourCents: money('hour_cents'),
    dayCents: money('day_cents'),
    currency: char({ length: 3 }).notNull(),
    createdBy: actor('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
  },
  (t) => [
    facilityFk(t),
    unique().on(t.facilityId, t.vehicleType, t.version),
    unique().on(t.organizationId, t.facilityId, t.id, t.vehicleType),
  ],
).enableRLS();
export const parkingSessions = pgTable(
  'parking_sessions',
  {
    ...scoped(),
    isSimulated: boolean('is_simulated').default(false).notNull(),
    plate: text().notNull(),
    spaceId: uuid('space_id'),
    tariffVersionId: uuid('tariff_version_id').notNull(),
    enteredAt: timestamp('entered_at', { withTimezone: true })
      .notNull()
      .default(sql`date_trunc('milliseconds',clock_timestamp())`),
    enteredBy: actor('entered_by'),
    status: text().default('open').notNull(),
    exitedAt: timestamp('exited_at', { withTimezone: true }),
    exitedBy: uuid('exited_by').references(() => users.id),
    amountCents: numeric('amount_cents', { precision: 30, scale: 0 }),
  },
  (t) => [
    facilityFk(t),
    foreignKey({
      columns: [t.organizationId, t.facilityId, t.spaceId, t.vehicleType],
      foreignColumns: [
        spaces.organizationId,
        spaces.facilityId,
        spaces.id,
        spaces.vehicleType,
      ],
    }),
    foreignKey({
      columns: [
        t.organizationId,
        t.facilityId,
        t.tariffVersionId,
        t.vehicleType,
      ],
      foreignColumns: [
        tariffVersions.organizationId,
        tariffVersions.facilityId,
        tariffVersions.id,
        tariffVersions.vehicleType,
      ],
    }),
    uniqueIndex('open_plate')
      .on(t.facilityId, t.plate)
      .where(sql`${t.status}='open'`),
    uniqueIndex('open_space')
      .on(t.spaceId)
      .where(sql`${t.status}='open'`),
    index('session_search').on(
      t.organizationId,
      t.facilityId,
      t.status,
      t.enteredAt.desc(),
    ),
  ],
).enableRLS();
const locationColumns = () => ({
  id: id(),
  organizationId: organizationId(),
  facilityId: uuid('facility_id').notNull(),
});
const instant = (name: string) => timestamp(name, { withTimezone: true });
const optionalMoney = (name: string) => bigint(name, { mode: 'bigint' });
export const cashShifts = pgTable(
  'cash_shifts',
  {
    ...locationColumns(),
    cashierId: uuid('cashier_id')
      .notNull()
      .default(sql`auth.uid()`),
    status: text().notNull().default('open'),
    currency: char({ length: 3 }).notNull(),
    openingFloatCents: money('opening_float_cents'),
    openedAt: instant('opened_at')
      .notNull()
      .default(sql`clock_timestamp()`),
    closedAt: instant('closed_at'),
    countedCents: optionalMoney('counted_cents'),
    expectedCashCents: optionalMoney('expected_cash_cents'),
    differenceCents: optionalMoney('difference_cents'),
    closingNote: text('closing_note'),
  },
  (t) => [
    facilityFk(t),
    unique().on(t.organizationId, t.facilityId, t.id),
    uniqueIndex('open_shift')
      .on(t.facilityId, t.cashierId)
      .where(sql`${t.status}='open'`),
  ],
).enableRLS();
export const payments = pgTable(
  'payments',
  {
    ...locationColumns(),
    shiftId: uuid('shift_id').notNull(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => parkingSessions.id),
    method: text().notNull(),
    status: text().notNull(),
    isSimulated: boolean('is_simulated').notNull(),
    amountCents: money('amount_cents'),
    receivedCents: optionalMoney('received_cents'),
    changeCents: optionalMoney('change_cents'),
    providerReference: text('provider_reference').unique(),
    createdBy: uuid('created_by')
      .notNull()
      .default(sql`auth.uid()`),
    createdAt: instant('created_at')
      .notNull()
      .default(sql`clock_timestamp()`),
    confirmedAt: instant('confirmed_at'),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.facilityId, t.shiftId],
      foreignColumns: [
        cashShifts.organizationId,
        cashShifts.facilityId,
        cashShifts.id,
      ],
    }),
    unique().on(t.organizationId, t.facilityId, t.id),
    uniqueIndex('active_payment')
      .on(t.sessionId)
      .where(sql`${t.status} in ('pending','succeeded')`),
    index('shift_payments').on(t.organizationId, t.facilityId, t.shiftId),
  ],
).enableRLS();
export const providerEvents = pgTable(
  'provider_events',
  {
    organizationId: organizationId(),
    facilityId: uuid('facility_id').notNull(),
    eventId: text('event_id').primaryKey(),
    paymentId: uuid('payment_id').notNull(),
    receivedAt: instant('received_at')
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.facilityId, t.paymentId],
      foreignColumns: [
        payments.organizationId,
        payments.facilityId,
        payments.id,
      ],
    }),
    index('provider_payment').on(t.organizationId, t.facilityId, t.paymentId),
  ],
).enableRLS();

export const listings = pgTable(
  'listings',
  {
    ...scoped(),
    kind: text().default('private').notNull(),
    title: text().notNull(),
    description: text().default('').notNull(),
    address: text().notNull(),
    lat: numeric({ precision: 9, scale: 6 }).notNull(),
    lng: numeric({ precision: 9, scale: 6 }).notNull(),
    status: text().default('draft').notNull(),
    isDemo: boolean('is_demo').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    facilityFk(t),
    unique().on(t.organizationId, t.id),
    unique().on(t.organizationId, t.facilityId, t.id, t.vehicleType),
    unique().on(t.facilityId, t.vehicleType),
    index('listing_search').on(t.status, t.lat, t.lng),
  ],
).enableRLS();
export const listingWindows = pgTable(
  'listing_windows',
  {
    organizationId: organizationId(),
    listingId: uuid('listing_id').notNull(),
    weekday: smallint().notNull(),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at').notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.organizationId, t.listingId, t.weekday, t.startsAt],
    }),
    foreignKey({
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
  ],
).enableRLS();
const range = customType<{ data: string }>({ dataType: () => 'tstzrange' });
export const bookings = pgTable(
  'bookings',
  {
    ...scoped(),
    listingId: uuid('listing_id').notNull(),
    spaceId: uuid('space_id').notNull(),
    driverId: actor('driver_id'),
    period: range('period').notNull(),
    status: text().default('requested').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .default(sql`clock_timestamp()+interval '15 minutes'`)
      .notNull(),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    checkedOutAt: timestamp('checked_out_at', { withTimezone: true }),
    checkInDistanceM: integer('check_in_distance_m'),
    finalCents: bigint('final_cents', { mode: 'bigint' }),
    quotedCents: money('quoted_cents'),
    currency: char({ length: 3 }).notNull(),
    tariffVersionId: uuid('tariff_version_id').notNull(),
    isDemo: boolean('is_demo').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`clock_timestamp()`)
      .notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id),
  },
  (t) => [
    facilityFk(t),
    index('booking_scope').on(
      t.organizationId,
      t.facilityId,
      t.status,
      t.expiresAt,
    ),
    unique().on(t.organizationId, t.id),
    index('booking_driver').on(t.driverId),
    ...(
      [
        [listings, t.listingId],
        [spaces, t.spaceId],
        [tariffVersions, t.tariffVersionId],
      ] as const
    ).map(([table, column]) =>
      foreignKey({
        columns: [t.organizationId, t.facilityId, column, t.vehicleType],
        foreignColumns: [
          table.organizationId,
          table.facilityId,
          table.id,
          table.vehicleType,
        ],
      }),
    ),
  ],
).enableRLS();
const binary = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' });
export const paymentQrCodes = pgTable(
  'payment_qr_codes',
  {
    organizationId: organizationId(),
    facilityId: uuid('facility_id').notNull(),
    image: binary('image').notNull(),
    mime: text().notNull(),
    isDemo: boolean('is_demo').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.facilityId] }),
    facilityFk(t),
  ],
).enableRLS();
export const bookingPayments = pgTable(
  'booking_payments',
  {
    id: id(),
    organizationId: organizationId(),
    bookingId: uuid('booking_id').notNull(),
    kind: text().notNull(),
    amountCents: money('amount_cents'),
    currency: char({ length: 3 }).notNull(),
    status: text().default('pending').notNull(),
    proof: binary('proof'),
    proofMime: text('proof_mime'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id),
    isDemo: boolean('is_demo').notNull(),
  },
  (t) => [
    unique().on(t.bookingId, t.kind),
    index('booking_payments_scope').on(t.organizationId, t.bookingId),
    foreignKey({
      columns: [t.organizationId, t.bookingId],
      foreignColumns: [bookings.organizationId, bookings.id],
    }),
  ],
).enableRLS();

export const driverProfiles = pgTable('driver_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .default(sql`auth.uid()`)
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  vehiclePlate: text('vehicle_plate'),
  phone: text(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
}).enableRLS();
export const listingPhotos = pgTable(
  'listing_photos',
  {
    id: id(),
    organizationId: uuid('organization_id').notNull(),
    listingId: uuid('listing_id').notNull(),
    position: smallint().notNull(),
    image: binary('image').notNull(),
    mime: text().notNull(),
    createdAt: createdAt(),
    isDemo: boolean('is_demo').notNull(),
  },
  (t) => [
    unique().on(t.listingId, t.position),
    foreignKey({
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
  ],
).enableRLS();
