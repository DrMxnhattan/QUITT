import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Registro" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthForm mode="registro" next={typeof next === "string" ? next : undefined} />;
}
