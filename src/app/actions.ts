"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { UserError } from "@/lib/errors";
import { PAYMENT_TYPES, hasCardNumber, isInPerson, type PaymentType } from "@/lib/payment-types";
import { FREQUENCIES, oldestCharge, today, type Frequency } from "@/lib/dates";
import { MAX_AMOUNT } from "@/lib/money";
import { isCountry } from "@/lib/countries";
import { isBirthDate, personColumns, type PersonInput } from "@/lib/person";
import { safeNext } from "@/lib/next-path";
import { SPLIT_MODES, type Split } from "@/lib/split";
import { readTheme } from "@/lib/theme";
import * as accounts from "@/server/accounts";
import { checkLogin, registerUser, type User } from "@/server/auth";
import { getDb, type Db } from "@/server/db";
import * as groups from "@/server/groups";
import * as invites from "@/server/invites";
import * as ledgers from "@/server/ledgers";
import { spend } from "@/server/limits";
import { canSendMail } from "@/server/mail";
import * as methods from "@/server/payment-methods";
import * as people from "@/server/person";
import * as recovery from "@/server/recovery";
import { readReceipt } from "@/server/receipts";
import * as recurring from "@/server/recurring";
import * as sharePayments from "@/server/share-payments";
import type { SharePart } from "@/server/share-payments";
import { clientIp, currentUser, endSession, justSignedIn, requireUser, startSession } from "@/server/session";

export type Result = { error?: string };
export type PersonState = Result & { person?: PersonInput };
export type AuthState = PersonState & { email?: string };
/** `done` is what to tell the person. */
export type MailState = Result & { done?: string };

export type SecretState = Result & { word?: string; hint?: string };
/** Once it has the hint, it asks for the word. */
export type RecoverState = SecretState & { email?: string };

const nextPath = (form: FormData) => safeNext(form.get("next"));

const id = z.uuid("Algo no coincide. Recarga la página.");
/** The key that `findPeople` gives to a person of a group. */
const personKey = z.string().max(200);
const label = (what: string, length = 60) =>
  z.string().trim().min(1, `Escribe ${what}.`).max(length, `Usa máximo ${length} caracteres.`);
