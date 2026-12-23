import "server-only";
import { z } from "zod";
import { mustVerify } from "./accounts";
import type { User } from "./auth";
import { getDb, type Db } from "./db";
import type { ReceiptFile } from "./receipts";
import { currentUser } from "./session";

/** Shows a file to whoever may see it, and says the same to others as if it did not exist. */
export async function receiptResponse(id: string, read: (db: Db, user: User, id: string) => Promise<ReceiptFile | null>): Promise<Response> {
  const user = await currentUser();
  const receipt = user && !mustVerify(user) && z.uuid().safeParse(id).success ? await read(await getDb(), user, id) : null;
  if (!receipt) return new Response("No encontramos ese archivo.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(new Uint8Array(receipt.data), {
    headers: {
      "Content-Type": receipt.type,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(receipt.name.toWellFormed()).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
      "Cache-Control": "private, no-store",
    },
  });
}
