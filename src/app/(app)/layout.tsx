import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { myGroups, myLedgers, myNotices } from "@/server/queries";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [groups, ledgers] = [await myGroups(), await myLedgers()];
  return (
    <div className="app">
      <Nav notices={(await myNotices()).length} groups={groups.map(({ id, name }) => ({ id, name }))} ledgers={ledgers.filter((l) => !l.groupId).map(({ id, name }) => ({ id, name }))} />
      <main className="main">{children}</main>
    </div>
  );
}
