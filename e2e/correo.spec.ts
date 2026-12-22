import { expect, test } from "@playwright/test";
import { fillRegistration, newEmail } from "./ayudas";

test.use({ baseURL: "http://localhost:3211" });

async function linkFor(email: string, subject: string): Promise<string> {
  let link: string | undefined;
  await expect.poll(async () => {
    const mails = (await (await fetch(`http://localhost:3212/?para=${encodeURIComponent(email)}`)).json()) as { subject: string; textContent: string }[];
    link = mails.findLast((mail) => mail.subject === subject)?.textContent.match(/http:\S+/)?.[0];
    return link;
  }).toBeTruthy();
  return link!;
}

test("confirmar el correo y recuperar la contraseña", async ({ page, browser }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png` });
  const email = newEmail();
  await page.goto("/registro");
  await fillRegistration(page, "Manuel", email);
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
  await shot("verificar");
  await page.goto("/periodicos");
  await expect(page).toHaveURL(/verificar/);
  await page.getByRole("button", { name: "Enviar otra vez" }).click();
  await expect(page.getByRole("status")).toHaveText("Listo, te enviamos otro correo.");

  // In another browser, the link asks for the password first.
  const link = await linkFor(email, "Confirma tu correo");
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByRole("link", { name: "Entrar" }).click();
  await other.getByLabel("Correo").fill(email);
  await other.getByLabel("Contraseña").fill("clave-larga-1");
  await other.getByRole("button", { name: "Entrar" }).click();
  await expect(other.getByRole("button", { name: "Confirmar mi correo" })).toBeVisible();

  await page.goto(link);
  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(page.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Este enlace ya no sirve" })).toBeVisible();

  await other.goto("/mi-cuenta");
  await other.getByRole("button", { name: "Cerrar sesión" }).click();
  await other.getByRole("link", { name: "Olvidé mi contraseña" }).click();
  await expect(other.getByRole("heading", { name: "Recupera tu contraseña" })).toBeVisible();
  await other.getByLabel("Correo").fill(email);
  await other.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(other.getByRole("status")).toContainText("Si hay un usuario con ese correo");
  await other.goto(await linkFor(email, "Cambia tu contraseña"));
  await other.getByLabel("Contraseña nueva").fill("clave-nueva-2");
  await other.screenshot({ path: `test-results/pantallas/${info.project.name}-restablecer.png` });
  await other.getByRole("button", { name: "Guardar y entrar" }).click();
  await expect(other.getByRole("heading", { name: "QUITT", exact: true })).toBeVisible();

  // The first browser had a session with the old password.
  await page.goto("/");
  await expect(page).toHaveURL(/entrar/);
  await other.context().close();
});

test("volver a la invitación después de confirmar el correo", async ({ page, browser, isMobile }) => {
  const enter = async (p: typeof page, name: string) => {
    const email = newEmail();
    await fillRegistration(p, name, email);
    await p.goto(await linkFor(email, "Confirma tu correo"));
    await p.getByRole("button", { name: "Confirmar mi correo" }).click();
  };
  await page.goto("/registro");
  await enter(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Comidas");
  await page.getByLabel("Las demás personas").fill("Laura");
  await page.getByRole("button", { name: "Crear" }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  if (isMobile) await page.getByRole("button", { name: "Personas" }).click();
  await page.getByRole("button", { name: "Invitar con un enlace" }).click();
  const invitation = await page.getByLabel("Copia este enlace").inputValue();

  const laura = await (await browser.newContext()).newPage();
  await laura.goto(invitation);
  await laura.getByRole("link", { name: "Crear mi usuario" }).click();
  await enter(laura, "Laura");
  await laura.getByRole("button", { name: "Entrar como Laura" }).click();
  await expect(laura.getByRole("heading", { name: "Comidas" })).toBeVisible();
  await laura.context().close();

  if (isMobile) await page.getByRole("button", { name: "Gastos" }).click();
  await page.getByRole("link", { name: "Ver quién ha hecho cambios" }).click();
  await expect(page.getByText("entró con el enlace de invitación como Laura")).toBeVisible();
});
