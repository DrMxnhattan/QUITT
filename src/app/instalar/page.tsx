import Link from "next/link";
import { InstallGuide } from "@/components/install";
import { Welcome } from "@/components/welcome";

export const metadata = { title: "Instalar" };

export default function Page() {
  return (
    <Welcome title="Instala QUITT" text="Queda con su propio ícono y se abre en su propia ventana. Es la misma aplicación y necesita internet. La primera vez puede que tengas que volver a entrar.">
      <InstallGuide />
      <p><Link className="link" href="/">Ir a QUITT</Link></p>
    </Welcome>
  );
}
