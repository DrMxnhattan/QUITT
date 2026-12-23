import { expect, type Page } from "@playwright/test";

export const newEmail = () => `prueba-${crypto.randomUUID()}@ejemplo.com`;

/** Their only surname is Rojas, so others see "LAURA ROJAS". */
export async function fillRegistration(page: Page, name: string, email = newEmail()) {
  await page.getByLabel("Nombres").fill(name);
  await page.getByLabel("Apellidos").fill("Rojas");
  await page.getByLabel("Fecha de nacimiento").fill("1990-05-10");
  await page.getByLabel("País de origen").selectOption("Colombia");
  await page.getByLabel("Ciudad de origen").fill("Cali");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await page.getByRole("button", { name: "Crear usuario" }).click();
  return email;
}

/** Leaves the payment methods and the secret word for later. */
export async function skipSteps(page: Page) {
  await expect(page.getByRole("heading", { name: "¿Cómo te pueden pagar?" })).toBeVisible();
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "Elige tu palabra secreta" })).toBeVisible();
  await page.getByRole("link", { name: "Ahora no" }).click();
}

export async function register(page: Page, name: string) {
  await page.goto("/registro");
  const email = await fillRegistration(page, name);
  await skipSteps(page);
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
