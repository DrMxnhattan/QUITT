import { sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const pesos = () => bigint("amount", { mode: "number" }).notNull();

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  /** Always stored in lower case. */
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  /** SHA-256 of the cookie's token, so a leaked table cannot be used to sign in. */
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const failedLogins = pgTable("failed_logins", {
  id: id(),
  email: text("email").notNull(),
  createdAt: createdAt(),
}, (t) => [index("failed_logins_email_idx").on(t.email, t.createdAt)]);

/** What the interface calls a "cuenta". */
export const ledgers = pgTable("ledgers", {
  id: id(),
  name: text("name").notNull(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** A person named in a ledger. `userId` stays empty until a registered user claims the name. */
export const members = pgTable("members", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  position: integer("position").notNull(),
}, (t) => [
  uniqueIndex("members_ledger_user_idx").on(t.ledgerId, t.userId),
  uniqueIndex("members_ledger_name_idx").on(t.ledgerId, sql`lower(${t.name})`),
  index("members_user_idx").on(t.userId),
]);

export const expenses = pgTable("expenses", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amount: pesos(),
  payerId: uuid("payer_id").notNull().references(() => members.id),
  spentOn: date("spent_on", { mode: "string" }).notNull(),
  createdAt: createdAt(),
}, (t) => [index("expenses_ledger_idx").on(t.ledgerId), check("expenses_amount_positive", sql`${t.amount} > 0`)]);

export const expenseShares = pgTable("expense_shares", {
  expenseId: uuid("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull().references(() => members.id),
  amount: pesos(),
}, (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })]);

/** A transfer between two people that somebody marked as paid. */
export const payments = pgTable("payments", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  fromId: uuid("from_id").notNull().references(() => members.id),
  toId: uuid("to_id").notNull().references(() => members.id),
  amount: pesos(),
  createdAt: createdAt(),
}, (t) => [index("payments_ledger_idx").on(t.ledgerId), check("payments_amount_positive", sql`${t.amount} > 0`)]);
