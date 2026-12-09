import Link from "next/link";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { ArrowRight, Boxes, CalendarDays, CircleAlert, ClipboardCheck, Wallet } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, todayISO, weekdayLabel } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Minha rotina" };

export default async function MinhaRotinaPage() {
  const user = await requirePermission("rotina.ver");
  const hoje = todayISO();
  const ids = user.empresas.map((e) => e.id);
  const { db } = await getDb();

  const [caixaRows, estoqueRows, previstas, divergencias] = await Promise.all([
    ids.length
      ? db
          .select({ empresaId: schema.livroCaixa.empresaId, resultado: schema.livroCaixa.resultado, diferenca: schema.livroCaixa.diferenca, situacao: schema.livroCaixa.situacaoOperacional })
          .from(schema.livroCaixa)
          .where(and(inArray(schema.livroCaixa.empresaId, ids), eq(schema.livroCaixa.data, hoje)))
      : [],
    ids.length
      ? db
          .select({
            empresaId: schema.empresaProdutos.empresaId,
            total: sql<number>`count(*)::int`,
            preenchidos: sql<number>`count(${schema.conferenciasEstoque.id})::int`,
            divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
          })
          .from(schema.empresaProdutos)
          .leftJoin(
            schema.conferenciasEstoque,
            and(
              eq(schema.conferenciasEstoque.produtoId, schema.empresaProdutos.produtoId),
              eq(schema.conferenciasEstoque.empresaId, schema.empresaProdutos.empresaId),
              eq(schema.conferenciasEstoque.data, hoje),
            ),
          )
          .where(and(inArray(schema.empresaProdutos.empresaId, ids), eq(schema.empresaProdutos.ativo, true)))
          .groupBy(schema.empresaProdutos.empresaId)
      : [],
    ids.length
      ? db
          .select({ empresaId: schema.conferenciasPrevistas.empresaId, modulo: schema.conferenciasPrevistas.modulo, data: schema.conferenciasPrevistas.data })
          .from(schema.conferenciasPrevistas)
          .where(
            and(
              inArray(schema.conferenciasPrevistas.empresaId, ids),
              isNull(schema.conferenciasPrevistas.concluidaEm),
              isNull(schema.conferenciasPrevistas.suspensaEm),
              gte(schema.conferenciasPrevistas.data, addDaysISO(hoje, -7)),
              lte(schema.conferenciasPrevistas.data, addDaysISO(hoje, 6)),
            ),
          )
      : [],
    ids.length
      ? db
          .select({ empresaId: schema.divergencias.empresaId, total: sql<number>`count(*)::int` })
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

  const caixaMap = new Map(caixaRows.map((r) => [r.empresaId, r]));
  const estoqueMap = new Map(estoqueRows.map((r) => [r.empresaId, r]));
  const divMap = new Map(divergencias.map((d) => [d.empresaId, d.total]));
  const atrasadas = previstas.filter((p) => p.data < hoje).length;
  const pendentesHoje = previstas.filter((p) => p.data === hoje).length;
  const semCaixa = user.empresas.filter((e) => !caixaMap.has(e.id)).length;
  const estoquePendente = estoqueRows.filter((r) => r.preenchidos < r.total).length;
  const totalAbertas = divergencias.reduce((acc, d) => acc + d.total, 0);

  const proximos = Array.from({ length: 7 }, (_, i) => addDaysISO(hoje, i));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Minha rotina"
        description="Visão do dia para as empresas autorizadas. Preencha o caixa, conclua a conferência de estoque e trate as divergências abertas."
        badge={<Badge variant="outline">{formatDateBR(hoje)} · {weekdayLabel(hoje)}</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/caixa/lancamento"><Wallet /> Lançar caixa</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/estoque/conferencia"><Boxes /> Conferir estoque</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Caixas pendentes hoje" value={semCaixa} icon={<Wallet />} tone={semCaixa > 0 ? "warning" : "success"} hint={`${user.empresas.length} empresa(s) no escopo`} />
        <StatCard label="Estoque pendente hoje" value={estoquePendente} icon={<Boxes />} tone={estoquePendente > 0 ? "warning" : "success"} hint="Empresas com produtos sem conferir" />
        <StatCard label="Conferências atrasadas" value={atrasadas} icon={<CalendarDays />} tone={atrasadas > 0 ? "danger" : "success"} hint="Últimos 7 dias" href="/pendencias" />
        <StatCard label="Divergências abertas" value={totalAbertas} icon={<CircleAlert />} tone={totalAbertas > 0 ? "warning" : "success"} hint="Financeiras e de estoque" href="/divergencias" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Situação por empresa — hoje</p>
            <Badge variant={pendentesHoje > 0 ? "warning" : "success"}>{pendentesHoje} conferência(s) prevista(s)</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                  <th className="px-3 py-2 text-left font-semibold">Caixa</th>
                  <th className="px-3 py-2 text-left font-semibold">Estoque</th>
                  <th className="px-3 py-2 text-center font-semibold">Divergências</th>
                  <th className="px-3 py-2 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {user.empresas.length === 0 ? (
                  <tr><td colSpan={5}><EmptyState title="Nenhuma empresa vinculada" description="Solicite ao administrador o acesso às empresas." /></td></tr>
                ) : (
                  user.empresas.map((empresa) => {
                    const caixa = caixaMap.get(empresa.id);
                    const estoque = estoqueMap.get(empresa.id);
                    const divs = divMap.get(empresa.id) ?? 0;
                    const estoqueOk = estoque ? estoque.preenchidos >= estoque.total : true;
                    return (
                      <tr key={empresa.id} className="border-t border-border/60 hover:bg-muted/30">
                        <td className="px-3 py-2">
                          <Link href={`/empresas/${empresa.id}`} className="font-medium hover:text-primary">{empresa.codigo} · {empresa.nomeFantasia}</Link>
                        </td>
                        <td className="px-3 py-2">
                          {caixa ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge value={caixa.resultado} />
                              {caixa.resultado === "falta" || caixa.resultado === "sobra" ? <span className="text-[10px] text-muted-foreground">{formatMoney(caixa.diferenca)}</span> : null}
                            </div>
                          ) : <Badge variant="secondary">Não lançado</Badge>}
                        </td>
                        <td className="px-3 py-2">
                          {estoque && estoque.total > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={estoqueOk ? "success" : "warning"}>{estoque.preenchidos}/{estoque.total} preenchidos</Badge>
                              {estoque.divergentes > 0 ? <Badge variant="danger">{estoque.divergentes} divergente(s)</Badge> : null}
                            </div>
                          ) : <Badge variant="secondary">Sem produtos</Badge>}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {divs > 0 ? <Badge variant="warning">{divs}</Badge> : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            <Link href={`/caixa/lancamento?data=${hoje}&empresa=${empresa.id}`} className="rounded px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-accent">Caixa</Link>
                            <Link href={`/estoque/conferencia?data=${hoje}&empresa=${empresa.id}`} className="rounded px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-accent">Estoque</Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Próximos dias</p>
            <ClipboardCheck className="size-4 text-muted-foreground" />
          </div>
          <ul className="mt-3 space-y-2">
            {proximos.map((data) => {
              const doDia = previstas.filter((p) => p.data === data);
              return (
                <li key={data} className="flex items-center justify-between gap-2 text-[11px]">
                  <div>
                    <p className="font-medium">{formatDateBR(data)}</p>
                    <p className="text-muted-foreground">{weekdayLabel(data)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {doDia.length === 0 ? (
                      <span className="text-[10px] text-muted-foreground">Sem pendências</span>
                    ) : (
                      <>
                        <Badge variant={doDia.some((p) => p.modulo === "caixa") ? "warning" : "outline"}>
                          {doDia.filter((p) => p.modulo === "caixa").length} caixa
                        </Badge>
                        <Badge variant={doDia.some((p) => p.modulo === "estoque") ? "warning" : "outline"}>
                          {doDia.filter((p) => p.modulo === "estoque").length} estoque
                        </Badge>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Button asChild variant="ghost" size="sm" className="mt-3 w-full">
            <Link href="/pendencias">Ver central de pendências <ArrowRight /></Link>
          </Button>
        </Card>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-2 p-3 text-[11px] text-muted-foreground">
        <span>Caixas e estoques são salvos por empresa e data. Campos calculados são somente leitura.</span>
        <Link href="/calendario" className="font-medium text-primary hover:underline">Consultar calendário operacional</Link>
      </Card>
    </div>
  );
}
