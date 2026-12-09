import Link from "next/link";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { CalendarClock, CircleAlert, ClipboardList, Wallet, Boxes } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Central de pendências" };

export default async function PendenciasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; modulo?: string; de?: string; ate?: string }>;
}) {
  const user = await requirePermission("pendencias.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -30);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);
  const modulo = params.modulo === "caixa" || params.modulo === "estoque" ? params.modulo : null;

  const { db } = await getDb();
  const [previstas, divergenciasAbertas] = await Promise.all([
    ids.length
      ? db
          .select({
            id: schema.conferenciasPrevistas.id,
            data: schema.conferenciasPrevistas.data,
            modulo: schema.conferenciasPrevistas.modulo,
            empresaId: schema.empresas.id,
            codigo: schema.empresas.codigo,
            nomeFantasia: schema.empresas.nomeFantasia,
          })
          .from(schema.conferenciasPrevistas)
          .innerJoin(schema.empresas, eq(schema.empresas.id, schema.conferenciasPrevistas.empresaId))
          .where(
            and(
              inArray(schema.conferenciasPrevistas.empresaId, ids),
              isNull(schema.conferenciasPrevistas.concluidaEm),
              isNull(schema.conferenciasPrevistas.suspensaEm),
              gte(schema.conferenciasPrevistas.data, de),
              lte(schema.conferenciasPrevistas.data, ate),
              modulo ? eq(schema.conferenciasPrevistas.modulo, modulo) : undefined,
            ),
          )
          .orderBy(schema.conferenciasPrevistas.data, schema.empresas.codigo)
          .limit(1000)
      : [],
    ids.length
      ? db
          .select({
            empresaId: schema.divergencias.empresaId,
            total: sql<number>`count(*)::int`,
            financeiras: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'financeira')::int`,
            estoque: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'estoque')::int`,
          })
          .from(schema.divergencias)
          .where(
            and(
              inArray(schema.divergencias.empresaId, ids),
              inArray(schema.divergencias.situacao, ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada"]),
            ),
          )
          .groupBy(schema.divergencias.empresaId)
      : [],
  ]);

  const atrasadas = previstas.filter((p) => p.data < hoje);
  const caixaPend = previstas.filter((p) => p.modulo === "caixa").length;
  const estoquePend = previstas.filter((p) => p.modulo === "estoque").length;
  const totalDivergencias = divergenciasAbertas.reduce((acc, d) => acc + d.total, 0);
  const divMap = new Map(divergenciasAbertas.map((d) => [d.empresaId, d]));

  const agrupadas = new Map<string, typeof previstas>();
  for (const p of previstas) {
    const lista = agrupadas.get(p.data) ?? [];
    lista.push(p);
    agrupadas.set(p.data, lista);
  }
  const datas = [...agrupadas.keys()].sort();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Central de pendências"
        description="Conferências previstas pelo calendário que ainda não foram concluídas e divergências em aberto que exigem tratamento."
        badge={<Badge variant={atrasadas.length > 0 ? "danger" : "outline"}>{previstas.length} pendência(s) de conferência</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/calendario"><CalendarClock /> Calendário operacional</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/divergencias"><CircleAlert /> Divergências</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pendências atrasadas" value={atrasadas.length} icon={<CalendarClock />} tone={atrasadas.length > 0 ? "danger" : "success"} hint="Dias anteriores a hoje" />
        <StatCard label="Caixa pendente" value={caixaPend} icon={<Wallet />} tone="warning" hint="Conferências financeiras previstas" />
        <StatCard label="Estoque pendente" value={estoquePend} icon={<Boxes />} tone="info" hint="Conferências de estoque previstas" />
        <StatCard label="Divergências abertas" value={totalDivergencias} icon={<CircleAlert />} tone={totalDivergencias > 0 ? "warning" : "success"} hint="Financeiras e de estoque" href="/divergencias" />
      </div>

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
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Módulo</label>
            <select name="modulo" defaultValue={params.modulo ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todos</option>
              <option value="caixa">Livro caixa</option>
              <option value="estoque">Estoque</option>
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

      {datas.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList />}
            title="Nenhuma pendência no período"
            description="Todas as conferências previstas foram concluídas. Gere novas conferências pelo calendário operacional se necessário."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {datas.map((data) => {
            const lista = agrupadas.get(data)!;
            const atrasada = data < hoje;
            const isHoje = data === hoje;
            return (
              <Card key={data} className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold tabular">{formatDateBR(data)}</span>
                    {atrasada ? <Badge variant="danger">Atrasada</Badge> : isHoje ? <Badge variant="warning">Hoje</Badge> : <Badge variant="outline">Prevista</Badge>}
                    <span className="text-[10px] text-muted-foreground">{lista.length} empresa(s) / módulo(s)</span>
                  </div>
                </div>
                <div className="divide-y divide-border/60">
                  {lista.map((p) => {
                    const div = divMap.get(p.empresaId);
                    return (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          {p.modulo === "caixa" ? <Wallet className="size-3.5 text-primary" /> : <Boxes className="size-3.5 text-info" />}
                          <Link href={`/empresas/${p.empresaId}`} className="font-medium hover:text-primary">{p.codigo} · {p.nomeFantasia}</Link>
                          <Badge variant="outline">{p.modulo === "caixa" ? "Caixa" : "Estoque"}</Badge>
                          {div && div.total > 0 ? <Badge variant="warning">{div.total} divergência(s)</Badge> : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={p.modulo === "caixa" ? `/caixa/lancamento?data=${p.data}&empresa=${p.empresaId}` : `/estoque/conferencia?data=${p.data}&empresa=${p.empresaId}`}
                            className="rounded px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
                          >
                            Conferir agora
                          </Link>
                          {div && div.total > 0 ? (
                            <Link href={`/divergencias?empresa=${p.empresaId}`} className="rounded px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent">
                              Ver divergências
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[10px] text-muted-foreground">
        A lista considera apenas conferências efetivamente previstas pelo calendário operacional de cada empresa, incluindo exceções e feriados.
      </p>
    </div>
  );
}
