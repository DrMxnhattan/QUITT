import { expect, test } from "@playwright/test";
import { addDays, today } from "../src/lib/dates";
import { register } from "./ayudas";

test("compartir una suscripción, avisar y registrar el cobro", async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png`, fullPage: true });
  await register(page, "Manuel");
  await page.getByRole("link", { name: "Periódicos" }).click();
  await page.getByRole("button", { name: "Nuevo pago periódico" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill("Plan de música");
  await sheet.getByLabel("Valor de cada cobro").fill("30000");
  await sheet.getByLabel("Primer cobro").fill(addDays(today(), 2));
  await sheet.getByLabel("¿Con quiénes").fill("Laura, Andrés");
  await shot("nuevo-periodico");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();

  const card = page.getByRole("region", { name: "Plan de música" });
  await expect(card.getByText("Por pagar: Laura y Andrés")).toBeVisible();
  await expect(page.getByText(/Falta el pago de Laura y Andrés/)).toBeVisible();
  await card.getByRole("button", { name: "Marcar pago de Laura" }).click();
  await expect(card.getByText("Por pagar: Andrés")).toBeVisible();
  await expect(card.getByText("Pagó $ 10.000")).toBeVisible();
  await shot("periodicos");

  await page.getByRole("link", { name: "QUITT", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Avisos" })).toBeVisible();
  for (const name of ["Grupos", "Quitts", "Periódicos"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Plan de música.*próximo cobro/ })).toBeVisible();
  await shot("avisos");
  await page.getByRole("navigation").getByRole("link", { name: /Periódicos/ }).click();
  await card.getByRole("switch").click();
  await expect(page.getByRole("heading", { name: "Avisos" })).toHaveCount(0);
  await page.reload();
  await expect(card.getByRole("switch")).not.toBeChecked();

  // Moved to today, the charge is made at once and the next one is a month away.
  await card.getByRole("button", { name: "Editar" }).click();
  await sheet.getByLabel("Próximo cobro").fill(today());
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(card.getByText("Por pagar: Laura y Andrés")).toBeVisible();
  await card.getByRole("link", { name: "Plan de música" }).click();
  await expect(page.getByText("Tu parte $ 10.000")).toHaveCount(1);
  await page.getByRole("link", { name: "Resolver" }).click();
  await expect(page.getByText("Andrés te paga")).toBeVisible();
  await expect(page.getByText("Laura le pagó a MANUEL ROJAS")).toBeVisible();
});

test("agregar un pago periódico desde un quitt y eliminarlo", async ({ page }, info) => {
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Apartamento");
  await page.getByLabel("Las demás personas").fill("Laura");
  await page.getByRole("button", { name: "Crear" }).click();
  await page.getByRole("button", { name: "Agregar pago periódico" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill("Internet");
  await sheet.getByLabel("Valor de cada cobro").fill("96000");
  await sheet.getByLabel("Primer cobro").fill(addDays(today(), 20));
  await sheet.getByRole("radio", { name: "Laura" }).check({ force: true });
  await sheet.getByRole("button", { name: "Por partes" }).click();
  await sheet.getByRole("button", { name: "Agregar una parte a Laura" }).click();
  await expect(sheet.getByText("$ 64.000")).toBeVisible();
  await sheet.getByText("¿Quiénes lo comparten?").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/pantallas/${info.project.name}-periodico-por-partes.png` });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await page.getByRole("link", { name: /Internet/ }).click();
  const card = page.getByRole("region", { name: "Internet" });
  await expect(card.getByText("Por pagar: tú")).toBeVisible();
  await expect(card.getByText("Debe $ 32.000")).toBeVisible();
  await expect(card.getByText("Laura aún no tiene opciones de pago guardadas.")).toBeVisible();
  await card.getByRole("button", { name: "Editar" }).click();
  await expect(sheet.getByText("2x")).toBeVisible();
  await sheet.getByRole("button", { name: "Por importes" }).click();
  await sheet.getByLabel("Valor de Yo").fill("40000");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(card.getByText("Debe $ 40.000")).toBeVisible();
  await expect(card.getByText("su parte es $ 56.000")).toBeVisible();
  await card.getByRole("button", { name: "Editar" }).click();
  await expect(sheet.getByLabel("Valor de Laura")).toHaveValue("56.000");
  await sheet.getByRole("button", { name: "Eliminar pago periódico" }).click();
  await sheet.getByRole("button", { name: "No habrá más cobros" }).click();
  await expect(page.getByRole("heading", { name: "Comparte tus suscripciones" })).toBeVisible();
});

test("registrar cobros pasados y subir el comprobante de cada persona", async ({ page, request }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png`, fullPage: true });
  await register(page, "Manuel");
  await page.getByRole("link", { name: "Periódicos" }).click();
  await page.getByRole("button", { name: "Nuevo pago periódico" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill("Aseo");
  await sheet.getByLabel("Valor de cada cobro").fill("20000");
  await sheet.getByText("Cada semana").click();
  await sheet.getByLabel("Primer cobro").fill(addDays(today(), -20));
  await expect(sheet.getByText(/Se registrarán 3 cobros.*\$ 60\.000 en total/)).toBeVisible();
  await sheet.getByLabel("¿Con quiénes").fill("Laura");
  await shot("periodico-pasado");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  const card = page.getByRole("region", { name: "Aseo" });
  await expect(card.getByText("Cobros anteriores (3)")).toBeVisible();

  const buffer = Buffer.from("%PDF-1.7 transferencia");
  const upload = async () => {
    await sheet.getByLabel("Archivo del comprobante").setInputFiles({ name: "nequi.pdf", mimeType: "application/pdf", buffer });
    await expect(sheet.getByText("nequi.pdf")).toBeVisible();
  };
  await card.getByRole("button", { name: "Subir comprobante de Laura" }).click();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Elige el archivo");
  await upload();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(card.getByText("Pagó $ 10.000")).toBeVisible();
  const href = (await card.getByRole("link", { name: "Ver comprobante de Laura" }).getAttribute("href"))!;
  expect((await (await page.request.get(href)).body()).equals(buffer)).toBe(true);
  expect((await request.get(href)).status()).toBe(404);

  // Adding earlier ones later fills only what is missing.
  await card.getByRole("button", { name: "Editar" }).click();
  await sheet.getByLabel("Agregar cobros anteriores").fill(addDays(today(), -34));
  await expect(sheet.getByText(/Se registrarán 2 cobros/)).toBeVisible();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await card.getByText("Cobros anteriores (5)").click();
  await shot("cobros-anteriores");

  await card.getByRole("link", { name: /Sin comprobantes/ }).first().click();
  await expect(page.getByRole("heading", { name: "Pagos de cada persona" })).toBeVisible();
  await page.getByRole("button", { name: "Subir comprobante de Laura" }).click();
  await upload();
  await expect(sheet.getByRole("switch")).toBeChecked();
  await shot("comprobante");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Pagó $ 10.000")).toBeVisible();
  await shot("cobro");
  await page.getByRole("link", { name: "Aseo" }).first().click();
  await expect(page.getByRole("link", { name: "Pagos de cada persona" })).toHaveCount(5);
  await shot("gastos-periodicos");
  // Of 50.000 that were Laura's part, 10.000 came with a receipt. The advance waits for the next charge.
  await page.getByRole("link", { name: "Resolver" }).click();
  await expect(page.getByText("$ 40.000").first()).toBeVisible();
});
