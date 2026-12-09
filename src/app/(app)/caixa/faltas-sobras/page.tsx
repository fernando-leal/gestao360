import Link from "next/link";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { TrendingDown, TrendingUp } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { isDateISO, startOfMonthISO, todayISO } from "@/lib/dates";
import { formatDateBR } from "@/lib/dates";
import { formatMoney, formatMoneySigned } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Faltas e sobras de caixa" };

export default async function FaltasSobrasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; de?: string; ate?: string; tipo?: string }>;
}) {
  const user = await requirePermission("caixa.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : startOfMonthISO(hoje);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const tipo = params.tipo === "falta" || params.tipo === "sobra" ? params.tipo : null;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);

  const { db } = await getDb();
  const rows = ids.length
    ? await db
        .select({
          id: schema.livroCaixa.id,
          data: schema.livroCaixa.data,
          empresaId: schema.empresas.id,
          codigo: schema.empresas.codigo,
          nomeFantasia: schema.empresas.nomeFantasia,
          saldoFinal: schema.livroCaixa.saldoFinal,
          declarado: schema.livroCaixa.declarado,
          diferenca: schema.livroCaixa.diferenca,
          resultado: schema.livroCaixa.resultado,
          situacao: schema.livroCaixa.situacaoOperacional,
          observacoes: schema.livroCaixa.observacoes,
        })
        .from(schema.livroCaixa)
        .innerJoin(schema.empresas, eq(schema.empresas.id, schema.livroCaixa.empresaId))
        .where(
          and(
            inArray(schema.livroCaixa.empresaId, ids),
            gte(schema.livroCaixa.data, de),
            lte(schema.livroCaixa.data, ate),
            tipo ? eq(schema.livroCaixa.resultado, tipo) : inArray(schema.livroCaixa.resultado, ["falta", "sobra"]),
          ),
        )
        .orderBy(schema.livroCaixa.data, schema.empresas.codigo)
    : [];

  const faltas = rows.filter((r) => r.resultado === "falta");
  const sobras = rows.filter((r) => r.resultado === "sobra");
  const valorFaltas = faltas.reduce((acc, r) => acc + Math.abs(Number(r.diferenca ?? 0)), 0);
  const valorSobras = sobras.reduce((acc, r) => acc + Number(r.diferenca ?? 0), 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Faltas e sobras de caixa"
        description="Ocorrências financeiras apuradas no período. Faltas e sobras são apresentadas separadamente e nunca se compensam."
        badge={<Badge variant="outline">{formatDateBR(de)} a {formatDateBR(ate)}</Badge>}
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
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Tipo</label>
            <select name="tipo" defaultValue={params.tipo ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Faltas e sobras</option>
              <option value="falta">Somente faltas</option>
              <option value="sobra">Somente sobras</option>
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline">Filtrar</Button>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Total de faltas</p>
            <p className="mt-1 text-xl font-semibold tabular text-danger">{formatMoney(valorFaltas)}</p>
            <p className="text-[10px] text-muted-foreground">{faltas.length} ocorrência(s)</p>
          </div>
          <span className="flex size-10 items-center justify-center rounded-lg bg-danger-soft text-danger"><TrendingDown className="size-5" /></span>
        </Card>
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Total de sobras</p>
            <p className="mt-1 text-xl font-semibold tabular text-warning">{formatMoney(valorSobras)}</p>
            <p className="text-[10px] text-muted-foreground">{sobras.length} ocorrência(s)</p>
          </div>
          <span className="flex size-10 items-center justify-center rounded-lg bg-warning-soft text-warning"><TrendingUp className="size-5" /></span>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Data</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-right font-semibold">Final sistema</th>
                <th className="px-3 py-2 text-right font-semibold">Declarado</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Resultado</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState title="Nenhuma falta ou sobra no período" description="Não há ocorrências financeiras para os filtros selecionados." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 tabular">{formatDateBR(r.data)}</td>
                    <td className="px-3 py-2">
                      <Link href={`/empresas/${r.empresaId}`} className="font-medium hover:text-primary">{r.codigo} · {r.nomeFantasia}</Link>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.saldoFinal)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.declarado)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${r.resultado === "falta" ? "text-danger" : "text-warning"}`}>{formatMoneySigned(r.diferenca)}</td>
                    <td className="px-3 py-2"><StatusBadge value={r.resultado} /></td>
                    <td className="px-3 py-2"><StatusBadge value={r.situacao} /></td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Link href={`/caixa/lancamento?data=${r.data}&empresa=${r.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Editar</Link>
                        <Link href={`/divergencias?empresa=${r.empresaId}&de=${r.data}&ate=${r.data}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Divergência</Link>
                      </div>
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
