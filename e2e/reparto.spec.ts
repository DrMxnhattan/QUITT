import { expect, test } from "@playwright/test";
import { register } from "./ayudas";

test("dividir un gasto por partes y por importes", async ({ page, isMobile }, info) => {
  const sheet = page.getByRole("dialog");
  const shot = async (name: string) => {
    await sheet.getByText("¿Quién participó?").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png` });
  };
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Salida");
  await page.getByLabel("Las demás personas").fill("Laura, Andrés");
  await page.getByRole("button", { name: "Crear" }).click();

  await page.getByRole("button", { name: "Agregar gasto" }).click();
  await sheet.getByLabel("Concepto").fill("La Chiqui");
  await sheet.getByLabel("Valor en pesos").fill("88000");
  await expect(sheet.getByRole("button", { name: "A partes iguales" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Por partes" }).click();
  await sheet.getByRole("button", { name: "Agregar una parte a Laura" }).click();
  await expect(sheet.getByText("$ 44.000")).toBeVisible();
  await expect(sheet.getByText("$ 22.000")).toHaveCount(2);
  await shot("por-partes");
  // Without parts, the person does not take part.
  await sheet.getByRole("button", { name: "Quitar una parte a Andrés" }).click();
  await expect(sheet.getByRole("checkbox", { name: "Andrés" })).not.toBeChecked();
  await expect(sheet.getByRole("button", { name: "Quitar una parte a Andrés" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Agregar una parte a Andrés" }).click();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Tu parte $ 22.000")).toBeVisible();
  await expect(page.getByText("Participaron todos. Dividido por partes")).toBeVisible();

  // It opens the same way, and follows a new amount.
  await page.getByRole("button", { name: /La Chiqui/ }).click();
  await expect(sheet.getByRole("button", { name: "Por partes" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByText("2x")).toBeVisible();
  await sheet.getByLabel("Valor en pesos").fill("100000");
  await expect(sheet.getByText("$ 50.000")).toBeVisible();

  // What nobody typed is shared equally.
  await sheet.getByRole("button", { name: "Por importes" }).click();
  await sheet.getByLabel("Valor de Laura").fill("60000");
  await expect(sheet.getByLabel("Valor de Laura")).toHaveValue("60.000");
  await expect(sheet.getByLabel("Valor de Yo")).toHaveAttribute("placeholder", "20.000");
  await shot("por-importes");
  await sheet.getByLabel("Valor de Yo").fill("30000");
  await sheet.getByLabel("Valor de Andrés").fill("5000");
  await expect(sheet.getByRole("status")).toHaveText("Faltan $ 5.000 por repartir.");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Los valores de cada persona suman $ 95.000 y el gasto es de $ 100.000.");
  await sheet.getByLabel("Valor de Andrés").fill("15000");
  await expect(sheet.getByRole("status")).toHaveText("Los valores suman $ 5.000 más que el gasto.");
  await sheet.getByLabel("Valor de Andrés").fill("");
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Tu parte $ 30.000")).toBeVisible();

  if (isMobile) await page.getByRole("button", { name: "Saldos" }).click();
  await expect(page.getByText("+$ 70.000")).toBeVisible();
  await expect(page.getByText("−$ 60.000")).toBeVisible();
  await expect(page.getByText("−$ 10.000")).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Gastos" }).click();

  await page.getByRole("button", { name: /La Chiqui/ }).click();
  await expect(sheet.getByLabel("Valor de Andrés")).toHaveValue("10.000");
  await sheet.getByRole("button", { name: "A partes iguales" }).click();
  await sheet.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Tu parte $ 33.334")).toBeVisible();
  await page.getByRole("link", { name: "Ver quién ha hecho cambios" }).click();
  await expect(page.getByText("Laura ($ 60.000)").first()).toBeVisible();
});
