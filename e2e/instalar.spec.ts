import { expect, test } from "@playwright/test";
import { register } from "./ayudas";

test("instalar la app", async ({ page, isMobile }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png` });
  await register(page, "Manuel");
  await expect(page.getByRole("heading", { name: "Instala QUITT" })).toBeVisible();
  await shot("instalar-aviso");

  // Chrome itself says whether something is missing.
  const chrome = await page.context().newCDPSession(page);
  const { installabilityErrors } = await chrome.send("Page.getInstallabilityErrors");
  // Tests run in a private window, which cannot install anything.
  expect(installabilityErrors.filter((e) => e.errorId !== "in-incognito")).toEqual([]);

  await page.getByRole("link", { name: "Ver cómo" }).click();
  await expect(page.getByText(isMobile ? "Toca los tres puntos" : "Haz clic en el ícono de instalar")).toBeVisible();
  await expect(page.getByText("Baja por la lista")).toBeHidden();
  await page.getByText("iPhone o iPad").click();
  await expect(page.getByText("Baja por la lista")).toBeVisible();
  await shot("instalar");

  // Chrome's offer, which it does not make in tests.
  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => { document.title = "ofrecida"; } });
    window.dispatchEvent(offer);
  });
  await page.getByRole("button", { name: "Instalar QUITT" }).click();
  await expect(page).toHaveTitle("ofrecida");
  await expect(page.getByRole("button", { name: "Instalar QUITT" })).toHaveCount(0);

  await page.goto("/");
  await page.getByRole("button", { name: "Ahora no" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Haz tu primer quitt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Instala QUITT" })).toHaveCount(0);
});
