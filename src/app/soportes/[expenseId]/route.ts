import { receiptResponse } from "@/server/receipt-response";
import { getReceipt } from "@/server/receipts";

export async function GET(_: Request, { params }: { params: Promise<{ expenseId: string }> }) {
  return receiptResponse((await params).expenseId, getReceipt);
}
