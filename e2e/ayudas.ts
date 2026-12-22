import { expect, type Page } from "@playwright/test";

export const newEmail = () => `prueba-${crypto.randomUUID()}@ejemplo.com`;

export async function fillRegistration(page: Page, name: string, email = newEmail()) {
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await page.getByRole("button", { name: "Crear usuario" }).click();
  return email;
}

export async function register(page: Page, name: string) {
  await page.goto("/registro");
  const email = await fillRegistration(page, name);
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();
  return email;
}

export async function addExpense(page: Page, title: string, amount: string, payer: string) {
  await page.getByRole("button", { name: "Agregar gasto" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill(title);
  await sheet.getByLabel("Valor en pesos").fill(amount);
  await sheet.getByRole("radio", { name: payer }).check({ force: true });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
}
