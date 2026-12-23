import { receiptResponse } from "@/server/receipt-response";
import { getTransferReceipt } from "@/server/receipts";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return receiptResponse((await params).id, getTransferReceipt);
}
