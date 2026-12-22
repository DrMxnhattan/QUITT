import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { myLedgers } from "@/server/queries";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ledgers = await myLedgers();
  return (
    <div className="app">
      <Nav ledgers={ledgers.map(({ id, name }) => ({ id, name }))} />
      <main className="main">{children}</main>
    </div>
  );
}
