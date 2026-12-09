import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { requireUser, hasAnyPermission } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { getSettings } from "@/lib/settings";
import { carregarGridCaixa } from "@/lib/services/caixa";
import { isDateISO, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { CaixaWorkspace } from "./caixa-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { History } from "lucide-react";

export const metadata = { title: "Lançamento diário de caixa" };

export default async function CaixaLancamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; empresa?: string; situacao?: string }>;
}) {
  const user = await requireUser();
  if (!hasAnyPermission(user, ["caixa.ver", "caixa.lancar"])) redirect("/sem-acesso");
  const params = await searchParams;
  const data = isDateISO(params.data) ? params.data : todayISO();
  const settings = await getSettings();
  const [rows, draftRows] = await Promise.all([
    carregarGridCaixa(user, data, null),
    (async () => {
      const { db } = await getDb();
      return db
        .select()
        .from(schema.rascunhos)
        .where(
          and(
            eq(schema.rascunhos.usuarioId, user.id),
            eq(schema.rascunhos.escopo, "caixa"),
            eq(schema.rascunhos.chave, data),
          ),
        )
        .limit(1);
    })(),
  ]);

  const podeLancar = hasAnyPermission(user, ["caixa.lancar"]);
  const podeEditar = hasAnyPermission(user, ["caixa.editar"]);
  const podeDetalhes = hasAnyPermission(user, ["caixa.editar", "caixa.lancar"]);
  const draft = (draftRows[0]?.dados ?? null) as Record<string, Record<string, unknown>> | null;

  const rowsSerializadas = rows.map((r) => ({
    empresaId: r.empresaId,
    codigo: r.codigo,
    nomeFantasia: r.nomeFantasia,
    ativo: r.ativo,
    registro: r.registro
      ? {
          id: r.registro.id,
          saldoInicial: r.registro.saldoInicial,
          vendas: r.registro.vendas,
          recebimentos: r.registro.recebimentos,
          repasses: r.registro.repasses,
          despesas: r.registro.despesas,
          saldoFinal: r.registro.saldoFinal,
          declarado: r.registro.declarado,
          diferenca: r.registro.diferenca,
          resultado: r.registro.resultado,
          situacaoOperacional: r.registro.situacaoOperacional,
          origemInfo: r.registro.origemInfo,
          observacoes: r.registro.observacoes,
          versao: r.registro.versao,
          fechamentoId: r.registro.fechamentoId,
        }
      : null,
  }));

  return (
    <div>
      <PageHeader
        title="Lançamento diário do livro caixa"
        description="Preencha todas as empresas em uma única tela. Os campos calculados são protegidos pelo servidor e atualizados em tempo real."
        badge={<Badge variant="outline" className="font-normal">Preenchimento em massa</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/caixa/historico?empresa=${user.empresaSelecionadaId ?? ""}&de=${data}&ate=${data}`}>
                <History /> Histórico
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/caixa/conferencia?data=${data}`}>Conferência de caixa</Link>
            </Button>
          </>
        }
      />
      <CaixaWorkspace
        data={data}
        rows={rowsSerializadas}
        draft={draft}
        podeLancar={podeLancar}
        podeEditar={podeEditar}
        podeDetalhes={podeDetalhes}
        empresaContexto={user.empresaSelecionadaId}
        obrigatorios={settings["caixa.campos_obrigatorios"]}
        ausentesComoZero={settings["caixa.ausentes_como_zero"]}
        situacaoInicial={params.situacao}
      />
    </div>
  );
}
