import { expect, test } from "@playwright/test";
import { fillRegistration, register } from "./ayudas";

test("adjuntar, ver y quitar el soporte de un gasto", async ({ page, request, browser, isMobile }, info) => {
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Comidas");
  await page.getByLabel("Las demás personas").fill("Laura");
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

  // Somebody else who takes part also opens it while editing the expense.
  if (isMobile) await page.getByRole("button", { name: "Personas" }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });
  await page.getByRole("button", { name: "Invitar con un enlace" }).click();
  const invitation = await page.getByLabel("Copia este enlace").inputValue();
  const laura = await (await browser.newContext({ ...info.project.use })).newPage();
  await laura.goto(invitation);
  await laura.getByRole("link", { name: "Crear mi usuario" }).click();
  await fillRegistration(laura, "Laura");
  await laura.getByRole("link", { name: "Ahora no" }).click();
  await laura.getByRole("button", { name: "Entrar como Laura" }).click();
  await laura.getByRole("button", { name: /Cena/ }).click();
  const inside = laura.getByRole("dialog").getByRole("link", { name: "Ver soporte" });
  await expect(inside).toHaveAttribute("target", "_blank");
  await inside.scrollIntoViewIfNeeded();
  await laura.screenshot({ path: `test-results/pantallas/${info.project.name}-soporte-editar.png` });
  expect((await (await laura.request.get((await inside.getAttribute("href"))!)).body()).equals(buffer)).toBe(true);

  if (isMobile) await page.getByRole("button", { name: "Gastos" }).click();
  await page.getByRole("button", { name: /Cena/ }).click();
  await expect(sheet.getByText("factura año.pdf")).toBeVisible();
  await sheet.getByRole("button", { name: "Quitar" }).click();
  await expect(sheet.getByRole("link", { name: "Ver soporte" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(link).toHaveCount(0);
});
