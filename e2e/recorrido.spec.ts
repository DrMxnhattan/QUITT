import { expect, test, type Page } from "@playwright/test";

const newEmail = () => `prueba-${crypto.randomUUID()}@ejemplo.com`;

async function register(page: Page, name: string, email = newEmail()) {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
  return email;
}

test("registrar, dividir un gasto y quedar en cero", async ({ page, isMobile, browser }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png` });
  const email = await register(page, "Manuel");

  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Comidas");
  await page.getByLabel("Las demás personas").fill("Laura, Andrés");
  await page.getByRole("button", { name: "Crear" }).click();
  await expect(page.getByRole("heading", { name: "Comidas" })).toBeVisible();

  await page.getByRole("button", { name: "Agregar gasto" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill("Cena");
  await sheet.getByLabel("Valor en pesos").fill("100000");
  await expect(sheet.getByLabel("Valor en pesos")).toHaveValue("100.000");
  await sheet.getByRole("checkbox", { name: /Andrés/ }).uncheck();
  await expect(sheet.getByText("$ 50.000")).toHaveCount(2);
  await shot("gasto");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Tu parte $ 50.000")).toBeVisible();

  if (isMobile) await page.getByRole("button", { name: "Saldos" }).click();
  await expect(page.getByText("+$ 50.000")).toBeVisible();
  await expect(page.getByText("−$ 50.000")).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Gastos" }).click();
  await shot("cuenta");

  const other = await (await browser.newContext()).newPage();
  await register(other, "Otra");
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  await other.context().close();

  await page.getByRole("link", { name: "Resolver" }).click();
  await expect(page.getByText("Laura te paga")).toBeVisible();
  await shot("resolver");
  await page.getByRole("button", { name: "Ya me pagó" }).click();
  await expect(page.getByRole("heading", { name: "Todos están en cero" })).toBeVisible();
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByText("Laura te paga")).toBeVisible();

  await page.getByRole("link", { name: "Inicio" }).click();
  await expect(page.getByText("A tu favor")).toBeVisible();
  await shot("inicio");

  await page.getByRole("link", { name: "Mi cuenta" }).click();
  await page.getByRole("button", { name: "Oscura" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await shot("mi-cuenta");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/entrar/);
  await page.goto("/");
  await expect(page).toHaveURL(/entrar/);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("incorrecta");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("no coinciden")).toBeVisible();
  await expect(page.getByLabel("Correo")).toHaveValue(email);
  await page.getByLabel("Contraseña").fill("clave-larga-1");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Comidas").last()).toBeVisible();
});

test("editar y eliminar", async ({ page, isMobile }) => {
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Mercado");
  await page.getByRole("button", { name: "Crear" }).click();

  const sheet = page.getByRole("dialog");
  if (isMobile) await page.getByRole("button", { name: "Personas" }).click();
  await page.getByRole("button", { name: "Agregar persona" }).click();
  await sheet.getByLabel("Nombre").fill("manuel");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("manuel ya está en la lista.");
  await sheet.getByLabel("Nombre").fill("Camila");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: /Camila/ })).toBeVisible();

  if (isMobile) await page.getByRole("button", { name: "Gastos" }).click();
  await page.getByRole("button", { name: "Agregar gasto" }).click();
  await sheet.getByLabel("Concepto").fill("Frutas");
  await sheet.getByLabel("Valor en pesos").fill("30001");
  await sheet.getByText("Camila").first().click();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Pagó Camila")).toBeVisible();
  await expect(page.getByText("Tu parte $ 15.001")).toBeVisible();

  await page.getByRole("button", { name: /Frutas/ }).click();
  await sheet.getByLabel("Valor en pesos").fill("40000");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Tu parte $ 20.000")).toBeVisible();
  await page.getByRole("button", { name: /Frutas/ }).click();
  await sheet.getByRole("button", { name: "Eliminar gasto" }).click();
  await sheet.getByRole("button", { name: "Toca otra vez" }).click();
  await expect(page.getByText("Todavía no hay gastos")).toBeVisible();

  await page.getByRole("button", { name: "Editar cuenta" }).click();
  await sheet.getByRole("button", { name: "Eliminar cuenta" }).click();
  await sheet.getByRole("button", { name: "Toca otra vez" }).click();
  await expect(page.getByRole("heading", { name: "Crea tu primera cuenta" })).toBeVisible();
});
