import Link from "next/link";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { ArrowDownRight, ArrowUpRight, CircleAlert, Clock3, Wallet, Boxes } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { addDaysISO, formatDateBR, isDateISO, todayISO } from "@/lib/dates";
import { formatMoney, formatQuantity } from "@/lib/format";
import { SITUACOES_DIVERGENCIA_ABERTAS } from "@/lib/constants";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/stat-card";
import { DivergenciasClient, type DivergenciaLinha } from "./divergencias-client";

export const metadata = { title: "Central de divergências" };

export default async function DivergenciasPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; tipo?: string; situacao?: string; de?: string; ate?: string; q?: string }>;
}) {
  const user = await requirePermission("divergencias.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : addDaysISO(hoje, -60);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaFiltro = Number(params.empresa) || null;
  const ids = empresaFiltro && user.empresas.some((e) => e.id === empresaFiltro) ? [empresaFiltro] : user.empresas.map((e) => e.id);
  const tipo = params.tipo === "financeira" || params.tipo === "estoque" ? params.tipo : null;
  const SITUACOES = ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada", "resolvida", "encerrada"] as const;
  const situacao = params.situacao && (SITUACOES as readonly string[]).includes(params.situacao) ? params.situacao : null;

  const { db } = await getDb();
  const rows = ids.length
    ? await db
        .select({
          id: schema.divergencias.id,
          numero: schema.divergencias.numero,
          tipo: schema.divergencias.tipo,
          empresaId: schema.empresas.id,
          codigo: schema.empresas.codigo,
          nomeFantasia: schema.empresas.nomeFantasia,
          dataRef: schema.divergencias.dataRef,
          valor: schema.divergencias.valorDiferenca,
          situacao: schema.divergencias.situacao,
          descricao: schema.divergencias.descricao,
          abertaEm: schema.divergencias.abertaEm,
          responsavel: schema.usuarios.nome,
          produto: schema.produtos.nome,
          unidade: schema.produtos.unidade,
          casas: schema.produtos.casasDecimais,
          livroCaixaId: schema.divergencias.livroCaixaId,
          conferenciaId: schema.divergencias.conferenciaEstoqueId,
        })
        .from(schema.divergencias)
        .innerJoin(schema.empresas, eq(schema.empresas.id, schema.divergencias.empresaId))
        .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.divergencias.responsavelId))
        .leftJoin(schema.produtos, eq(schema.produtos.id, schema.divergencias.produtoId))
        .where(
          and(
            inArray(schema.divergencias.empresaId, ids),
            gte(schema.divergencias.dataRef, de),
            lte(schema.divergencias.dataRef, ate),
            tipo ? eq(schema.divergencias.tipo, tipo) : undefined,
            situacao ? eq(schema.divergencias.situacao, situacao as "identificada") : undefined,
          ),
        )
        .orderBy(desc(schema.divergencias.dataRef), desc(schema.divergencias.id))
        .limit(500)
    : [];

  const linhas: DivergenciaLinha[] = rows.map((r) => ({
    id: r.id,
    numero: r.numero,
    tipo: r.tipo,
    empresaId: r.empresaId,
    empresa: `${r.codigo} · ${r.nomeFantasia}`,
    dataRef: r.dataRef,
    valor: r.valor,
    situacao: r.situacao,
    descricao: r.descricao,
    abertaEm: r.abertaEm.toISOString(),
    responsavel: r.responsavel,
    produto: r.produto,
    unidade: r.unidade,
    casas: r.casas ?? 0,
    origem: r.livroCaixaId ? "Caixa" : r.conferenciaId ? "Estoque" : "Manual",
  }));

  const abertas = linhas.filter((l) => SITUACOES_DIVERGENCIA_ABERTAS.includes(l.situacao));
  const faltasFin = abertas.filter((l) => l.tipo === "financeira" && Number(l.valor) < 0).length;
  const sobrasFin = abertas.filter((l) => l.tipo === "financeira" && Number(l.valor) > 0).length;
  const estoqueAbertas = abertas.filter((l) => l.tipo === "estoque").length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Central de divergências"
        description="Acompanhe faltas e sobras financeiras e de estoque. A origem dos valores é preservada; cada mudança de situação gera histórico e auditoria."
        badge={<Badge variant="outline">{abertas.length} em aberto</Badge>}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/estoque/divergencias">Divergências de estoque</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Divergências abertas" value={abertas.length} icon={<CircleAlert />} tone={abertas.length > 0 ? "warning" : "success"} hint="Aguardando tratamento" />
        <StatCard label="Faltas financeiras" value={faltasFin} icon={<ArrowDownRight />} tone="danger" hint="Valores declarados abaixo do sistema" />
        <StatCard label="Sobras financeiras" value={sobrasFin} icon={<ArrowUpRight />} tone="warning" hint="Valores declarados acima do sistema" />
        <StatCard label="Divergências de estoque" value={estoqueAbertas} icon={<Boxes />} tone="info" hint="Faltas ou sobras de produtos" />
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
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Tipo</label>
            <select name="tipo" defaultValue={params.tipo ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todos</option>
              <option value="financeira">Financeira</option>
              <option value="estoque">Estoque</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Situação</label>
            <select name="situacao" defaultValue={params.situacao ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todas</option>
              <option value="identificada">Identificada</option>
              <option value="aguardando_analise">Aguardando análise</option>
              <option value="aguardando_retorno">Aguardando retorno</option>
              <option value="em_tratamento">Em tratamento</option>
              <option value="justificada">Justificada</option>
              <option value="resolvida">Resolvida</option>
              <option value="encerrada">Encerrada</option>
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

      <DivergenciasClient linhas={linhas} podeTratar={user.permissoes.includes("divergencias.tratar")} podeResolver={user.permissoes.includes("divergencias.resolver")} podeAnexar={user.permissoes.includes("anexos.enviar")} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-2 p-3 text-[11px] text-muted-foreground"><Wallet className="size-4 text-primary" /> Faltas e sobras financeiras usam valores em reais.</Card>
        <Card className="flex items-center gap-2 p-3 text-[11px] text-muted-foreground"><Boxes className="size-4 text-primary" /> Divergências de estoque respeitam a unidade e as casas decimais do produto.</Card>
        <Card className="flex items-center gap-2 p-3 text-[11px] text-muted-foreground"><Clock3 className="size-4 text-primary" /> O histórico preserva a situação anterior e a nova em cada alteração.</Card>
      </div>
    </div>
  );
}
