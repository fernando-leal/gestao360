import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";
import { PasswordForm } from "@/components/auth/password-form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Redefinir senha" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const user = await getAuthUser();
  if (user) redirect("/dashboard");
  const { token } = await searchParams;
  if (!token) {
    return (
      <div>
        <h1 className="text-xl font-semibold text-foreground">Link inválido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Este link de recuperação está incompleto ou expirou. Solicite um novo link para continuar.
        </p>
        <Button asChild className="mt-5 w-full">
          <Link href="/esqueci-senha">Solicitar novo link</Link>
        </Button>
      </div>
    );
  }
  return <PasswordForm token={token} modo="redefinir" />;
}
