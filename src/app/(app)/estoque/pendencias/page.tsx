import Link from "next/link";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { CalendarClock, ClipboardList } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Pendências de conferência" };

export default async function EstoquePendenciasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; de?: string; ate?: string }>;
}) {
  const user = await requirePermission("estoque.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -30);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);

  const { db } = await getDb();
  const rows = ids.length
    ? await db
        .select({
          id: schema.conferenciasPrevistas.id,
          data: schema.conferenciasPrevistas.data,
          empresaId: schema.empresas.id,
          codigo: schema.empresas.codigo,
          nomeFantasia: schema.empresas.nomeFantasia,
          produtos: sql<number>`(select count(*)::int from ${schema.empresaProdutos} ep where ep.empresa_id = ${schema.empresas.id} and ep.ativo = true)`,
        })
        .from(schema.conferenciasPrevistas)
        .innerJoin(schema.empresas, eq(schema.empresas.id, schema.conferenciasPrevistas.empresaId))
        .where(
          and(
            inArray(schema.conferenciasPrevistas.empresaId, ids),
            eq(schema.conferenciasPrevistas.modulo, "estoque"),
            isNull(schema.conferenciasPrevistas.concluidaEm),
            isNull(schema.conferenciasPrevistas.suspensaEm),
            gte(schema.conferenciasPrevistas.data, de),
            lte(schema.conferenciasPrevistas.data, ate),
          ),
        )
        .orderBy(schema.conferenciasPrevistas.data, schema.empresas.codigo)
        .limit(1000)
    : [];

  const atrasadas = rows.filter((r) => r.data < hoje).length;
  const hojeRows = rows.filter((r) => r.data === hoje).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pendências de conferência de estoque"
        description="Conferências previstas pelo calendário operacional que ainda não foram concluídas. Apenas dias realmente previstos entram nesta lista."
        badge={
          <div className="flex gap-1.5">
            <Badge variant={atrasadas > 0 ? "danger" : "outline"}>{atrasadas} atrasada(s)</Badge>
            <Badge variant="warning">{hojeRows} para hoje</Badge>
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/calendario"><CalendarClock /> Calendário</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/estoque/conferencia?data=${hoje}`}><ClipboardList /> Conferir hoje</Link>
            </Button>
          </>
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
          <Button type="submit" size="sm" variant="outline">Filtrar</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Data prevista</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-center font-semibold">Produtos vinculados</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState title="Nenhuma pendência de estoque" description="Todas as conferências previstas no período foram concluídas." />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(r.data)}</td>
                    <td className="px-3 py-2"><Link href={`/empresas/${r.empresaId}`} className="font-medium hover:text-primary">{r.codigo} · {r.nomeFantasia}</Link></td>
                    <td className="px-3 py-2 text-center tabular">{r.produtos}</td>
                    <td className="px-3 py-2">
                      {r.data < hoje ? <Badge variant="danger">Atrasada</Badge> : r.data === hoje ? <Badge variant="warning">Para hoje</Badge> : <Badge variant="outline">Prevista</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/estoque/conferencia?data=${r.data}&empresa=${r.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">Conferir</Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-[10px] text-muted-foreground">
        As pendências são geradas a partir do calendário operacional de cada empresa e atualizadas automaticamente ao salvar a conferência.
      </p>
    </div>
  );
}
