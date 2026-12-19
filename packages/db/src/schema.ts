import { sql } from 'drizzle-orm';
import {
  pgTable,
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
    index('facilities_org').on(t.organizationId),
  ],
).enableRLS();
