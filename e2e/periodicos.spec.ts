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
  await sheet.getByLabel("Próximo cobro").fill(addDays(today(), 2));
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
  await shot("avisos");
  await page.getByRole("link", { name: /Periódicos/ }).click();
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
  await expect(page.getByText("Laura le pagó a Manuel")).toBeVisible();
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
  await sheet.getByLabel("Próximo cobro").fill(addDays(today(), 20));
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
