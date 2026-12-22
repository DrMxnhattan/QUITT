"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";

export function Nav({ ledgers }: { ledgers: { id: string; name: string }[] }) {
  const path = usePathname();
  const inLedgers = path === "/" || path.startsWith("/cuentas/");
  return (
    <nav className="nav" aria-label="Principal">
      <div className="brand only-wide">Parejo</div>
      <Link className="nav-link" href="/" aria-current={inLedgers ? "page" : undefined}><Icon name="home" />Inicio</Link>
      <Link className="nav-link" href="/mi-cuenta" aria-current={path === "/mi-cuenta" ? "page" : undefined}><Icon name="person" />Mi cuenta</Link>
      {ledgers.length > 0 && <div className="nav-title secondary only-wide">Cuentas</div>}
      {ledgers.map((ledger) => (
        <Link key={ledger.id} className="nav-link only-wide" href={`/cuentas/${ledger.id}`}>{ledger.name}</Link>
      ))}
    </nav>
  );
}
