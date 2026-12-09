import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDaysISO, startOfMonthISO, todayISO } from "./dates";
import type { AuthUser } from "./auth";

export type DashboardResumo = {
  hoje: string;
  empresas: { total: number; ativas: number };
  caixaHoje: {
    previstas: number;
    concluidas: number;
    registros: number;
    semDivergencia: number;
    faltas: number;
    sobras: number;
    pendentes: number;
    valorFaltas: number;
    valorSobras: number;
  };
  caixaMes: {
    vendas: number;
    recebimentos: number;
    repasses: number;
    despesas: number;
    faltas: number;
    sobras: number;
    registros: number;
  };
  estoqueHoje: {
    previstas: number;
    concluidas: number;
    conferencias: number;
    divergentes: number;
    ok: number;
    pendentes: number;
  };
  divergencias: {
    abertas: number;
    financeiras: number;
    estoque: number;
    valorFinanceiro: number;
  };
  pendencias: {
    caixa: number;
    estoque: number;
    atrasadas: number;
  };
  serie: { data: string; faltas: number; sobras: number; vendas: number }[];
  ranking: {
    empresaId: number;
    codigo: string;
    nomeFantasia: string;
    faltas: number;
    sobras: number;
    valorFaltas: number;
    valorSobras: number;
    abertas: number;
    pendencias: number;
  }[];
};

