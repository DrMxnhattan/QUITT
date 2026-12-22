"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";

type Entry = { id: string; name: string };

export function Nav({ groups, ledgers, notices }: { groups: Entry[]; ledgers: Entry[]; notices: number }) {
  const path = usePathname();
  const inLedgers = path === "/" || path.startsWith("/cuentas/") || path.startsWith("/grupos/");
  return (
    <nav className="nav" aria-label="Principal">
      <div className="brand only-wide">QUITT</div>
      <Link className="nav-link" href="/" aria-current={inLedgers ? "page" : undefined}><Icon name="home" />Inicio</Link>
      <Link className="nav-link" href="/periodicos" aria-current={path === "/periodicos" ? "page" : undefined}>
        <Icon name="repeat" />Periódicos
        {notices > 0 && <span className="badge"><span aria-hidden="true">{notices}</span><span className="hidden">, {notices === 1 ? "1 aviso" : `${notices} avisos`}</span></span>}
      </Link>
      <Link className="nav-link" href="/mi-cuenta" aria-current={path === "/mi-cuenta" ? "page" : undefined}><Icon name="person" />Mi cuenta</Link>
      {groups.length > 0 && <div className="nav-title secondary only-wide">Grupos</div>}
      {groups.map((group) => (
        <Link key={group.id} className="nav-link only-wide" href={`/grupos/${group.id}`}>{group.name}</Link>
      ))}
      {ledgers.length > 0 && <div className="nav-title secondary only-wide">Cuentas</div>}
      {ledgers.map((ledger) => (
        <Link key={ledger.id} className="nav-link only-wide" href={`/cuentas/${ledger.id}`}>{ledger.name}</Link>
      ))}
    </nav>
  );
}
