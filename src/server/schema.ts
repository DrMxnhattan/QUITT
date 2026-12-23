import { sql } from "drizzle-orm";
import { bigint, boolean, check, customType, date, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { SPLIT_MODES } from "../lib/split";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const pesos = () => bigint("amount", { mode: "number" }).notNull();

export const users = pgTable("users", {
  id: id(),
  /** What others see: the first name and surname, or whatever was typed before those were asked for. */
  name: text("name").notNull(),
  /** In capitals. These and the rest about the person are empty until they fill them in, all at once. */
  firstName: text("first_name"),
  secondName: text("second_name"),
  thirdName: text("third_name"),
  firstSurname: text("first_surname"),
  secondSurname: text("second_surname"),
  birthDate: date("birth_date", { mode: "string" }),
  /** The ISO code of where they are from. */
  country: text("country"),
  city: text("city"),
  /** Always stored in lower case. */
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  /** Of the word that lets them choose another password, kept like the password. Empty until they choose one, as is its hint. */
  secretHash: text("secret_hash"),
  secretHint: text("secret_hint"),
  /** Empty until the person opens a link sent to their email. */
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  /** SHA-256 of the cookie's token, so a leaked table cannot be used to sign in. */
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

/** Something that can only happen so many times in a while. `key` says what and by whom. */
export const attempts = pgTable("attempts", {
  id: id(),
  key: text("key").notNull(),
  createdAt: createdAt(),
}, (t) => [index("attempts_key_idx").on(t.key, t.createdAt), index("attempts_created_idx").on(t.createdAt)]);

/** The secret part of a link sent by email. */
export const emailTokens = pgTable("email_tokens", {
  /** SHA-256 of the link's token. */
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["verify", "reset"] }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [index("email_tokens_user_idx").on(t.userId)]);

/** Copies of the database kept in the bucket. */
export const backups = pgTable("backups", {
  /** The file's name in the bucket. */
  key: text("key").primaryKey(),
  createdAt: createdAt(),
});

const invitation = () => ({
  /** The secret part of the invitation link. */
  inviteCode: text("invite_code").notNull().unique().default(sql`replace(gen_random_uuid()::text, '-', '')`),
  inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }).notNull().default(sql`now() + interval '7 days'`),
});

/** Several ledgers that are settled together, such as those of one trip. */
export const groups = pgTable("groups", {
  id: id(),
  name: text("name").notNull(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ...invitation(),
  createdAt: createdAt(),
});

/**
 * People who are in a group by themselves, whether or not they are in its ledgers. The people of its ledgers are
 * in it too: `peopleOf` puts both together.
 */
export const groupMembers = pgTable("group_members", {
  id: id(),
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("group_members_group_user_idx").on(t.groupId, t.userId),
  uniqueIndex("group_members_group_name_idx").on(t.groupId, sql`lower(${t.name})`),
  index("group_members_user_idx").on(t.userId),
]);

/** What the interface calls a "quitt". */
export const ledgers = pgTable("ledgers", {
  id: id(),
  name: text("name").notNull(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  groupId: uuid("group_id").references(() => groups.id, { onDelete: "set null" }),
  ...invitation(),
  createdAt: createdAt(),
}, (t) => [index("ledgers_group_idx").on(t.groupId)]);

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

/** An expense that repeats, such as a subscription. On `nextDue` it becomes an expense of its ledger. */
export const recurring = pgTable("recurring", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amount: pesos(),
  payerId: uuid("payer_id").notNull().references(() => members.id),
  frequency: text("frequency", { enum: ["weekly", "monthly", "yearly"] }).notNull(),
  /** The date that the later ones are counted from, so that a charge on the 31st comes back to the 31st. */
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  nextDue: date("next_due", { mode: "string" }).notNull(),
  split: text("split", { enum: SPLIT_MODES }).notNull().default("equal"),
  reminders: boolean("reminders").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [index("recurring_ledger_idx").on(t.ledgerId), index("recurring_due_idx").on(t.nextDue), check("recurring_amount_positive", sql`${t.amount} > 0`)]);

export const recurringMembers = pgTable("recurring_members", {
  recurringId: uuid("recurring_id").notNull().references(() => recurring.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull().references(() => members.id),
  /** This person's parts or pesos of each charge, depending on `split`. Empty when the parts are equal. */
  value: bigint("value", { mode: "number" }),
  /** What this person already gave the payer for the next charge. */
  advance: bigint("advance", { mode: "number" }),
}, (t) => [primaryKey({ columns: [t.recurringId, t.memberId] })]);

export const expenses = pgTable("expenses", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amount: pesos(),
  payerId: uuid("payer_id").notNull().references(() => members.id),
  spentOn: date("spent_on", { mode: "string" }).notNull(),
  /** How the shares were worked out, to edit them the same way. */
  split: text("split", { enum: SPLIT_MODES }).notNull().default("equal"),
  /** The recurring expense that made this one. */
  recurringId: uuid("recurring_id").references(() => recurring.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("expenses_ledger_idx").on(t.ledgerId), check("expenses_amount_positive", sql`${t.amount} > 0`)]);

export const expenseShares = pgTable("expense_shares", {
  expenseId: uuid("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull().references(() => members.id),
  amount: pesos(),
  /** How many times this person counts, when it is split by parts. */
  parts: integer("parts"),
}, (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })]);

const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

/** The photo or PDF that supports an expense. Load `data` only to show the file. */
export const receipts = pgTable("receipts", {
  expenseId: uuid("expense_id").primaryKey().references(() => expenses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  data: bytea("data").notNull(),
});

/** A transfer between two people that somebody marked as paid. */
export const payments = pgTable("payments", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  fromId: uuid("from_id").notNull().references(() => members.id),
  toId: uuid("to_id").notNull().references(() => members.id),
  amount: pesos(),
  /** The expense whose part this paid. Empty for a transfer that settles several. */
  expenseId: uuid("expense_id").references(() => expenses.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("payments_ledger_idx").on(t.ledgerId), uniqueIndex("payments_expense_from_idx").on(t.expenseId, t.fromId), check("payments_amount_positive", sql`${t.amount} > 0`)]);

/**
 * The photo or PDF that shows that somebody gave the payer their part. It belongs to the next charge of a recurring
 * expense until that charge is made, and then to the expense. Load `data` only to show the file.
 */
export const transferReceipts = pgTable("transfer_receipts", {
  id: id(),
  memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  recurringId: uuid("recurring_id").references(() => recurring.id, { onDelete: "cascade" }),
  expenseId: uuid("expense_id").references(() => expenses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type").notNull(),
  data: bytea("data").notNull(),
}, (t) => [
  uniqueIndex("transfer_receipts_recurring_idx").on(t.recurringId, t.memberId),
  uniqueIndex("transfer_receipts_expense_idx").on(t.expenseId, t.memberId),
  index("transfer_receipts_member_idx").on(t.memberId),
  check("transfer_receipts_one_charge", sql`(${t.recurringId} is null) <> (${t.expenseId} is null)`),
]);

/** A moment when a whole group reached zero. Its adjustments bring each of the group's ledgers to zero too. */
export const groupSettlements = pgTable("group_settlements", {
  id: id(),
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [index("group_settlements_group_idx").on(t.groupId)]);

export const adjustments = pgTable("adjustments", {
  id: id(),
  /** Emptied when the group is deleted: its ledgers stay settled. */
  settlementId: uuid("settlement_id").references(() => groupSettlements.id, { onDelete: "set null" }),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull().references(() => members.id),
  /** Added to the member's balance. The adjustments of one settlement in one ledger add up to zero. */
  amount: pesos(),
}, (t) => [index("adjustments_ledger_idx").on(t.ledgerId), index("adjustments_settlement_idx").on(t.settlementId)]);

/** A transfer for a whole group. Each person is named by one of their members in the group's ledgers. */
export const groupPayments = pgTable("group_payments", {
  id: id(),
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  /** Empty while the group still has transfers left. */
  settlementId: uuid("settlement_id").references(() => groupSettlements.id, { onDelete: "set null" }),
  fromId: uuid("from_id").notNull().references(() => members.id),
  toId: uuid("to_id").notNull().references(() => members.id),
  amount: pesos(),
  createdAt: createdAt(),
}, (t) => [index("group_payments_group_idx").on(t.groupId), check("group_payments_amount_positive", sql`${t.amount} > 0`)]);

/** How a user can be paid. */
export const paymentMethods = pgTable("payment_methods", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  detail: text("detail").notNull(),
  preferred: boolean("preferred").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("payment_methods_user_idx").on(t.userId)]);

/** Who changed what in a ledger. Nothing here is ever edited. */
export const activity = pgTable("activity", {
  id: id(),
  ledgerId: uuid("ledger_id").notNull().references(() => ledgers.id, { onDelete: "cascade" }),
  /** The name the person had then. Empty for what the application does by itself. */
  actor: text("actor"),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  summary: text("summary").notNull(),
  createdAt: createdAt(),
}, (t) => [index("activity_ledger_idx").on(t.ledgerId, t.createdAt)]);
