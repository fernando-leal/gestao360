import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Upload } from "lucide-react";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ImportacoesClient, type ImportacaoLinha } from "./importacoes-client";

export const metadata = { title: "Histórico de importações" };

export default async function ImportacoesPage() {
  const user = await requirePermission("importacoes.ver");
  const { db } = await getDb();
  const rows = await db
    .select({
      id: schema.importacoes.id,
      tipo: schema.importacoes.tipo,
      arquivoNome: schema.importacoes.arquivoNome,
      status: schema.importacoes.status,
      totalLinhas: schema.importacoes.totalLinhas,
      importados: schema.importacoes.importados,
      ignorados: schema.importacoes.ignorados,
      erros: schema.importacoes.erros,
      resumo: schema.importacoes.resumo,
      criadoEm: schema.importacoes.criadoEm,
      concluidoEm: schema.importacoes.concluidoEm,
      revertidoEm: schema.importacoes.revertidoEm,
      usuario: schema.usuarios.nome,
    })
    .from(schema.importacoes)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.importacoes.usuarioId))
    .where(user.isAdmin ? undefined : eq(schema.importacoes.usuarioId, user.id))
    .orderBy(desc(schema.importacoes.criadoEm))
    .limit(300);

  const linhas: ImportacaoLinha[] = rows.map((r) => {
    const resumo = (r.resumo ?? {}) as Record<string, unknown>;
    const avisos = Array.isArray(resumo.avisosGlobais) ? (resumo.avisosGlobais as string[]) : [];
    return {
      id: r.id,
      tipo: r.tipo,
      arquivoNome: r.arquivoNome,
      status: r.status,
      totalLinhas: r.totalLinhas,
      importados: r.importados,
      ignorados: r.ignorados,
      erros: r.erros,
      usuario: r.usuario ?? null,
      criadoEm: r.criadoEm.toISOString(),
      concluidoEm: r.concluidoEm ? r.concluidoEm.toISOString() : null,
      revertidoEm: r.revertidoEm ? r.revertidoEm.toISOString() : null,
      avisos,
    };
  });

  const totalImportados = linhas.reduce((acc, l) => acc + l.importados, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Histórico de importações"
        description="Lotes de importação analisados e concluídos, com origem, totais e reversão controlada. Cada linha importada preserva arquivo, aba e linha de origem."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{linhas.length} lote(s)</Badge>
            <Badge variant="success">{totalImportados} registro(s) importado(s)</Badge>
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/ferramentas/importar"><Upload /> Importar planilha</Link>
          </Button>
        }
      />

      <ImportacoesClient linhas={linhas} podeReverter={hasPermission(user, "importacoes.reverter")} />

      <p className="text-[10px] text-muted-foreground">
        A reversão só é permitida para lotes concluídos e mediante justificativa. Registros alterados após a importação são preservados para não perder trabalho posterior.
      </p>
    </div>
  );
}
