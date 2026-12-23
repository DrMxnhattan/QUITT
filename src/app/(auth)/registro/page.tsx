import { AuthForm } from "@/components/auth-form";
import { countries } from "@/lib/countries";
import { today } from "@/lib/dates";

export const metadata = { title: "Registro" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthForm person={{ countries: countries(), today: today() }} next={typeof next === "string" ? next : undefined} />;
}
