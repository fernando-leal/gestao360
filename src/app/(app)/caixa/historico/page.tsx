import Link from "next/link";
import { and, count, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { formatMoney, formatMoneySigned } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Histórico do livro caixa" };

const RESULTADOS = ["pendente", "sem_divergencia", "falta", "sobra"];

export default async function CaixaHistoricoPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; de?: string; ate?: string; resultado?: string; page?: string }>;
}) {
  const user = await requirePermission("caixa.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -30);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);
  const resultado = RESULTADOS.includes(params.resultado ?? "") ? params.resultado! : null;
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = 50;

  const { db } = await getDb();
  const filtro = ids.length
    ? and(
        inArray(schema.livroCaixa.empresaId, ids),
        gte(schema.livroCaixa.data, de),
        lte(schema.livroCaixa.data, ate),
        resultado ? eq(schema.livroCaixa.resultado, resultado as "pendente" | "sem_divergencia" | "falta" | "sobra") : undefined,
      )
    : sql`false`;

  const [totalRows, rows] = await Promise.all([
    db.select({ total: count() }).from(schema.livroCaixa).where(filtro),
    db
      .select({
        id: schema.livroCaixa.id,
        data: schema.livroCaixa.data,
        empresaId: schema.empresas.id,
        codigo: schema.empresas.codigo,
        nomeFantasia: schema.empresas.nomeFantasia,
        saldoInicial: schema.livroCaixa.saldoInicial,
        vendas: schema.livroCaixa.vendas,
        recebimentos: schema.livroCaixa.recebimentos,
        repasses: schema.livroCaixa.repasses,
        despesas: schema.livroCaixa.despesas,
        saldoFinal: schema.livroCaixa.saldoFinal,
        declarado: schema.livroCaixa.declarado,
        diferenca: schema.livroCaixa.diferenca,
        resultado: schema.livroCaixa.resultado,
        situacao: schema.livroCaixa.situacaoOperacional,
        versao: schema.livroCaixa.versao,
      })
      .from(schema.livroCaixa)
      .innerJoin(schema.empresas, eq(schema.empresas.id, schema.livroCaixa.empresaId))
      .where(filtro)
      .orderBy(desc(schema.livroCaixa.data), schema.empresas.codigo)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  const total = totalRows[0]?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / pageSize));

  function qs(extra: Record<string, string>) {
    const sp = new URLSearchParams({ de, ate, ...(params.empresa ? { empresa: params.empresa } : {}), ...(params.resultado ? { resultado: params.resultado } : {}), ...extra });
    return `/caixa/historico?${sp.toString()}`;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Histórico do livro caixa"
        description="Consulta auditável dos lançamentos por empresa e período, com versão e situação de cada registro."
        badge={<Badge variant="outline">{total} registro(s)</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/relatorios/financeiros?de=${de}&ate=${ate}`}>Gerar relatório</Link>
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
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Resultado</label>
            <select name="resultado" defaultValue={params.resultado ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todos</option>
              {RESULTADOS.map((r) => <option key={r} value={r}>{r.replaceAll("_", " ")}</option>)}
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline">Filtrar</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Data</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-right font-semibold">Início</th>
                <th className="px-3 py-2 text-right font-semibold">Vendas</th>
                <th className="px-3 py-2 text-right font-semibold">Recebim.</th>
                <th className="px-3 py-2 text-right font-semibold">Repasses</th>
                <th className="px-3 py-2 text-right font-semibold">Despesas</th>
                <th className="px-3 py-2 text-right font-semibold">Final sistema</th>
                <th className="px-3 py-2 text-right font-semibold">Declarado</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Resultado</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-right font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={13}>
                    <EmptyState title="Nenhum lançamento encontrado" description="Ajuste o período, a empresa ou o resultado." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(r.data)}</td>
                    <td className="px-3 py-2"><Link href={`/empresas/${r.empresaId}`} className="font-medium hover:text-primary">{r.codigo} · {r.nomeFantasia}</Link></td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.saldoInicial)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.vendas)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.recebimentos)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.repasses)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.despesas)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular">{formatMoney(r.saldoFinal)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.declarado)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${r.resultado === "falta" ? "text-danger" : r.resultado === "sobra" ? "text-warning" : ""}`}>{formatMoneySigned(r.diferenca)}</td>
                    <td className="px-3 py-2"><StatusBadge value={r.resultado} /></td>
                    <td className="px-3 py-2"><StatusBadge value={r.situacao} /></td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/caixa/lancamento?data=${r.data}&empresa=${r.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Abrir</Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          <span>Página {page} de {paginas} · {total} registro(s)</span>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="sm" className={page <= 1 ? "pointer-events-none opacity-50" : ""}>
              <Link href={qs({ page: String(Math.max(1, page - 1)) })}>Anterior</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className={page >= paginas ? "pointer-events-none opacity-50" : ""}>
              <Link href={qs({ page: String(Math.min(paginas, page + 1)) })}>Próxima</Link>
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
