import { headers } from "next/headers";
import Link from "next/link";
import { InstallGuide } from "@/components/install";
import { Welcome } from "@/components/welcome";

const description = "Ábrelo en tu teléfono o computador para tener QUITT como una app.";
export const metadata = { title: "Instalar", description, openGraph: { title: "Instala QUITT", description } };

/** The link to share: it shows only what works where it is opened. */
export default async function Page() {
  return (
    <Welcome title="Instala QUITT" text="Queda con su propio ícono y se abre en su propia ventana. Necesita internet, y la primera vez puede que tengas que volver a entrar.">
      <InstallGuide userAgent={(await headers()).get("user-agent") ?? ""} />
      <p><Link className="link" href="/">Seguir en el navegador</Link></p>
    </Welcome>
  );
}
