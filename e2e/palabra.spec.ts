import { expect, test } from "@playwright/test";
import { fillRegistration } from "./ayudas";

test("volver a entrar con la palabra secreta", async ({ page, browser }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png` });
  await page.goto("/registro");
  const email = await fillRegistration(page, "Manuel");

  // Whoever leaves it for later still sees the reminder.
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();
  await shot("palabra-aviso");
  await page.getByRole("link", { name: "Elegirla" }).click();
  await page.getByLabel("Palabra secreta").fill("Firulais");
  await page.getByLabel("Pista").fill("Mi perro Firulais");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "La pista no puede contener" })).toBeVisible();
  await page.getByLabel("Pista").fill("Mi primer perro");
  await shot("palabra-elegir");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Elige tu palabra secreta" })).toHaveCount(0);
  await page.goto("/mi-cuenta");
  await expect(page.getByText("Tu pista: Mi primer perro")).toBeVisible();

  const other = await (await browser.newContext({ baseURL: "http://localhost:3210" })).newPage();
  await other.goto("/entrar");
  await other.getByRole("link", { name: "Olvidé mi contraseña" }).click();
  await expect(other.getByRole("heading", { name: "Recupera tu contraseña" })).toBeVisible();
  await other.getByLabel("Correo").fill("nadie@ejemplo.com");
  await other.getByRole("button", { name: "Ver mi pista" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "No encontramos una pista" })).toBeVisible();
  await other.getByLabel("Correo").fill(email);
  await other.getByRole("button", { name: "Ver mi pista" }).click();
  await expect(other.getByText("Mi primer perro")).toBeVisible();
  await other.getByLabel("Palabra secreta").fill("equivocada");
  await other.getByLabel("Contraseña nueva").fill("clave-nueva-2");
  await other.getByRole("button", { name: "Guardar y entrar" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "no coincide" })).toBeVisible();
  await expect(other.getByText("Mi primer perro")).toBeVisible();
  await other.screenshot({ path: `test-results/pantallas/${info.project.name}-palabra-usar.png` });
  await other.getByLabel("Palabra secreta").fill("firuláis");
  await other.getByLabel("Contraseña nueva").fill("clave-nueva-2");
  await other.getByRole("button", { name: "Guardar y entrar" }).click();
  await expect(other.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();

  // The first browser was signed out.
  await page.goto("/mi-cuenta");
  await expect(page).toHaveURL(/entrar/);
});
