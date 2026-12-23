import "server-only";
import { eq } from "drizzle-orm";
import { joinNames, type PersonColumns, type PersonInput } from "@/lib/person";
import type { User } from "./auth";
import type { Db } from "./db";
import { users } from "./schema";

/** Private: only for the user themselves. Null for who registered before these data were asked for. */
export async function personOf(db: Db, user: User): Promise<PersonInput | null> {
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!row?.firstName || !row.firstSurname || !row.birthDate || !row.country || !row.city) return null;
  return {
    names: joinNames(row.firstName, row.secondName, row.thirdName), surnames: joinNames(row.firstSurname, row.secondSurname),
    birthDate: row.birthDate, country: row.country, city: row.city,
  };
}

/** The names already written in quitts and groups stay as they are. */
export async function savePerson(db: Db, user: User, columns: PersonColumns): Promise<void> {
  await db.update(users).set(columns).where(eq(users.id, user.id));
}
