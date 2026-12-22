import { AuthForm } from "@/components/auth-form";
import { canSendMail } from "@/server/mail";

export const metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthForm mode="entrar" canReset={canSendMail()} next={typeof next === "string" ? next : undefined} />;
}
