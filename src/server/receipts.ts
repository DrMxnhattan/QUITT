import "server-only";
import { eq } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { MAX_RECEIPT_BYTES, TOO_LARGE, WRONG_TYPE, detectReceiptType } from "@/lib/receipts";
import type { User } from "./auth";
import type { Db } from "./db";
import { getLedger } from "./ledgers";
import { expenses, members, receipts, transferReceipts } from "./schema";

export type ReceiptFile = { name: string; type: string; data: Uint8Array };

/** Checks an uploaded file before anything is saved. */
export async function readReceipt(file: File): Promise<ReceiptFile> {
  if (file.size > MAX_RECEIPT_BYTES) throw new UserError(TOO_LARGE);
  const data = new Uint8Array(await file.arrayBuffer());
  const type = detectReceiptType(data);
  if (!type) throw new UserError(WRONG_TYPE);
  return { name: file.name.replace(/\p{Cc}/gu, "").slice(-150) || "soporte", type, data };
}

/** Anyone who can see the ledger can open its receipts. */
export async function getReceipt(db: Db, user: User, expenseId: string): Promise<ReceiptFile | null> {
  const [expense] = await db.select({ ledgerId: expenses.ledgerId }).from(expenses).where(eq(expenses.id, expenseId));
  if (!expense || !(await getLedger(db, user, expense.ledgerId))) return null;
  const [receipt] = await db.select().from(receipts).where(eq(receipts.expenseId, expenseId));
  return receipt ?? null;
}

/** The same, for the file of one person's transfer. */
export async function getTransferReceipt(db: Db, user: User, receiptId: string): Promise<ReceiptFile | null> {
  const [found] = await db.select({ ledgerId: members.ledgerId }).from(transferReceipts)
    .innerJoin(members, eq(members.id, transferReceipts.memberId)).where(eq(transferReceipts.id, receiptId));
  if (!found || !(await getLedger(db, user, found.ledgerId))) return null;
  const [receipt] = await db.select().from(transferReceipts).where(eq(transferReceipts.id, receiptId));
  return receipt ?? null;
}
