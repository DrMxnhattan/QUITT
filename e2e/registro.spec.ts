import { expect, test } from "@playwright/test";
import { newEmail } from "./ayudas";

test("registrarse con nombres y apellidos, y corregir los datos", async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png`, fullPage: true });
  await page.goto("/registro");
  await page.getByLabel("Nombres").fill("María José");
  await page.getByLabel("Apellidos").fill("   ");
  await page.getByLabel("Fecha de nacimiento").fill("1990-05-10");
  await expect(page.getByText(/^Tienes \d+ años\.$/)).toBeVisible();
  await page.getByLabel("País de origen").selectOption("Ecuador");
  await page.getByLabel("Ciudad de origen").fill("Quito");
  await page.getByLabel("Correo").fill(newEmail());
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await page.getByRole("button", { name: "Crear usuario" }).click();

  // Nothing they wrote is lost with an error.
  await expect(page.getByRole("alert").filter({ hasText: "Escribe tus apellidos" })).toBeVisible();
  await expect(page.getByLabel("Nombres")).toHaveValue("María José");
  await expect(page.getByLabel("Fecha de nacimiento")).toHaveValue("1990-05-10");
  await expect(page.getByLabel("País de origen")).toHaveValue("EC");
  await page.getByLabel("Apellidos").fill("de la Cruz Peña");
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await shot("registro");
  await page.getByRole("button", { name: "Crear usuario" }).click();

  await expect(page.getByRole("heading", { name: "¿Cómo te pueden pagar?" })).toBeVisible();
  await shot("registro-pagos");
  await page.getByRole("button", { name: "Agregar opción de pago" }).click();
  await page.getByLabel("Dato para pagarte").fill("4111 1111 1111 1111");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "número de una tarjeta" })).toBeVisible();
  await page.getByLabel("Dato para pagarte").fill("@maria.ejemplo");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("@maria.ejemplo")).toBeVisible();
  await shot("registro-pagos-lista");
  await page.getByRole("link", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Elige tu palabra secreta" })).toBeVisible();
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Completa tus datos" })).toHaveCount(0);

  await page.goto("/mi-cuenta");
  for (const text of ["MARÍA DE LA CRUZ", "MARÍA JOSÉ", "DE LA CRUZ PEÑA", "Quito, Ecuador", "@maria.ejemplo"]) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await shot("mis-datos-ver");
  await page.getByRole("link", { name: "Cambiar mis datos" }).click();
  await expect(page.getByLabel("País de origen")).toHaveValue("EC");
  await page.getByLabel("Apellidos").fill("Peña");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("MARÍA PEÑA", { exact: true })).toBeVisible();
});
