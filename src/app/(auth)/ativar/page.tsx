import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";
import { PasswordForm } from "@/components/auth/password-form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Ativar acesso" };

export default async function AtivarPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const user = await getAuthUser();
  if (user) redirect("/dashboard");
  const { token } = await searchParams;
  if (!token) {
    return (
      <div>
        <h1 className="text-xl font-semibold text-foreground">Convite inválido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O link de convite está incompleto ou expirou. Solicite um novo convite ao administrador do sistema.
        </p>
        <Button asChild className="mt-5 w-full">
          <Link href="/login">Ir para o login</Link>
        </Button>
      </div>
    );
  }
  return <PasswordForm token={token} modo="ativar" />;
}
