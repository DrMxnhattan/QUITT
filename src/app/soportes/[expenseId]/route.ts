import { z } from "zod";
import { mustVerify } from "@/server/accounts";
import { getDb } from "@/server/db";
import { getReceipt } from "@/server/receipts";
import { currentUser } from "@/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ expenseId: string }> }) {
  const { expenseId } = await params;
  const user = await currentUser();
  const receipt = user && !mustVerify(user) && z.uuid().safeParse(expenseId).success ? await getReceipt(await getDb(), user, expenseId) : null;
  if (!receipt) return new Response("No encontramos ese soporte.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(new Uint8Array(receipt.data), {
    headers: {
      "Content-Type": receipt.type,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(receipt.name.toWellFormed()).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
      "Cache-Control": "private, no-store",
    },
  });
}
