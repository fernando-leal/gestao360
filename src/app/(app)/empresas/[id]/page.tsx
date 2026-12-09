import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { ArrowLeft, Building2, Boxes, CalendarDays, MapPin, Phone, Mail, UserRound, Wallet } from "lucide-react";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { formatDateBR, formatDateTimeBR, startOfMonthISO, todayISO } from "@/lib/dates";
import { formatMoney, formatMoneySigned } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Card } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/empty-state";

export const metadata = { title: "Detalhe da empresa" };

export default async function EmpresaDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("empresas.ver");
  const { id } = await params;
  const empresaId = Number(id);
  if (!Number.isInteger(empresaId)) notFound();
  if (!user.empresas.some((e) => e.id === empresaId)) redirect("/sem-acesso");

  const { db } = await getDb();
  const rows = await db.select().from(schema.empresas).where(eq(schema.empresas.id, empresaId)).limit(1);
  const empresa = rows[0];
  if (!empresa) notFound();

  const hoje = todayISO();
  const inicioMes = startOfMonthISO(hoje);

  const [mesRows, ultimosCaixa, estoqueResumo, abertasRows, auditoria] = await Promise.all([
    db
      .select({
        registros: sql<number>`count(*)::int`,
        vendas: sql<string>`coalesce(sum(${schema.livroCaixa.vendas}), 0)`,
        recebimentos: sql<string>`coalesce(sum(${schema.livroCaixa.recebimentos}), 0)`,
        repasses: sql<string>`coalesce(sum(${schema.livroCaixa.repasses}), 0)`,
        despesas: sql<string>`coalesce(sum(${schema.livroCaixa.despesas}), 0)`,
        faltas: sql<string>`coalesce(sum(abs(${schema.livroCaixa.diferenca})) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta'), 0)`,
        sobras: sql<string>`coalesce(sum(${schema.livroCaixa.diferenca}) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra'), 0)`,
      })
      .from(schema.livroCaixa)
      .where(and(eq(schema.livroCaixa.empresaId, empresaId), gte(schema.livroCaixa.data, inicioMes), lte(schema.livroCaixa.data, hoje))),
    db
      .select()
      .from(schema.livroCaixa)
      .where(eq(schema.livroCaixa.empresaId, empresaId))
      .orderBy(desc(schema.livroCaixa.data))
      .limit(10),
    db
      .select({
        total: sql<number>`count(*)::int`,
        divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
        ok: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'ok')::int`,
        pendentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'pendente')::int`,
      })
      .from(schema.conferenciasEstoque)
      .where(eq(schema.conferenciasEstoque.empresaId, empresaId)),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.divergencias)
      .where(
        and(
          eq(schema.divergencias.empresaId, empresaId),
          inArray(schema.divergencias.situacao, ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada"]),
        ),
      ),
    db
      .select({
        id: schema.logsAuditoria.id,
        modulo: schema.logsAuditoria.modulo,
        acao: schema.logsAuditoria.acao,
        criadoEm: schema.logsAuditoria.criadoEm,
        usuario: schema.usuarios.nome,
      })
      .from(schema.logsAuditoria)
      .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.logsAuditoria.usuarioId))
      .where(eq(schema.logsAuditoria.empresaId, empresaId))
      .orderBy(desc(schema.logsAuditoria.criadoEm))
      .limit(8),
  ]);

  const mes = mesRows[0];
  const estoque = estoqueResumo[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title={empresa.nomeFantasia}
        description={empresa.razaoSocial ?? "Informações cadastrais e indicadores operacionais da empresa."}
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant="outline">Código {empresa.codigo}</Badge>
            <Badge variant={empresa.ativo ? "success" : "secondary"}>{empresa.ativo ? "Ativa" : "Inativa"}</Badge>
            {empresa.empresaPaiId ? <Badge variant="info">Loja</Badge> : <Badge variant="navy">Matriz</Badge>}
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/empresas">
              <ArrowLeft /> Voltar
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Vendas no mês" value={formatMoney(mes?.vendas)} icon={<Wallet />} tone="info" hint={`${mes?.registros ?? 0} lançamento(s)`} />
        <StatCard label="Faltas no mês" value={formatMoney(mes?.faltas)} icon={<Wallet />} tone="danger" hint="Valores negativos não compensam sobras" />
        <StatCard label="Sobras no mês" value={formatMoney(mes?.sobras)} icon={<Wallet />} tone="warning" hint="Valores positivos apurados" />
        <StatCard
          label="Divergências abertas"
          value={abertasRows[0]?.total ?? 0}
          icon={<Building2 />}
          tone={(abertasRows[0]?.total ?? 0) > 0 ? "warning" : "success"}
          href={`/divergencias?empresa=${empresaId}`}
          hint="Financeiras e de estoque"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-1">
          <SectionTitle>Informações cadastrais</SectionTitle>
          <dl className="mt-3 space-y-2 text-xs">
            <InfoLinha icon={<Building2 className="size-3.5" />} label="Código" valor={empresa.codigo} />
            <InfoLinha icon={<Building2 className="size-3.5" />} label="CNPJ" valor={empresa.cnpj ?? "—"} />
            <InfoLinha icon={<Phone className="size-3.5" />} label="Telefone" valor={empresa.telefone ?? "—"} />
            <InfoLinha icon={<Mail className="size-3.5" />} label="E-mail" valor={empresa.email ?? "—"} />
            <InfoLinha icon={<MapPin className="size-3.5" />} label="Endereço" valor={[empresa.endereco, empresa.cidade, empresa.estado].filter(Boolean).join(", ") || "—"} />
            <InfoLinha icon={<UserRound className="size-3.5" />} label="Responsável" valor={empresa.responsavelNome ?? "—"} />
            <InfoLinha icon={<CalendarDays className="size-3.5" />} label="Início" valor={formatDateBR(empresa.dataInicio)} />
          </dl>
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
            {empresa.modulos?.caixa ? <Badge variant="outline" className="gap-1"><Wallet className="size-3" /> Caixa</Badge> : null}
            {empresa.modulos?.estoque ? <Badge variant="outline" className="gap-1"><Boxes className="size-3" /> Estoque</Badge> : null}
          </div>
          {empresa.observacoes ? <p className="mt-3 rounded-lg bg-muted/50 p-2 text-[11px] leading-relaxed text-muted-foreground">{empresa.observacoes}</p> : null}
        </Card>

        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <SectionTitle>Últimos lançamentos de caixa</SectionTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/caixa/historico?empresa=${empresaId}`}>Histórico completo</Link>
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Data</th>
                  <th className="px-3 py-2 text-right font-semibold">Vendas</th>
                  <th className="px-3 py-2 text-right font-semibold">Final sistema</th>
                  <th className="px-3 py-2 text-right font-semibold">Declarado</th>
                  <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                  <th className="px-3 py-2 text-left font-semibold">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {ultimosCaixa.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">Nenhum lançamento registrado.</td>
                  </tr>
                ) : (
                  ultimosCaixa.map((registro) => (
                    <tr key={registro.id} className="border-t border-border/60 hover:bg-muted/30">
                      <td className="px-3 py-2 tabular">{formatDateBR(registro.data)}</td>
                      <td className="px-3 py-2 text-right tabular">{formatMoney(registro.vendas)}</td>
                      <td className="px-3 py-2 text-right tabular">{formatMoney(registro.saldoFinal)}</td>
                      <td className="px-3 py-2 text-right tabular">{formatMoney(registro.declarado)}</td>
                      <td className="px-3 py-2 text-right tabular">{formatMoneySigned(registro.diferenca)}</td>
                      <td className="px-3 py-2"><StatusBadge value={registro.resultado} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <SectionTitle>Resumo de estoque</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Resumo label="Conferências" valor={estoque?.total ?? 0} />
            <Resumo label="OK" valor={estoque?.ok ?? 0} tone="success" />
            <Resumo label="Divergentes" valor={estoque?.divergentes ?? 0} tone="danger" />
            <Resumo label="Pendentes" valor={estoque?.pendentes ?? 0} tone="warning" />
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle>Atividade recente (auditoria)</SectionTitle>
          <ul className="mt-3 space-y-2">
            {auditoria.length === 0 ? (
              <li className="text-xs text-muted-foreground">Nenhum registro de auditoria para esta empresa.</li>
            ) : (
              auditoria.map((log) => (
                <li key={log.id} className="flex items-start justify-between gap-3 text-[11px]">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{log.modulo} · {log.acao.replaceAll("_", " ")}</p>
                    <p className="text-muted-foreground">{log.usuario ?? "Sistema"}</p>
                  </div>
                  <span className="shrink-0 text-muted-foreground">{formatDateTimeBR(log.criadoEm)}</span>
                </li>
              ))
            )}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function InfoLinha({ icon, label, valor }: { icon: React.ReactNode; label: string; valor: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words text-foreground">{valor}</span>
    </div>
  );
}

function Resumo({ label, valor, tone }: { label: string; valor: number; tone?: "success" | "danger" | "warning" }) {
  const cores = {
    success: "bg-success-soft text-success",
    danger: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning",
  } as const;
  return (
    <div className="rounded-lg border border-border p-2 text-center">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={tone ? `mt-1 inline-flex min-w-8 justify-center rounded px-1.5 text-sm font-semibold tabular ${cores[tone]}` : "mt-1 text-sm font-semibold tabular"}>{valor}</p>
    </div>
  );
}