const email = z.string().trim().max(254).pipe(z.email("Revisa el correo."));
const nameLabel = (what: string) => label(what).regex(/^[\p{L}\p{M}\s.'’´`-]*\p{L}[\p{L}\p{M}\s.'’´`-]*$/u, `Escribe ${what} solo con letras.`);
const personInput = z.object({
  names: nameLabel("tus nombres"), surnames: nameLabel("tus apellidos"),
  birthDate: z.iso.date("Escribe tu fecha de nacimiento.").refine((day) => isBirthDate(day, today()), "Revisa tu fecha de nacimiento."),
  country: z.string().refine(isCountry, "Elige tu país."), city: label("tu ciudad", 80),
});
const readPerson = (form: FormData): PersonInput => {
  const read = (field: keyof PersonInput) => String(form.get(field) ?? "");
  return { names: read("names"), surnames: read("surnames"), birthDate: read("birthDate"), country: read("country"), city: read("city") };
};
const newPassword = z.string().min(8, "Usa al menos 8 caracteres en la contraseña.").max(200, "La contraseña es demasiado larga.");
const expenseInput = z.object({
  mode: z.enum(SPLIT_MODES).default("equal"),
  values: z.record(id, z.number().int().min(0).max(MAX_AMOUNT, "El valor es demasiado grande.")).default({}),
  title: label("el concepto", 100),
  amount: z.number().int().min(1, "Escribe el valor.").max(MAX_AMOUNT, "El valor es demasiado grande."),
  payerId: id,
  participantIds: z.array(id).min(1, "Elige al menos una persona que haya participado.").max(100),
  spentOn: z.iso.date("Revisa la fecha."),
});

async function attempt(run: () => Promise<void>): Promise<Result> {
  try {
    await run();
    return {};
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Revisa los datos." };
    throw error;
  }
}

/** Every change needs a signed-in user. The functions in `ledgers` then check access to the ledger itself. */
async function change(run: (db: Db, user: User) => Promise<void>): Promise<Result> {
  const user = await requireUser();
  const result = await attempt(async () => run(await getDb(), user));
  if (!result.error) refresh();
  return result;
}

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const values = { person: readPerson(form), email: String(form.get("email") ?? "") };
  const result = await attempt(async () => {
    const person = personColumns(personInput.parse(values.person));
    const input = z.object({ email, password: newPassword }).parse({ email: values.email, password: form.get("password") });
    const db = await getDb();
    const user = await registerUser(db, { ...person, ...input }, await clientIp());
    await startSession(user.id);
    // The page that waits for the confirmation can send it again if this fails.
    after(() => accounts.sendVerification(db, user, nextPath(form)).catch((error) => console.error("No se pudo enviar la confirmación:", error)));
  });
  if (result.error) return { ...values, ...result };
  redirect(withNext(canSendMail() ? "/verificar" : "/formas-de-pago", nextPath(form)));
}

/** Also for whoever registered before these data were asked for. */
export async function savePerson(_: PersonState, form: FormData): Promise<PersonState> {
  const user = await requireUser();
  const person = readPerson(form);
  const result = await attempt(async () => people.savePerson(await getDb(), user, personColumns(personInput.parse(person))));
  if (result.error) return { person, ...result };
  redirect("/mi-cuenta");
}

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const values = { email: String(form.get("email") ?? "") };
  const result = await attempt(async () => {
    const input = z.object({ email, password: z.string().min(1, "Escribe tu contraseña.").max(200) })
      .parse({ ...values, password: form.get("password") });
    await startSession((await checkLogin(await getDb(), input, await clientIp())).id);
  });
  if (result.error) return { ...values, ...result };
  redirect(nextPath(form));
}

const withNext = (path: string, next: string) => (next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`);

/** For whoever waits for the email that confirms their address. */
export async function resendVerification(_: MailState, form: FormData): Promise<MailState> {
  const user = (await currentUser()) ?? redirect("/entrar");
  const result = await attempt(async () => {
    try {
      await accounts.sendVerification(await getDb(), user, nextPath(form));
    } catch (error) {
      if (error instanceof UserError) throw error;
      console.error("No se pudo enviar la confirmación:", error);
      throw new UserError("No pudimos enviar el correo. Vuelve a intentarlo en unos minutos.");
    }
  });
  return result.error ? result : { done: "Listo, te enviamos otro correo." };
}

/** The link only opens a page with a button, because some mail programs open links by themselves. */
export async function confirmEmail(token: string, _: Result, form: FormData): Promise<Result> {
  const result = await attempt(async () => {
    const user = (await currentUser()) ?? redirect("/entrar");
    await accounts.confirmEmail(await getDb(), user, z.string().max(100).parse(token));
  });
  if (result.error) return result;
  redirect(nextPath(form));
}

export async function requestReset(_: MailState, form: FormData): Promise<MailState> {
  const result = await attempt(async () => {
    if (!canSendMail()) throw new UserError("Todavía no podemos enviar correos.");
    const send = await accounts.requestReset(await getDb(), email.parse(String(form.get("email") ?? "")), await clientIp());
    // Sent after answering, so that the time it takes does not tell whether somebody uses that email.
    after(() => send().catch((error) => console.error("No se pudo enviar el cambio de contraseña:", error)));
  });
  return result.error ? result : { done: "Si hay un usuario con ese correo, le llegará un enlace en unos minutos. Revisa también el correo no deseado." };
}

export async function resetPassword(token: string, _: Result, form: FormData): Promise<Result> {
  const result = await attempt(async () => {
    const password = newPassword.parse(form.get("password"));
    await startSession(await accounts.resetPassword(await getDb(), z.string().max(100).parse(token), password));
  });
  if (result.error) return result;
  redirect("/");
}

export async function saveSecret(_: SecretState, form: FormData): Promise<SecretState> {
  const user = await requireUser();
  const values = { word: String(form.get("word") ?? ""), hint: String(form.get("hint") ?? "") };
  const result = await attempt(async () => {
    const input = z.object({ word: label("tu palabra secreta"), hint: label("una pista", 100) }).parse(values);
    const password = (await justSignedIn())
      ? null : z.string("Recarga la página y escribe tu contraseña.").min(1, "Escribe tu contraseña.").max(200).parse(form.get("password") ?? undefined);
    await recovery.setSecret(await getDb(), user, input, password, await clientIp());
  });
  if (result.error) return { ...values, ...result };
  redirect(nextPath(form));
}

/** Two steps: with only an email it finds the hint, and with the word it changes the password. */
export async function recover(previous: RecoverState, form: FormData): Promise<RecoverState> {
  const address = String(form.get("email") ?? "");
  if (!form.has("word")) {
    let hint: string | undefined;
    const result = await attempt(async () => { hint = await recovery.findHint(await getDb(), email.parse(address), await clientIp()); });
    return { ...result, email: address, hint };
  }
  const word = String(form.get("word"));
  const result = await attempt(async () => {
    const input = z.object({ email, word: label("tu palabra secreta"), password: newPassword }).parse({ email: address, word, password: form.get("password") });
    await startSession(await recovery.resetWithSecret(await getDb(), input, await clientIp()));
  });
  if (result.error) return { ...result, email: address, word, hint: previous.hint };
  redirect("/");
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect("/entrar");
}

export async function setTheme(theme: string): Promise<void> {
  (await cookies()).set("tema", readTheme(theme), { sameSite: "lax", path: "/", maxAge: 365 * 24 * 60 * 60 });
  refresh();
}

const DAY = 24 * 60;
const limitLedgers = (db: Db, user: User) =>
  spend(db, [{ key: `cuentas:${user.id}`, max: 40, minutes: DAY }], "Hoy ya creaste muchos quitts. Vuelve a intentarlo mañana.");

export async function createLedger(name: string, people: string[], groupId: string | null, groupPeople: string[]): Promise<Result> {
  const user = await requireUser();
  let ledgerId = "";
  const result = await attempt(async () => {
    const input = z.object({ name: label("el nombre del quitt"), people: z.array(label("los nombres")).max(50, "Máximo 50 personas."), groupId: id.nullable(), groupPeople: z.array(personKey).max(100) })
      .parse({ name, people, groupId, groupPeople });
    const db = await getDb();
    await limitLedgers(db, user);
    ledgerId = await ledgers.createLedger(db, user, input);
  });
  if (result.error) return result;
  redirect(`/cuentas/${ledgerId}`);
}

export async function updateLedger(ledgerId: string, name: string, groupId: string | null): Promise<Result> {
  return change((db, user) => ledgers.updateLedger(db, user, id.parse(ledgerId), {
    name: label("el nombre del quitt").parse(name), groupId: id.nullable().parse(groupId),
  }));
}

export async function deleteLedger(ledgerId: string): Promise<Result> {
  const user = await requireUser();
  const result = await attempt(async () => ledgers.deleteLedger(await getDb(), user, id.parse(ledgerId)));
  if (result.error) return result;
  redirect("/");
}

/** Without a `memberId`, adds a new person. */
export async function saveMember(ledgerId: string, memberId: string | null, name: string): Promise<Result> {
  return change((db, user) => {
    const valid = label("el nombre").parse(name);
    return memberId
      ? ledgers.renameMember(db, user, id.parse(ledgerId), id.parse(memberId), valid)
      : ledgers.addMember(db, user, id.parse(ledgerId), valid);
  });
}

export async function removeMember(ledgerId: string, memberId: string): Promise<Result> {
  return change((db, user) => ledgers.removeMember(db, user, id.parse(ledgerId), id.parse(memberId)));
}

/** Without an `expenseId`, adds a new expense. The form's `receipt` is the new file; without a form, the old one stays. */
export async function saveExpense(
  ledgerId: string, expenseId: string | null, input: ledgers.ExpenseInput, receiptChange: FormData | "keep" | "remove",
): Promise<Result> {
  return change(async (db, user) => {
    const valid = expenseInput.parse(input);
    await spend(db, [{ key: `gastos:${user.id}`, max: 500, minutes: DAY }], "Hoy ya hiciste muchos cambios. Vuelve a intentarlo mañana.");
    const file = receiptChange instanceof FormData ? receiptChange.get("receipt") : null;
    const receipt = file instanceof File ? await readReceipt(file) : receiptChange === "remove" ? null : undefined;
    if (receipt) await spend(db, [{ key: `soportes:${user.id}`, max: 40, minutes: DAY }], "Hoy ya subiste muchos soportes. Guarda el gasto sin soporte y agrégalo mañana.");
    return expenseId
      ? ledgers.updateExpense(db, user, id.parse(ledgerId), id.parse(expenseId), valid, receipt)
      : ledgers.addExpense(db, user, id.parse(ledgerId), valid, receipt);
  });
}

export async function deleteExpense(ledgerId: string, expenseId: string): Promise<Result> {
  return change((db, user) => ledgers.deleteExpense(db, user, id.parse(ledgerId), id.parse(expenseId)));
}

export async function markPaid(ledgerId: string, from: string, to: string, amount: number): Promise<Result> {
  return change((db, user) =>
    ledgers.markPaid(db, user, id.parse(ledgerId), z.object({ from: id, to: id, amount: z.number().int().positive() }).parse({ from, to, amount })));
}

export async function undoPayment(ledgerId: string, paymentId: string): Promise<Result> {
  return change((db, user) => ledgers.undoPayment(db, user, id.parse(ledgerId), id.parse(paymentId)));
}

export async function createGroup(name: string): Promise<Result> {
  const user = await requireUser();
  let groupId = "";
  const result = await attempt(async () => {
    groupId = await groups.createGroup(await getDb(), user, label("el nombre del grupo").parse(name));
  });
  if (result.error) return result;
  redirect(`/grupos/${groupId}`);
}

export async function renameGroup(groupId: string, name: string): Promise<Result> {
  return change((db, user) => groups.renameGroup(db, user, id.parse(groupId), label("el nombre del grupo").parse(name)));
}

export async function deleteGroup(groupId: string): Promise<Result> {
  const user = await requireUser();
  const result = await attempt(async () => groups.deleteGroup(await getDb(), user, id.parse(groupId)));
  if (result.error) return result;
  redirect("/");
}

/** `from` and `to` are the keys that `findPeople` gives. */
export async function markGroupPaid(groupId: string, from: string, to: string, amount: number): Promise<Result> {
  return change((db, user) => groups.markGroupPaid(db, user, id.parse(groupId),
    z.object({ from: personKey, to: personKey, amount: z.number().int().positive() }).parse({ from, to, amount })));
}

export async function undoGroupPayment(groupId: string, paymentId: string): Promise<Result> {
  return change((db, user) => groups.undoGroupPayment(db, user, id.parse(groupId), id.parse(paymentId)));
}

export async function closeGroup(groupId: string): Promise<Result> {
  return change((db, user) => groups.closeGroup(db, user, id.parse(groupId)));
}

export async function reopenGroup(groupId: string, settlementId: string): Promise<Result> {
  return change((db, user) => groups.reopenGroup(db, user, id.parse(groupId), id.parse(settlementId)));
}

export async function acceptInvite(code: string, choice: invites.Choice): Promise<Result> {
  const user = await requireUser();
  let path = "/";
  const result = await attempt(async () => {
    const valid = z.union([z.object({ memberId: personKey }), z.object({ name: label("tu nombre o un seudónimo") })]).parse(choice);
    path = await invites.acceptInvite(await getDb(), user, z.string().max(100).parse(code), valid);
  });
  if (result.error) return result;
  redirect(path);
}

export async function renewGroupInvite(groupId: string): Promise<Result> {
  return change((db, user) => invites.renewGroupInvite(db, user, id.parse(groupId)));
}

export async function replaceExpiredGroupInvite(groupId: string): Promise<Result> {
  return change((db, user) => invites.replaceExpiredGroupInvite(db, user, id.parse(groupId)));
}

export async function addGroupPerson(groupId: string, name: string): Promise<Result> {
  return change((db, user) => groups.addGroupPerson(db, user, id.parse(groupId), label("el nombre").parse(name)));
}

export async function removeGroupPerson(groupId: string, key: string): Promise<Result> {
  return change((db, user) => groups.removeGroupPerson(db, user, id.parse(groupId), personKey.parse(key)));
}

export async function renewInvite(ledgerId: string): Promise<Result> {
  return change((db, user) => invites.renewInvite(db, user, id.parse(ledgerId)));
}

export async function replaceExpiredInvite(ledgerId: string): Promise<Result> {
  return change((db, user) => invites.replaceExpiredInvite(db, user, id.parse(ledgerId)));
}

export async function unlinkMember(ledgerId: string, memberId: string): Promise<Result> {
  return change((db, user) => invites.unlinkMember(db, user, id.parse(ledgerId), id.parse(memberId)));
}

export async function addPaymentMethod(type: PaymentType, detail: string): Promise<Result> {
  return change((db, user) => {
    const input = z.object({ type: z.enum(PAYMENT_TYPES), detail: z.string().trim().max(200, "Usa máximo 200 caracteres.") }).parse({ type, detail });
    if (input.type !== "Enlace de pago" && hasCardNumber(input.detail)) {
      throw new UserError("Eso parece el número de una tarjeta. No lo guardes aquí: para pagarte no hace falta.");
    }
    if (!input.detail && !isInPerson(input.type)) throw new UserError("Escribe el dato para pagarte.");
    return methods.addMethod(db, user, input);
  });
}

export async function preferPaymentMethod(methodId: string): Promise<Result> {
  return change((db, user) => methods.preferMethod(db, user, id.parse(methodId)));
}

export async function deletePaymentMethod(methodId: string): Promise<Result> {
  return change((db, user) => methods.deleteMethod(db, user, id.parse(methodId)));
}

export type RecurringForm = recurring.RecurringInput;

const recurringInput = expenseInput.omit({ spentOn: true }).extend({
  frequency: z.enum(Object.keys(FREQUENCIES) as [Frequency, ...Frequency[]]),
  nextDue: z.iso.date("Revisa la fecha.").refine((day) => day >= oldestCharge(today()), "Usa una fecha de los últimos 10 años."),
});
const pastDay = recurringInput.shape.nextDue.refine((day) => day <= today(), "La fecha de los cobros anteriores debe ser pasada.");
/** Making many past charges is heavy, so it has a limit. */
const limitRecurring = (db: Db, user: User) =>
  spend(db, [{ key: `periodicos:${user.id}`, max: 60, minutes: DAY }], "Hoy ya hiciste muchos cambios. Vuelve a intentarlo mañana.");

/**
 * Without a `recurringId`, adds a new one, whose first charge can be in the past.
 * An old one keeps its charges, and `since` adds the ones missing from that day.
 */
export async function saveRecurring(ledgerId: string, recurringId: string | null, input: RecurringForm, since?: string): Promise<Result> {
  return change(async (db, user) => {
    const valid = recurringInput.parse(input);
    if (recurringId && valid.nextDue < today()) throw new UserError("La fecha del próximo cobro ya pasó.");
    const past = since ? { since: pastDay.parse(since), today: today() } : undefined;
    await limitRecurring(db, user);
    return recurringId
      ? recurring.updateRecurring(db, user, id.parse(ledgerId), id.parse(recurringId), valid, past)
      : recurring.addRecurring(db, user, id.parse(ledgerId), valid);
  });
}

/** Makes a ledger with the same name, where the user pays and everybody takes part. */
export async function createRecurringLedger(people: string[], input: Omit<RecurringForm, "payerId" | keyof Split>): Promise<Result> {
  return change(async (db, user) => {
    const names = z.array(label("los nombres")).min(1, "Escribe con quién lo compartes.").max(50, "Máximo 50 personas.").parse(people);
    const valid = recurringInput.omit({ payerId: true, participantIds: true, mode: true, values: true }).parse(input);
    await limitLedgers(db, user);
    await limitRecurring(db, user);
    await db.transaction(async (tx) => {
      const ledgerId = await ledgers.createLedger(tx, user, { name: valid.title.slice(0, 60), people: names });
      const memberIds = (await ledgers.getLedger(tx, user, ledgerId))!.members.map((m) => m.id);
      await recurring.addRecurring(tx, user, ledgerId, { ...valid, payerId: memberIds[0]!, participantIds: memberIds });
    });
  });
}

export async function deleteRecurring(ledgerId: string, recurringId: string): Promise<Result> {
  return change((db, user) => recurring.deleteRecurring(db, user, id.parse(ledgerId), id.parse(recurringId)));
}

export async function setReminders(ledgerId: string, recurringId: string, reminders: boolean): Promise<Result> {
  return change((db, user) => recurring.setReminders(db, user, id.parse(ledgerId), id.parse(recurringId), z.boolean().parse(reminders)));
}

const sharePart = z.union([z.object({ memberId: id, recurringId: id, due: z.iso.date() }), z.object({ memberId: id, expenseId: id })]);

/** `paid` marks or unmarks the part, and without it the part stays as it is. The form's `receipt` is the new file. */
export async function changeSharePart(ledgerId: string, part: SharePart, paid: boolean | null, receiptChange: FormData | "keep" | "remove" = "keep"): Promise<Result> {
  return change(async (db, user) => {
    const valid = sharePart.parse(part);
    const file = receiptChange instanceof FormData ? receiptChange.get("receipt") : null;
    const receipt = file instanceof File ? await readReceipt(file) : receiptChange === "remove" ? null : undefined;
    if (receipt) await spend(db, [{ key: `soportes:${user.id}`, max: 40, minutes: DAY }], "Hoy ya subiste muchos archivos. Vuelve a intentarlo mañana.");
    await sharePayments.changeSharePart(db, user, id.parse(ledgerId), valid, { receipt, paid: z.boolean().nullable().parse(paid) ?? undefined });
  });
}
