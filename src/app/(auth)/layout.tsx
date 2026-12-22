import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { currentUser } from "@/server/session";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  if (await currentUser()) redirect("/");
  return children;
}