function n(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function carregarDashboard(user: AuthUser): Promise<DashboardResumo> {
  const { db } = await getDb();
  const hoje = todayISO();
  const inicioMes = startOfMonthISO(hoje);
  const inicioSerie = addDaysISO(hoje, -29);
  const ids = user.empresaSelecionadaId ? [user.empresaSelecionadaId] : user.empresas.map((e) => e.id);

  const vazio: DashboardResumo = {
    hoje,
    empresas: { total: 0, ativas: 0 },
    caixaHoje: { previstas: 0, concluidas: 0, registros: 0, semDivergencia: 0, faltas: 0, sobras: 0, pendentes: 0, valorFaltas: 0, valorSobras: 0 },
    caixaMes: { vendas: 0, recebimentos: 0, repasses: 0, despesas: 0, faltas: 0, sobras: 0, registros: 0 },
    estoqueHoje: { previstas: 0, concluidas: 0, conferencias: 0, divergentes: 0, ok: 0, pendentes: 0 },
    divergencias: { abertas: 0, financeiras: 0, estoque: 0, valorFinanceiro: 0 },
    pendencias: { caixa: 0, estoque: 0, atrasadas: 0 },
    serie: [],
    ranking: [],
  };
  if (ids.length === 0) return vazio;

  const empresasRows = await db
    .select({
      total: sql<number>`count(*)::int`,
      ativas: sql<number>`count(*) FILTER (WHERE ${schema.empresas.ativo})::int`,
    })
    .from(schema.empresas)
    .where(inArray(schema.empresas.id, ids));

  const caixaHojeRows = await db
    .select({
      registros: sql<number>`count(*)::int`,
      semDivergencia: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sem_divergencia')::int`,
      faltas: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta')::int`,
      sobras: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra')::int`,
      pendentes: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'pendente')::int`,
      valorFaltas: sql<string>`coalesce(sum(abs(${schema.livroCaixa.diferenca})) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta'), 0)`,
      valorSobras: sql<string>`coalesce(sum(${schema.livroCaixa.diferenca}) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra'), 0)`,
    })
    .from(schema.livroCaixa)
    .where(and(inArray(schema.livroCaixa.empresaId, ids), eq(schema.livroCaixa.data, hoje)));

  const prevCaixaRows = await db
    .select({
      previstas: sql<number>`count(*)::int`,
      concluidas: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasPrevistas.concluidaEm} IS NOT NULL)::int`,
    })
    .from(schema.conferenciasPrevistas)
    .where(and(inArray(schema.conferenciasPrevistas.empresaId, ids), eq(schema.conferenciasPrevistas.modulo, "caixa"), eq(schema.conferenciasPrevistas.data, hoje), isNull(schema.conferenciasPrevistas.suspensaEm)));

  const caixaMesRows = await db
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
    .where(and(inArray(schema.livroCaixa.empresaId, ids), gte(schema.livroCaixa.data, inicioMes), lte(schema.livroCaixa.data, hoje)));

  const prevEstoqueRows = await db
    .select({
      previstas: sql<number>`count(*)::int`,
      concluidas: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasPrevistas.concluidaEm} IS NOT NULL)::int`,
    })
    .from(schema.conferenciasPrevistas)
    .where(and(inArray(schema.conferenciasPrevistas.empresaId, ids), eq(schema.conferenciasPrevistas.modulo, "estoque"), eq(schema.conferenciasPrevistas.data, hoje), isNull(schema.conferenciasPrevistas.suspensaEm)));

  const estoqueHojeRows = await db
    .select({
      conferencias: sql<number>`count(*)::int`,
      divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
      ok: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'ok')::int`,
      pendentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'pendente')::int`,
    })
    .from(schema.conferenciasEstoque)
    .where(and(inArray(schema.conferenciasEstoque.empresaId, ids), eq(schema.conferenciasEstoque.data, hoje)));

  const abertas = [
    "identificada",
    "aguardando_analise",
    "aguardando_retorno",
    "em_tratamento",
    "justificada",
  ] as const;
  const divergenciasRows = await db
    .select({
      abertas: sql<number>`count(*)::int`,
      financeiras: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'financeira')::int`,
      estoque: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'estoque')::int`,
      valorFinanceiro: sql<string>`coalesce(sum(abs(${schema.divergencias.valorDiferenca})) FILTER (WHERE ${schema.divergencias.tipo} = 'financeira'), 0)`,
    })
    .from(schema.divergencias)
    .where(and(inArray(schema.divergencias.empresaId, ids), inArray(schema.divergencias.situacao, abertas)));

  const pendentesRows = await db
    .select({
      caixa: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasPrevistas.modulo} = 'caixa')::int`,
      estoque: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasPrevistas.modulo} = 'estoque')::int`,
      atrasadas: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasPrevistas.data} < ${hoje})::int`,
    })
    .from(schema.conferenciasPrevistas)
    .where(
      and(
        inArray(schema.conferenciasPrevistas.empresaId, ids),
        isNull(schema.conferenciasPrevistas.concluidaEm),
        isNull(schema.conferenciasPrevistas.suspensaEm),
        lte(schema.conferenciasPrevistas.data, hoje),
      ),
    );

  const serieRows = await db
    .select({
      data: schema.livroCaixa.data,
      faltas: sql<string>`coalesce(sum(abs(${schema.livroCaixa.diferenca})) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta'), 0)`,
      sobras: sql<string>`coalesce(sum(${schema.livroCaixa.diferenca}) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra'), 0)`,
      vendas: sql<string>`coalesce(sum(${schema.livroCaixa.vendas}), 0)`,
    })
    .from(schema.livroCaixa)
    .where(and(inArray(schema.livroCaixa.empresaId, ids), gte(schema.livroCaixa.data, inicioSerie), lte(schema.livroCaixa.data, hoje)))
    .groupBy(schema.livroCaixa.data)
    .orderBy(schema.livroCaixa.data);

  const rankingRows = await db
    .select({
      empresaId: schema.empresas.id,
      codigo: schema.empresas.codigo,
      nomeFantasia: schema.empresas.nomeFantasia,
      faltas: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta')::int`,
      sobras: sql<number>`count(*) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra')::int`,
      valorFaltas: sql<string>`coalesce(sum(abs(${schema.livroCaixa.diferenca})) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta'), 0)`,
      valorSobras: sql<string>`coalesce(sum(${schema.livroCaixa.diferenca}) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra'), 0)`,
    })
    .from(schema.empresas)
    .leftJoin(
      schema.livroCaixa,
      and(
        eq(schema.livroCaixa.empresaId, schema.empresas.id),
        gte(schema.livroCaixa.data, inicioMes),
        lte(schema.livroCaixa.data, hoje),
      ),
    )
    .where(inArray(schema.empresas.id, ids))
    .groupBy(schema.empresas.id, schema.empresas.codigo, schema.empresas.nomeFantasia)
    .orderBy(schema.empresas.codigo);

  const abertasPorEmpresa = await db
    .select({ empresaId: schema.divergencias.empresaId, total: sql<number>`count(*)::int` })
    .from(schema.divergencias)
    .where(and(inArray(schema.divergencias.empresaId, ids), inArray(schema.divergencias.situacao, abertas)))
    .groupBy(schema.divergencias.empresaId);

  const pendentesPorEmpresa = await db
    .select({ empresaId: schema.conferenciasPrevistas.empresaId, total: sql<number>`count(*)::int` })
    .from(schema.conferenciasPrevistas)
    .where(
      and(
        inArray(schema.conferenciasPrevistas.empresaId, ids),
        isNull(schema.conferenciasPrevistas.concluidaEm),
        isNull(schema.conferenciasPrevistas.suspensaEm),
        lte(schema.conferenciasPrevistas.data, hoje),
      ),
    )
    .groupBy(schema.conferenciasPrevistas.empresaId);

  const abertasMap = new Map(abertasPorEmpresa.map((r) => [r.empresaId, n(r.total)]));
  const pendentesMap = new Map(pendentesPorEmpresa.map((r) => [r.empresaId, n(r.total)]));

  return {
    hoje,
    empresas: { total: n(empresasRows[0]?.total), ativas: n(empresasRows[0]?.ativas) },
    caixaHoje: {
      previstas: n(prevCaixaRows[0]?.previstas),
      concluidas: n(prevCaixaRows[0]?.concluidas),
      registros: n(caixaHojeRows[0]?.registros),
      semDivergencia: n(caixaHojeRows[0]?.semDivergencia),
      faltas: n(caixaHojeRows[0]?.faltas),
      sobras: n(caixaHojeRows[0]?.sobras),
      pendentes: n(caixaHojeRows[0]?.pendentes),
      valorFaltas: n(caixaHojeRows[0]?.valorFaltas),
      valorSobras: n(caixaHojeRows[0]?.valorSobras),
    },
    caixaMes: {
      vendas: n(caixaMesRows[0]?.vendas),
      recebimentos: n(caixaMesRows[0]?.recebimentos),
      repasses: n(caixaMesRows[0]?.repasses),
      despesas: n(caixaMesRows[0]?.despesas),
      faltas: n(caixaMesRows[0]?.faltas),
      sobras: n(caixaMesRows[0]?.sobras),
      registros: n(caixaMesRows[0]?.registros),
    },
    estoqueHoje: {
      previstas: n(prevEstoqueRows[0]?.previstas),
      concluidas: n(prevEstoqueRows[0]?.concluidas),
      conferencias: n(estoqueHojeRows[0]?.conferencias),
      divergentes: n(estoqueHojeRows[0]?.divergentes),
      ok: n(estoqueHojeRows[0]?.ok),
      pendentes: n(estoqueHojeRows[0]?.pendentes),
    },
    divergencias: {
      abertas: n(divergenciasRows[0]?.abertas),
      financeiras: n(divergenciasRows[0]?.financeiras),
      estoque: n(divergenciasRows[0]?.estoque),
      valorFinanceiro: n(divergenciasRows[0]?.valorFinanceiro),
    },
    pendencias: {
      caixa: n(pendentesRows[0]?.caixa),
      estoque: n(pendentesRows[0]?.estoque),
      atrasadas: n(pendentesRows[0]?.atrasadas),
    },
    serie: serieRows.map((r) => ({ data: r.data, faltas: n(r.faltas), sobras: n(r.sobras), vendas: n(r.vendas) })),
    ranking: rankingRows.map((r) => ({
      empresaId: r.empresaId,
      codigo: r.codigo,
      nomeFantasia: r.nomeFantasia,
      faltas: n(r.faltas),
      sobras: n(r.sobras),
      valorFaltas: n(r.valorFaltas),
      valorSobras: n(r.valorSobras),
      abertas: abertasMap.get(r.empresaId) ?? 0,
      pendencias: pendentesMap.get(r.empresaId) ?? 0,
    })),
  };
}
