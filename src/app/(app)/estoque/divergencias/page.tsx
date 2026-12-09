import Link from "next/link";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { formatQuantity } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Divergências de estoque" };

export default async function EstoqueDivergenciasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; de?: string; ate?: string; classificacao?: string }>;
}) {
  const user = await requirePermission("estoque.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -30);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);
  const classificacao = params.classificacao === "falta" || params.classificacao === "sobra" ? params.classificacao : null;

  const { db } = await getDb();
  const rows = ids.length
    ? await db
        .select({
          id: schema.conferenciasEstoque.id,
          data: schema.conferenciasEstoque.data,
          empresaId: schema.empresas.id,
          codigo: schema.empresas.codigo,
          nomeFantasia: schema.empresas.nomeFantasia,
          produto: schema.produtos.nome,
          unidade: schema.conferenciasEstoque.unidade,
          casasDecimais: schema.produtos.casasDecimais,
          fisico: schema.conferenciasEstoque.estoqueFisico,
          sistema: schema.conferenciasEstoque.estoqueSistema,
          diferenca: schema.conferenciasEstoque.diferenca,
          classificacao: schema.conferenciasEstoque.classificacao,
          observacoes: schema.conferenciasEstoque.observacoes,
        })
        .from(schema.conferenciasEstoque)
        .innerJoin(schema.empresas, eq(schema.empresas.id, schema.conferenciasEstoque.empresaId))
        .innerJoin(schema.produtos, eq(schema.produtos.id, schema.conferenciasEstoque.produtoId))
        .where(
          and(
            inArray(schema.conferenciasEstoque.empresaId, ids),
            gte(schema.conferenciasEstoque.data, de),
            lte(schema.conferenciasEstoque.data, ate),
            eq(schema.conferenciasEstoque.situacao, "divergente"),
            classificacao ? eq(schema.conferenciasEstoque.classificacao, classificacao) : undefined,
          ),
        )
        .orderBy(desc(schema.conferenciasEstoque.data), schema.empresas.codigo)
        .limit(500)
    : [];

  const faltas = rows.filter((r) => r.classificacao === "falta").length;
  const sobras = rows.filter((r) => r.classificacao === "sobra").length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Divergências de estoque"
        description="Conferências em que o estoque físico difere do sistema. Faltas e sobras são contabilizadas separadamente e não se anulam."
        badge={
          <div className="flex gap-1.5">
            <Badge variant="danger">{faltas} falta(s)</Badge>
            <Badge variant="warning">{sobras} sobra(s)</Badge>
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/divergencias?tipo=estoque&de=${de}&ate=${ate}`}>Central de divergências</Link>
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
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Classificação</label>
            <select name="classificacao" defaultValue={params.classificacao ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Faltas e sobras</option>
              <option value="falta">Somente faltas</option>
              <option value="sobra">Somente sobras</option>
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline">Filtrar</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Data</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-left font-semibold">Produto</th>
                <th className="px-3 py-2 text-center font-semibold">Un.</th>
                <th className="px-3 py-2 text-right font-semibold">Físico</th>
                <th className="px-3 py-2 text-right font-semibold">Sistema</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Classificação</th>
                <th className="px-3 py-2 text-left font-semibold">Observações</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState title="Nenhuma divergência de estoque" description="Não há faltas ou sobras de estoque no período selecionado." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(r.data)}</td>
                    <td className="px-3 py-2"><Link href={`/empresas/${r.empresaId}`} className="font-medium hover:text-primary">{r.codigo} · {r.nomeFantasia}</Link></td>
                    <td className="px-3 py-2">{r.produto}</td>
                    <td className="px-3 py-2 text-center"><Badge variant="outline">{r.unidade}</Badge></td>
                    <td className="px-3 py-2 text-right tabular">{formatQuantity(r.fisico, r.casasDecimais)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatQuantity(r.sistema, r.casasDecimais)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${Number(r.diferenca) < 0 ? "text-danger" : "text-warning"}`}>
                      {Number(r.diferenca) > 0 ? "+" : ""}{formatQuantity(r.diferenca, r.casasDecimais)}
                    </td>
                    <td className="px-3 py-2"><StatusBadge value={r.classificacao} /></td>
                    <td className="max-w-64 truncate px-3 py-2 text-muted-foreground">{r.observacoes ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/estoque/conferencia?data=${r.data}&empresa=${r.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Abrir</Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
