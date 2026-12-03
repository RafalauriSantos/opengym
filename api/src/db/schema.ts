import { boolean, foreignKey, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from 'drizzle-orm/pg-core';

// Document store: one row per record (for example "db", "state:<userId>"), the value as JSONB.
// First step of the port: it keeps the document shape the JSON files had, so the code above
// it changes little. Entities move to their own tables later, one by one.
// Global on purpose for now: it has no tenant_id, so it is listed in GLOBAL_TABLES in the tests.
export const documents = pgTable('documents', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Accounts (ADR-010). Every table carries tenant_id, and keys and foreign keys include it, so a
// row can never point at another tenant's row.

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable('users', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  id: text('id').notNull(),
  displayName: text('display_name').notNull(),
  sessionVersion: integer('session_version').notNull().default(0),
  disabled: boolean('disabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.tenantId, t.id] })]);

export const passkeyCredentials = pgTable('passkey_credentials', {
  tenantId: text('tenant_id').notNull(),
  id: text('id').notNull(),
  userId: text('user_id').notNull(),
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
}, t => [
  primaryKey({ columns: [t.tenantId, t.id] }),
  unique().on(t.id), // sign-in finds the account by the credential (ADR-021)
  foreignKey({ columns: [t.tenantId, t.userId], foreignColumns: [users.tenantId, users.id] }),
]);

// Short-lived login and registration challenges. Global (ADR-021): at sign-in and sign-up there is
// no account yet. tenant_id and user_id are set only when a signed-in person adds a passkey.
export const authChallenges = pgTable('auth_challenges', {
  id: text('id').primaryKey(),
  challenge: text('challenge').notNull(),
  kind: text('kind').notNull(), // which ceremony: one cannot finish another
  tenantId: text('tenant_id'),
  userId: text('user_id'),
  displayName: text('display_name'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const auditLog = pgTable('audit_log', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  id: text('id').notNull(),
  actorUserId: text('actor_user_id'),
  action: text('action').notNull(),
  detail: jsonb('detail'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.tenantId, t.id] })]);
