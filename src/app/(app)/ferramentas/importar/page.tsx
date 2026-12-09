import Link from "next/link";
import { History, ShieldCheck } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ImportarWizard } from "./importar-wizard";

export const metadata = { title: "Importar planilhas" };

export default async function ImportarPage() {
  const user = await requirePermission("importacoes.executar");
  const empresas = user.empresas.map((e) => ({
    id: e.id,
    codigo: e.codigo,
    nomeFantasia: e.nomeFantasia,
  }));
  const modulos = {
    caixa: user.empresas.some((e) => e.modulos?.caixa),
    estoque: user.empresas.some((e) => e.modulos?.estoque),
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Importar planilhas"
        description="Importe controles existentes de livro caixa ou estoque. A planilha é analisada antes de qualquer gravação, com recálculo das regras oficiais e sinalização de inconsistências."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="gap-1"><ShieldCheck className="size-3" /> Revisão obrigatória</Badge>
            {modulos.caixa ? <Badge variant="info">Caixa habilitado</Badge> : null}
            {modulos.estoque ? <Badge variant="info">Estoque habilitado</Badge> : null}
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/ferramentas/importacoes"><History /> Histórico de importações</Link>
          </Button>
        }
      />

      <ImportarWizard empresas={empresas} modulos={modulos} />

      <p className="text-[10px] text-muted-foreground">
        O arquivo original é preservado em armazenamento privado. Cada registro importado guarda origem (arquivo, aba e linha) para auditoria e reversão controlada.
      </p>
    </div>
  );
}
