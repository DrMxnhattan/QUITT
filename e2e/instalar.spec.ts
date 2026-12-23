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
  const button = page.getByRole("button", { name: "Instalar QUITT" });
  await expect(button).toBeVisible();
  await shot("instalar");

  // Chrome's offer, which it does not make in tests, arrives after the tap.
  const offer = (outcome: string) => page.evaluate((answer) => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => { document.title = answer; return { outcome: answer }; } });
    window.dispatchEvent(event);
  }, outcome);
  await button.click();
  await offer("dismissed");
  await expect(page).toHaveTitle("dismissed");
  await page.getByRole("button", { name: "Volver a intentar" }).click();
  await expect(button).toBeVisible();
  await page.waitForLoadState("networkidle");
  await offer("accepted");
  await button.click();
  await expect(page.getByRole("button", { name: "Instalando…" })).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByText("QUITT ya está instalada en este dispositivo.")).toBeVisible();

  // Without an offer, the steps by hand.
  await page.reload();
  await button.click();
  await expect(page.getByText(isMobile ? "Toca los tres puntos" : "Haz clic en el ícono de instalar")).toBeVisible({ timeout: 8000 });

  await page.goto("/");
  await page.getByRole("button", { name: "Ahora no" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Haz tu primer quitt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Instala QUITT" })).toHaveCount(0);
});

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const WEBVIEW = "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/145.0.0.0 Mobile Safari/537.36";
for (const { name, userAgent, step, button, href } of [
  { name: "iphone", userAgent: `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, step: "Agregar a inicio" },
  { name: "iphone-instagram", userAgent: `${IPHONE} Mobile/15E148 Instagram 400.0.0.0`, step: "Abrir en el navegador", button: "Abrir en Safari", href: /^x-safari-http/ },
  { name: "android-whatsapp", userAgent: WEBVIEW, step: "Abrir en el navegador", button: "Abrir en Chrome", href: /^intent:\/\/.*com\.android\.chrome/ },
]) {
  test(`instalar desde ${name}`, async ({ browser, isMobile }, info) => {
    test.skip(!isMobile, "Solo en teléfono.");
    const context = await browser.newContext({ ...info.project.use, userAgent });
    const page = await context.newPage();
    await page.goto("/instalar");
    await expect(page.getByRole("listitem").filter({ hasText: step })).toBeVisible();
    await expect(page.getByRole("button", { name: "Instalar QUITT" })).toHaveCount(0);
    await expect(page.getByLabel("Enlace para instalar")).toHaveValue(/\/instalar$/);
    if (button) await expect(page.getByRole("link", { name: button })).toHaveAttribute("href", href!);
    await page.screenshot({ path: `test-results/pantallas/instalar-${name}.png` });
    await context.close();
  });
}
