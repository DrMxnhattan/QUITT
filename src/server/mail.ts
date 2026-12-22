import "server-only";

type Config = { apiKey: string; from: string; site: string; api: string };

/** Sending needs an account with Brevo. Without it, the application works but asks nobody to confirm their email. */
function config(): Config | null {
  const { BREVO_API_KEY: apiKey, EMAIL_FROM: from, APP_URL, RAILWAY_PUBLIC_DOMAIN: domain, EMAIL_API_URL } = process.env;
  // Never taken from the request: whoever makes it could choose where the links of an email lead.
  const site = APP_URL ?? (domain && `https://${domain}`);
  return apiKey && from && site ? { apiKey, from, site: site.replace(/\/$/, ""), api: EMAIL_API_URL ?? "https://api.brevo.com/v3/smtp/email" } : null;
}

export const canSendMail = () => config() !== null;

export type Mail = { to: { name: string; email: string }; subject: string; text: string; button: string; path: string; note: string };

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendMail({ to, subject, text, button, path, note }: Mail): Promise<void> {
  const settings = config();
  if (!settings) throw new Error("Email is not set up");
  const link = settings.site + path;
  const htmlContent = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f2f2f7;color:#111114;font:17px/1.4 -apple-system,'Segoe UI',Roboto,sans-serif">
<div style="max-width:440px;margin:0 auto;padding:24px;background:#fff;border-radius:14px">
<h1 style="margin:0 0 12px;font-size:24px">${escape(subject)}</h1>
<p>Hola, ${escape(to.name)}. ${escape(text)}</p>
<p><a href="${escape(link)}" style="display:inline-block;padding:13px 18px;border-radius:12px;background:#0a6e4d;color:#fff;font-weight:600;text-decoration:none">${escape(button)}</a></p>
<p style="font-size:15px;color:#5c5c63">${escape(note)}</p>
</div></body></html>`;
  const response = await fetch(settings.api, {
    method: "POST",
    headers: { "api-key": settings.apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "QUITT", email: settings.from }, to: [to], subject, htmlContent,
      textContent: `Hola, ${to.name}. ${text}\n\n${button}: ${link}\n\n${note}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Brevo answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
