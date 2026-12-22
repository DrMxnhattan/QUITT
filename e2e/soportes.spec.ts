import { expect, test } from "@playwright/test";
import { register } from "./ayudas";

test("adjuntar, ver y quitar el soporte de un gasto", async ({ page, request }, info) => {
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  await page.getByLabel("Nombre de la cuenta").fill("Comidas");
  await page.getByRole("button", { name: "Crear" }).click();
  await page.getByRole("button", { name: "Agregar gasto" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Concepto").fill("Cena");
  await sheet.getByLabel("Valor en pesos").fill("50000");

  const file = sheet.getByLabel("Archivo de soporte");
  await file.setInputFiles({ name: "grande.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(3 * 1024 * 1024 + 1) });
  await expect(sheet.getByRole("alert")).toHaveText("El archivo pesa más de 3 MB. Usa uno más liviano.");
  await file.setInputFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await expect(sheet.getByRole("alert")).toContainText("Usa una foto");

  // The largest file allowed goes through the whole way.
  const buffer = Buffer.alloc(3 * 1024 * 1024);
  buffer.write("%PDF-1.7");
  await file.setInputFiles({ name: "factura año.pdf", mimeType: "application/pdf", buffer });
  await expect(sheet.getByText("factura año.pdf")).toBeVisible();
  await sheet.getByText("Foto o PDF").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/pantallas/${info.project.name}-soporte.png` });
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();

  const link = page.getByRole("link", { name: "Ver soporte de Cena" });
  await expect(link).toHaveAttribute("target", "_blank");
  await page.screenshot({ path: `test-results/pantallas/${info.project.name}-con-soporte.png` });
  const href = (await link.getAttribute("href"))!;
  const response = await page.request.get(href);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect((await response.body()).equals(buffer)).toBe(true);
  expect((await request.get(href)).status()).toBe(404);

  await page.getByRole("button", { name: /Cena/ }).click();
  await expect(sheet.getByText("factura año.pdf")).toBeVisible();
  await sheet.getByRole("button", { name: "Quitar" }).click();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(link).toHaveCount(0);
});
