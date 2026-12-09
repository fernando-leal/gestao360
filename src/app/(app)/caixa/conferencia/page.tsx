import Link from "next/link";
import { ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { requirePermission, hasPermission } from "@/lib/auth";
import { carregarGridCaixa } from "@/lib/services/caixa";
import { addDaysISO, formatDateBR, isDateISO, todayISO, weekdayLabel } from "@/lib/dates";
import { formatMoney, formatMoneySigned } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { AcoesConferencia } from "@/components/caixa/acoes-conferencia";

export const metadata = { title: "Conferência de caixa" };

export default async function CaixaConferenciaPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; empresa?: string; situacao?: string }>;
}) {
  const user = await requirePermission("caixa.ver");
  const params = await searchParams;
  const data = isDateISO(params.data) ? params.data : todayISO();
  const empresaFiltro = Number(params.empresa) || null;
  const situacaoFiltro = params.situacao ?? "todas";
  const podeAprovar = hasPermission(user, "caixa.aprovar");

  const rows = await carregarGridCaixa(user, data, empresaFiltro);
  const filtradas = rows.filter((r) => {
    if (!r.registro) return situacaoFiltro === "todas" || situacaoFiltro === "pendente";
    if (situacaoFiltro === "todas") return true;
    return r.registro.situacaoOperacional === situacaoFiltro;
  });

  const totais = filtradas.reduce(
    (acc, r) => {
      const reg = r.registro;
      acc.enviadas++;
      if (!reg) {
        acc.pendentes++;
        return acc;
      }
      acc.vendas += Number(reg.vendas ?? 0);
      acc.recebimentos += Number(reg.recebimentos ?? 0);
      acc.repasses += Number(reg.repasses ?? 0);
      acc.despesas += Number(reg.despesas ?? 0);
      if (reg.resultado === "sem_divergencia") acc.semDivergencia++;
      else if (reg.resultado === "falta") {
        acc.faltas++;
        acc.valorFaltas += Math.abs(Number(reg.diferenca ?? 0));
      } else if (reg.resultado === "sobra") {
        acc.sobras++;
        acc.valorSobras += Number(reg.diferenca ?? 0);
      } else acc.pendentes++;
      if (reg.situacaoOperacional === "concluido") acc.aprovadas++;
      return acc;
    },
    { enviadas: 0, vendas: 0, recebimentos: 0, repasses: 0, despesas: 0, semDivergencia: 0, faltas: 0, sobras: 0, pendentes: 0, aprovadas: 0, valorFaltas: 0, valorSobras: 0 },
  );

  const empresas = user.empresas;
  const baseQuery = (extra: Record<string, string>) => {
    const qs = new URLSearchParams({ data, ...extra });
    return `/caixa/conferencia?${qs.toString()}`;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Conferência de caixa"
        description="Revise os valores calculados pelo sistema, aprove conferências e mantenha a rastreabilidade das aprovações."
        badge={<Badge variant="outline" className="capitalize">{formatDateBR(data)} · {weekdayLabel(data)}</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={baseQuery({})}><Wallet /> Lançamento diário</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/caixa/lancamento?data=${data}`}>Editar valores</Link>
            </Button>
          </>
        }
      />

      <Card className="p-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="data" value={data} />
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Empresa</label>
            <select name="empresa" defaultValue={params.empresa ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todas</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>{e.codigo} · {e.nomeFantasia}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Situação</label>
            <select name="situacao" defaultValue={situacaoFiltro} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="todas">Todas</option>
              <option value="concluido">Aprovadas</option>
              <option value="aguardando_conferencia">Aguardando conferência</option>
              <option value="em_preenchimento">Em preenchimento</option>
              <option value="nao_iniciado">Não iniciadas</option>
              <option value="reaberto">Reabertas</option>
            </select>
          </div>
          <Button type="submit" size="sm" variant="outline">Aplicar</Button>
          <div className="ml-auto flex items-center gap-1">
            <Button asChild variant="outline" size="iconSm" title="Dia anterior">
              <Link href={baseQuery({ data: addDaysISO(data, -1) })}><ChevronLeft /></Link>
            </Button>
            <Button asChild variant="outline" size="iconSm" title="Próximo dia">
              <Link href={baseQuery({ data: addDaysISO(data, 1) })}><ChevronRight /></Link>
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Aprovadas</p>
          <p className="mt-1 text-lg font-semibold tabular">{totais.aprovadas} <span className="text-xs font-normal text-muted-foreground">/ {totais.enviadas}</span></p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Vendas do dia</p>
          <p className="mt-1 text-lg font-semibold tabular">{formatMoney(totais.vendas)}</p>
          <p className="text-[10px] text-muted-foreground">Recebimentos {formatMoney(totais.recebimentos)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Faltas ({totais.faltas})</p>
          <p className="mt-1 text-lg font-semibold tabular text-danger">{formatMoney(totais.valorFaltas)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Sobras ({totais.sobras})</p>
          <p className="mt-1 text-lg font-semibold tabular text-warning">{formatMoney(totais.valorSobras)}</p>
          <p className="text-[10px] text-muted-foreground">{totais.pendentes} pendente(s)</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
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
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.length === 0 ? (
                <tr>
                  <td colSpan={12}>
                    <EmptyState title="Nenhuma conferência encontrada" description="Ajuste os filtros ou selecione outra data." />
                  </td>
                </tr>
              ) : (
                filtradas.map((r) => (
                  <tr key={r.empresaId} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="flex size-6 items-center justify-center rounded bg-muted text-[9px] font-bold text-muted-foreground">{r.codigo}</span>
                        <span className="font-medium">{r.nomeFantasia}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.saldoInicial)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.vendas)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.recebimentos)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.repasses)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.despesas)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular">{formatMoney(r.registro?.saldoFinal)}</td>
                    <td className="px-3 py-2 text-right tabular">{formatMoney(r.registro?.declarado)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${r.registro?.resultado === "falta" ? "text-danger" : r.registro?.resultado === "sobra" ? "text-warning" : ""}`}>
                      {formatMoneySigned(r.registro?.diferenca)}
                    </td>
                    <td className="px-3 py-2"><StatusBadge value={r.registro?.resultado ?? "pendente"} /></td>
                    <td className="px-3 py-2"><StatusBadge value={r.registro?.situacaoOperacional ?? "nao_iniciado"} /></td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <AcoesConferencia
                          data={data}
                          empresaId={r.empresaId}
                          empresaNome={r.nomeFantasia}
                          situacao={r.registro?.situacaoOperacional ?? "nao_iniciado"}
                          resultado={r.registro?.resultado ?? "pendente"}
                          podeAprovar={podeAprovar}
                          podeReabrir={hasPermission(user, "caixa.reabrir")}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="text-[10px] text-muted-foreground">
        A aprovação registra usuário, data/hora e versão do lançamento em auditoria. Empresas sem lançamento aparecem como pendentes.
      </p>
    </div>
  );
}
