import { sql } from 'drizzle-orm';
import {
  pgTable,
  integer,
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
    zone: text().default('General').notNull(),
    label: text().notNull(),
    status: text().default('active').notNull(),
  },
  (t) => [
    facilityFk(t),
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
