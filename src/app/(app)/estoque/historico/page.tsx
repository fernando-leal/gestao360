import Link from "next/link";
import { and, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { formatQuantity } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Histórico de estoque" };

const SITUACOES = ["ok", "divergente", "pendente"] as const;

export default async function EstoqueHistoricoPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; de?: string; ate?: string; situacao?: string; pagina?: string }>;
}) {
  const user = await requirePermission("estoque.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -30);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);
  const situacao = SITUACOES.includes((params.situacao ?? "") as (typeof SITUACOES)[number]) ? (params.situacao as (typeof SITUACOES)[number]) : null;
  const page = Math.max(1, Number(params.pagina) || 1);
  const pageSize = 100;

  const { db } = await getDb();
  const filtro = ids.length
    ? and(
        inArray(schema.conferenciasEstoque.empresaId, ids),
        gte(schema.conferenciasEstoque.data, de),
        lte(schema.conferenciasEstoque.data, ate),
        situacao ? eq(schema.conferenciasEstoque.situacao, situacao) : undefined,
      )
    : sql`false`;

  const [totais, rows] = await Promise.all([
    db
      .select({
        total: count(),
        divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
        ok: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'ok')::int`,
        pendentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'pendente')::int`,
      })
      .from(schema.conferenciasEstoque)
      .where(filtro),
    ids.length
      ? db
          .select({
            id: schema.conferenciasEstoque.id,
            data: schema.conferenciasEstoque.data,
            empresaId: schema.empresas.id,
            codigo: schema.empresas.codigo,
            nomeFantasia: schema.empresas.nomeFantasia,
            produto: schema.produtos.nome,
            unidade: schema.conferenciasEstoque.unidade,
            casas: schema.produtos.casasDecimais,
            fisico: schema.conferenciasEstoque.estoqueFisico,
            sistema: schema.conferenciasEstoque.estoqueSistema,
            diferenca: schema.conferenciasEstoque.diferenca,
            situacao: schema.conferenciasEstoque.situacao,
            versao: schema.conferenciasEstoque.versao,
          })
          .from(schema.conferenciasEstoque)
          .innerJoin(schema.empresas, eq(schema.empresas.id, schema.conferenciasEstoque.empresaId))
          .innerJoin(schema.produtos, eq(schema.produtos.id, schema.conferenciasEstoque.produtoId))
          .where(filtro)
          .orderBy(desc(schema.conferenciasEstoque.data), schema.empresas.codigo, schema.produtos.nome)
          .limit(pageSize)
          .offset((page - 1) * pageSize)
      : [],
  ]);

  const resumo = totais[0];
  const paginas = Math.max(1, Math.ceil((resumo?.total ?? 0) / pageSize));

  function qs(extra: Record<string, string>) {
    const sp = new URLSearchParams({
      de,
      ate,
      ...(params.empresa ? { empresa: params.empresa } : {}),
      ...(params.situacao ? { situacao: params.situacao } : {}),
      ...extra,
    });
    return `/estoque/historico?${sp.toString()}`;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Histórico de estoque"
        description="Consulta das conferências de estoque por empresa, produto e período, com versão e classificação de cada registro."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{resumo?.total ?? 0} conferência(s)</Badge>
            <Badge variant="success">{resumo?.ok ?? 0} OK</Badge>
            <Badge variant="danger">{resumo?.divergentes ?? 0} divergente(s)</Badge>
            <Badge variant="warning">{resumo?.pendentes ?? 0} pendente(s)</Badge>
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/relatorios/estoque?de=${de}&ate=${ate}`}>Gerar relatório</Link>
          </Button>
        }
      />

      <Card className="p-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Empresa</label>
            <select name="empresa" defaultValue={params.empresa ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todas</option>
              {user.empresas.map((e) => <option key={e.id} value={e.id}>{e.codigo} · {e.nomeFantasia}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">De</label>
            <input type="date" name="de" defaultValue={de} className="h-8 rounded-lg border border-border bg-input px-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Até</label>
            <input type="date" name="ate" defaultValue={ate} className="h-8 rounded-lg border border-border bg-input px-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Situação</label>
            <select name="situacao" defaultValue={params.situacao ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todas</option>
              <option value="ok">OK</option>
              <option value="divergente">Divergente</option>
              <option value="pendente">Pendente</option>
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline">Filtrar</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Data</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-left font-semibold">Produto</th>
                <th className="px-3 py-2 text-center font-semibold">Un.</th>
                <th className="px-3 py-2 text-right font-semibold">Físico</th>
                <th className="px-3 py-2 text-right font-semibold">Sistema</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-center font-semibold">Versão</th>
                <th className="px-3 py-2 text-right font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState title="Nenhuma conferência encontrada" description="Ajuste os filtros de período, empresa ou situação." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(r.data)}</td>
                    <td className="px-3 py-2"><Link href={`/empresas/${r.empresaId}`} className="font-medium hover:text-primary">{r.codigo} · {r.nomeFantasia}</Link></td>
                    <td className="px-3 py-2">{r.produto}</td>
                    <td className="px-3 py-2 text-center"><Badge variant="outline">{r.unidade}</Badge></td>
                    <td className="px-3 py-2 text-right tabular">{formatQuantity(r.fisico, r.casas)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatQuantity(r.sistema, r.casas)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${r.situacao === "divergente" ? (Number(r.diferenca) < 0 ? "text-danger" : "text-warning") : ""}`}>
                      {r.diferenca === null ? "—" : `${Number(r.diferenca) > 0 ? "+" : ""}${formatQuantity(r.diferenca, r.casas)}`}
                    </td>
                    <td className="px-3 py-2"><StatusBadge value={r.situacao} /></td>
                    <td className="px-3 py-2 text-center tabular text-muted-foreground">{r.versao}</td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/estoque/conferencia?data=${r.data}&empresa=${r.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Abrir</Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          <span>Página {page} de {paginas} · {resumo?.total ?? 0} registro(s)</span>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="sm" className={page <= 1 ? "pointer-events-none opacity-50" : ""}>
              <Link href={qs({ pagina: String(Math.max(1, page - 1)) })}>Anterior</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className={page >= paginas ? "pointer-events-none opacity-50" : ""}>
              <Link href={qs({ pagina: String(Math.min(paginas, page + 1)) })}>Próxima</Link>
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
