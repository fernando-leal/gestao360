import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Building2,
  CalendarCheck2,
  ClipboardList,
  TriangleAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { carregarDashboard } from "@/lib/dashboard";
import { formatMoney } from "@/lib/format";
import { formatDateBR, weekdayLabel } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress, SectionTitle } from "@/components/empty-state";
import { DistribuicaoCaixa, RankingDivergencias, SerieFinanceira } from "@/components/dashboard/charts";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePermission("dashboard.ver");
  const resumo = await carregarDashboard(user);
  const escopo = user.empresaSelecionada
    ? `${user.empresaSelecionada.codigo} · ${user.empresaSelecionada.nomeFantasia}`
    : "Visão consolidada de todas as empresas autorizadas";

  const caixaProgresso = resumo.caixaHoje.previstas === 0 ? 0 : (resumo.caixaHoje.concluidas / resumo.caixaHoje.previstas) * 100;
  const estoqueProgresso = resumo.estoqueHoje.previstas === 0 ? 0 : (resumo.estoqueHoje.concluidas / resumo.estoqueHoje.previstas) * 100;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard operacional"
        description={`${escopo}. Indicadores calculados em tempo real a partir das conferências registradas.`}
        badge={
          <Badge variant="outline" className="font-normal capitalize">
            {formatDateBR(resumo.hoje)} · {weekdayLabel(resumo.hoje)}
          </Badge>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/caixa/lancamento">
                <Wallet /> Lançar caixa
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/pendencias">
                <ClipboardList /> Pendências
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Conferências de caixa hoje"
          value={`${resumo.caixaHoje.concluidas} / ${resumo.caixaHoje.previstas}`}
          icon={<CalendarCheck2 />}
          tone={caixaProgresso === 100 ? "success" : "info"}
          hint={
            <div className="space-y-1.5">
              <Progress value={caixaProgresso} tone={caixaProgresso === 100 ? "success" : "default"} />
              <span>{caixaProgresso === 100 ? "Rotina do dia concluída" : `${resumo.caixaHoje.previstas - resumo.caixaHoje.concluidas} empresa(s) pendente(s)`}</span>
            </div>
          }
          href="/caixa/conferencia"
        />
        <StatCard
          label="Faltas de caixa (mês)"
          value={formatMoney(resumo.caixaMes.faltas)}
          icon={<TrendingDown />}
          tone="danger"
          hint={`${resumo.caixaHoje.faltas} hoje · ${formatMoney(resumo.caixaHoje.valorFaltas)}`}
          href="/caixa/faltas-sobras?tipo=falta"
        />
        <StatCard
          label="Sobras de caixa (mês)"
          value={formatMoney(resumo.caixaMes.sobras)}
          icon={<TrendingUp />}
          tone="warning"
          hint={`${resumo.caixaHoje.sobras} hoje · ${formatMoney(resumo.caixaHoje.valorSobras)}`}
          href="/caixa/faltas-sobras?tipo=sobra"
        />
        <StatCard
          label="Divergências abertas"
          value={resumo.divergencias.abertas}
          icon={<TriangleAlert />}
          tone={resumo.divergencias.abertas > 0 ? "warning" : "success"}
          hint={`${resumo.divergencias.financeiras} financeira(s) · ${resumo.divergencias.estoque} de estoque`}
          href="/divergencias"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Vendas registradas (mês)"
          value={formatMoney(resumo.caixaMes.vendas)}
          icon={<Wallet />}
          tone="info"
          hint={`${resumo.caixaMes.registros} lançamento(s) no período`}
          href="/caixa/historico"
        />
        <StatCard
          label="Recebimentos (mês)"
          value={formatMoney(resumo.caixaMes.recebimentos)}
          icon={<ArrowRight />}
          hint={`Repasses ${formatMoney(resumo.caixaMes.repasses)} · Despesas ${formatMoney(resumo.caixaMes.despesas)}`}
          href="/relatorios/financeiros"
        />
        <StatCard
          label="Conferências de estoque hoje"
          value={`${resumo.estoqueHoje.concluidas} / ${resumo.estoqueHoje.previstas}`}
          icon={<Boxes />}
          tone={resumo.estoqueHoje.divergentes > 0 ? "warning" : "info"}
          hint={
            <div className="space-y-1.5">
              <Progress value={estoqueProgresso} tone={resumo.estoqueHoje.divergentes > 0 ? "warning" : "default"} />
              <span>{resumo.estoqueHoje.divergentes} divergente(s) · {resumo.estoqueHoje.ok} OK</span>
            </div>
          }
          href="/estoque/conferencia"
        />
        <StatCard
          label="Pendências acumuladas"
          value={resumo.pendencias.caixa + resumo.pendencias.estoque}
          icon={<ClipboardList />}
          tone={resumo.pendencias.atrasadas > 0 ? "danger" : "success"}
          hint={`${resumo.pendencias.caixa} caixa · ${resumo.pendencias.estoque} estoque · ${resumo.pendencias.atrasadas} atrasada(s)`}
          href="/pendencias"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <div className="mb-1 flex items-center justify-between">
            <SectionTitle>Movimentação financeira — últimos 30 dias</SectionTitle>
            <Link href="/relatorios/financeiros" className="text-[11px] font-medium text-primary hover:underline">
              Ver relatório
            </Link>
          </div>
          <p className="mb-2 text-[11px] text-muted-foreground">Faltas e sobras são exibidas separadamente e nunca se compensam.</p>
          <SerieFinanceira data={resumo.serie} />
        </Card>
        <Card className="p-4">
          <SectionTitle>Resultado das conferências de hoje</SectionTitle>
          <p className="mb-1 text-[11px] text-muted-foreground">Distribuição por empresa conforme o cálculo oficial.</p>
          <DistribuicaoCaixa
            semDivergencia={resumo.caixaHoje.semDivergencia}
            faltas={resumo.caixaHoje.faltas}
            sobras={resumo.caixaHoje.sobras}
            pendentes={resumo.caixaHoje.pendentes}
          />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <SectionTitle>Desempenho por empresa — mês corrente</SectionTitle>
              <p className="text-[11px] text-muted-foreground">Faltas, sobras e pendências por unidade.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/empresas">
                Empresas <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                  <th className="px-3 py-2 text-right font-semibold">Faltas</th>
                  <th className="px-3 py-2 text-right font-semibold">Sobras</th>
                  <th className="px-3 py-2 text-right font-semibold">Abertas</th>
                  <th className="px-3 py-2 text-right font-semibold">Pendências</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {resumo.ranking.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                      Nenhuma empresa autorizada.
                    </td>
                  </tr>
                ) : (
                  resumo.ranking.map((empresa) => (
                    <tr key={empresa.empresaId} className="border-t border-border/60 hover:bg-muted/30">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="flex size-6 items-center justify-center rounded bg-muted text-[9px] font-bold text-muted-foreground">
                            {empresa.codigo}
                          </span>
                          <span className="truncate font-medium">{empresa.nomeFantasia}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="tabular font-medium text-danger">{formatMoney(empresa.valorFaltas)}</span>
                        <span className="ml-1 text-[10px] text-muted-foreground">({empresa.faltas})</span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="tabular font-medium text-warning">{formatMoney(empresa.valorSobras)}</span>
                        <span className="ml-1 text-[10px] text-muted-foreground">({empresa.sobras})</span>
                      </td>
                      <td className="px-3 py-2 text-right tabular">{empresa.abertas}</td>
                      <td className="px-3 py-2 text-right tabular">{empresa.pendencias}</td>
                      <td className="px-3 py-2 text-right">
                        <Link href={`/caixa/historico?empresa=${empresa.empresaId}`} className="text-[11px] font-medium text-primary hover:underline">
                          Detalhar
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle>Maiores faltas e sobras do mês</SectionTitle>
          <p className="mb-1 text-[11px] text-muted-foreground">Valores por unidade, em reais.</p>
          <RankingDivergencias data={resumo.ranking} />
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AtalhoCard
          href="/caixa/lancamento"
          icon={<Wallet className="size-4" />}
          titulo="Lançamento diário"
          descricao="Preencha o livro caixa de todas as empresas em uma tela."
        />
        <AtalhoCard
          href="/estoque/conferencia"
          icon={<Boxes className="size-4" />}
          titulo="Conferência de estoque"
          descricao="Compare físico e sistema por empresa e produto."
        />
        <AtalhoCard
          href="/relatorios/consolidados"
          icon={<Building2 className="size-4" />}
          titulo="Relatórios"
          descricao="Consolide indicadores e exporte em Excel, PDF ou CSV."
        />
        <AtalhoCard
          href="/minha-rotina"
          icon={<ClipboardList className="size-4" />}
          titulo="Minha rotina"
          descricao="Veja o que falta conferir hoje nas suas empresas."
        />
      </div>
    </div>
  );
}

function AtalhoCard({
  href,
  icon,
  titulo,
  descricao,
}: {
  href: string;
  icon: React.ReactNode;
  titulo: string;
  descricao: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4">{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-xs font-semibold text-foreground">
          {titulo}
          <ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{descricao}</span>
      </span>
    </Link>
  );
}
