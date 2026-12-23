import { expect, test } from "@playwright/test";
import { addExpense, fillRegistration, register } from "./ayudas";

test("agrupar quitts, invitar por enlace y resolver el grupo", async ({ page, isMobile, browser }, info) => {
  const shot = (p: typeof page, name: string) => p.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png`, fullPage: true });
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo grupo" }).click();
  await page.getByRole("dialog").getByLabel("Nombre").fill("Viaje a Cartagena");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Este grupo todavía no tiene quitts")).toBeVisible();
  const groupUrl = page.url();

  for (const [name, people, title, amount, payer] of [
    ["Hotel", "Laura, Andrés", "Habitación", "300000", "Laura"],
    ["Comidas", "Laura, Andrés", "Cena", "120000", "Yo"],
  ] as const) {
    await page.goto(groupUrl);
    await page.getByRole("button", { name: "Agregar quitt" }).click();
    await page.getByLabel("Nombre del quitt").fill(name);
    // The people of the first one are already chosen in the second.
    if (name === "Hotel") await page.getByLabel("Las demás personas").fill(people);
    else for (const person of people.split(", ")) await expect(page.getByRole("checkbox", { name: person })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Viaje a Cartagena" })).toBeChecked();
    await page.getByRole("button", { name: "Crear" }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await addExpense(page, title, amount, payer);
  }

  // Laura joins from the link of one ledger and saves how to be paid.
  if (isMobile) await page.getByRole("button", { name: "Personas" }).click();
  // Without permission to share or copy, the link itself appears.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });
  await page.getByRole("button", { name: "Invitar con un enlace" }).click();
  const link = await page.getByLabel("Copia este enlace").inputValue();
  const laura = await (await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL })).newPage();
  await laura.goto(link);
  await expect(laura.getByText("Manuel te invitó a")).toBeVisible();
  await expect(laura.getByText("Andrés")).toHaveCount(0);
  await laura.getByRole("link", { name: "Crear mi usuario" }).click();
  await fillRegistration(laura, "Laura");
  await laura.getByRole("link", { name: "Ahora no" }).click();
  await expect(laura.getByRole("radio", { name: /Manuel/ })).toBeDisabled();
  await expect(laura.getByRole("radio", { name: "Laura" })).toBeChecked();
  await shot(laura, "invitacion");
  await laura.getByRole("button", { name: "Entrar como Laura" }).click();
  await expect(laura).toHaveURL(/\/cuentas\//);
  await laura.goto(link);
  await expect(laura).toHaveURL(/\/cuentas\//);

  await laura.getByRole("link", { name: "Mi cuenta" }).click();
  await laura.getByRole("button", { name: "Agregar opción de pago" }).click();
  await laura.getByLabel("Dato para pagarte").fill("@laura.ejemplo");
  await laura.getByRole("button", { name: "Guardar" }).click();
  await expect(laura.getByText("Preferida")).toBeVisible();
  await laura.getByRole("button", { name: "Agregar opción de pago" }).click();
  await laura.getByRole("radio", { name: "Efectivo" }).check({ force: true });
  await laura.getByRole("button", { name: "Guardar" }).click();
  await expect(laura.getByRole("button", { name: "Preferir" })).toBeVisible();
  await shot(laura, "opciones-de-pago");

  // Hotel: Laura +200.000. Comidas: Manuel +80.000. Together: Manuel -20.000, Laura +160.000, Andrés -140.000.
  await page.goto(groupUrl);
  await expect(page.getByText("Juntas se resuelven con 2 transferencias, en vez de 4 por separado.")).toBeVisible();
  await shot(page, "grupo");
  await laura.goto(groupUrl);
  await expect(laura.getByText("+$ 160.000")).toBeVisible();
  await laura.getByRole("link", { name: "Resolver grupo" }).click();
  await expect(laura.getByText("@laura.ejemplo")).toHaveCount(0);

  await page.getByRole("link", { name: "Resolver grupo" }).click();
  await expect(page.getByText("Le pagas a Laura")).toBeVisible();
  await expect(page.getByText("@laura.ejemplo")).toBeVisible();
  await shot(page, "resolver-grupo");
  await page.getByRole("button", { name: "Ya pagué" }).click();
  await expect(page.getByRole("button", { name: "Deshacer" })).toBeVisible();
  await page.getByRole("button", { name: "Marcar como pagada" }).click();
  await expect(page.getByText("El grupo y todos sus quitts están resueltos.")).toBeVisible();
  await shot(page, "grupo-resuelto");
  await page.goto(groupUrl);
  await expect(page.getByText("En cero", { exact: true })).toHaveCount(2);
  await page.getByRole("link", { name: "QUITT", exact: true }).first().click();
  await expect(page.getByText("Estás en cero")).toBeVisible();
  await shot(page, "inicio-grupos");
  await laura.context().close();
});

test("mover un quitt a un grupo", async ({ page }) => {
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo grupo" }).click();
  await page.getByRole("dialog").getByLabel("Nombre").fill("Apartamento");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "Apartamento" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Servicios");
  await page.getByRole("button", { name: "Crear" }).click();
  await page.getByRole("button", { name: "Editar quitt" }).click();
  await page.getByRole("radio", { name: "Apartamento" }).check({ force: true });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("main").getByRole("link", { name: "Apartamento" }).click();
  await expect(page.getByRole("link", { name: /Servicios/ })).toBeVisible();
});

test("compartir un grupo completo y quitar a alguien de un solo quitt", async ({ page, isMobile, browser }, info) => {
  const shot = (p: typeof page, name: string) => p.screenshot({ path: `test-results/pantallas/${info.project.name}-${name}.png`, fullPage: true });
  await register(page, "Manuel");
  await page.getByRole("button", { name: "Nuevo grupo" }).click();
  await page.getByRole("dialog").getByLabel("Nombre").fill("Viaje a Cartagena");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "Viaje a Cartagena" })).toBeVisible();
  const groupUrl = page.url();
  for (const name of ["Andrés", "Camila", "Error"]) {
    await page.getByRole("button", { name: "Agregar persona" }).click();
    await page.getByRole("dialog").getByLabel("Nombre").fill(name);
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await page.getByRole("button", { name: "Quitar a Error del grupo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByRole("button", { name: "Quitar a Error del grupo" })).toHaveCount(0);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });
  await page.getByRole("button", { name: "Invitar con un enlace" }).click();
  const link = await page.getByLabel("Copia este enlace").inputValue();
  const laura = await (await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL })).newPage();
  await register(laura, "Laura");
  await laura.goto(link);
  await expect(laura.getByRole("heading", { name: "Viaje a Cartagena" })).toBeVisible();
  await laura.getByLabel("¿No estás?").fill("Laura");
  await laura.getByRole("button", { name: "Entrar como Laura" }).click();
  await expect(laura).toHaveURL(groupUrl);

  await page.reload();
  await expect(page.getByText("Con usuario")).toBeVisible();
  await shot(page, "grupo-participantes");
  await page.getByRole("button", { name: "Agregar quitt" }).click();
  await page.getByLabel("Nombre del quitt").fill("Buceo");
  await expect(page.getByRole("checkbox", { name: "Laura" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Camila" }).uncheck();
  await shot(page, "quitt-en-grupo");
  await page.getByRole("button", { name: "Crear" }).click();
  await expect(page.getByRole("heading", { name: "Buceo", exact: true })).toBeVisible();
  await expect(page.getByText("3 personas")).toBeVisible();

  if (isMobile) await page.getByRole("button", { name: "Personas" }).click();
  await page.getByRole("button", { name: /Andrés/ }).click();
  await page.getByRole("button", { name: "Quitar del quitt" }).click();
  await page.getByRole("button", { name: "Seguirá en el grupo" }).click();
  await expect(page.getByText("2 personas")).toBeVisible();
  await page.getByRole("button", { name: "Agregar persona" }).click();
  await page.getByRole("radio", { name: "Camila" }).check({ force: true });
  await shot(page, "agregar-del-grupo");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("3 personas")).toBeVisible();

  await page.goto(groupUrl);
  await expect(page.getByText("Manuel, Laura, Camila y Andrés")).toBeVisible();
  await laura.goto(groupUrl);
  await laura.getByRole("link", { name: /Buceo/ }).click();
  await expect(laura.getByRole("button", { name: "Agregar gasto" })).toBeVisible();
  await laura.context().close();
});
