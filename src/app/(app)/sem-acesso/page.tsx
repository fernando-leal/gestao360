import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Acesso não autorizado" };

export default function SemAcessoPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <ShieldX className="size-7" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-foreground">Acesso não autorizado</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Seu perfil não possui permissão para acessar esta área. Se você acredita que isso é um engano, solicite a
          revisão das permissões ao administrador do sistema.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button asChild>
            <Link href="/dashboard">Voltar ao dashboard</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/minha-conta">Minha conta</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
