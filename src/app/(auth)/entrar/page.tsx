import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthForm mode="entrar" next={typeof next === "string" ? next : undefined} />;
}
