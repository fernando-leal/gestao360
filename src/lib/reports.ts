import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AuthUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatDateBR, formatDateTimeBR, todayISO } from "@/lib/dates";
import { formatMoney, formatQuantity } from "@/lib/format";
import { RESULTADO_LABEL, SITUACAO_ESTOQUE_LABEL } from "@/lib/constants";

export type ReportTipo = "financeiro" | "estoque" | "consolidado" | "empresas";

export type ReportFiltros = {
  de: string;
  ate: string;
  empresaId?: number | null;
};

export type ReportTabela = {
  titulo: string;
  headers: string[];
  rows: (string | number)[][];
  align?: ("left" | "right")[];
};

export type ReportData = {
  tipo: ReportTipo;
  titulo: string;
  sistema: string;
  periodo: string;
  empresas: string;
  usuario: string;
  geradoEm: string;
  resumo: { label: string; valor: string }[];
  tabelas: ReportTabela[];
  nomeArquivo: string;
};

function money(v: string | number | null | undefined) {
  return v === null || v === undefined || v === "" ? "" : formatMoney(v);
}

function assinar(rows: { resultado: string; diferenca: string | null }[]) {
  let faltas = 0;
  let sobras = 0;
  for (const r of rows) {
    const valor = Number(r.diferenca ?? 0);
    if (r.resultado === "falta") faltas += Math.abs(valor);
    else if (r.resultado === "sobra") sobras += valor;
  }
  return { faltas, sobras };
}

async function base(user: AuthUser) {
  const settings = await getSettings();
  return {
    sistema: settings["sistema.nome"] ?? "Gestão360",
    usuario: user.nome,
  };
}

export async function carregarRelatorio(tipo: ReportTipo, user: AuthUser, filtros: ReportFiltros): Promise<ReportData> {
  const { db } = await getDb();
  const { sistema, usuario } = await base(user);
  const idsEmpresas = filtros.empresaId && user.empresas.some((e) => e.id === filtros.empresaId)
    ? [filtros.empresaId]
    : user.empresas.map((e) => e.id);
  const empresasLabel = filtros.empresaId
    ? user.empresas.find((e) => e.id === filtros.empresaId)?.nomeFantasia ?? "Empresa"
    : `Todas as empresas autorizadas (${idsEmpresas.length})`;
  const periodo = `${formatDateBR(filtros.de)} a ${formatDateBR(filtros.ate)}`;
  const geradoEm = formatDateTimeBR(new Date());

  if (tipo === "financeiro") {
    const rows = idsEmpresas.length
      ? await db
          .select({
            empresaId: schema.empresas.id,
            codigo: schema.empresas.codigo,
            empresa: schema.empresas.nomeFantasia,
            data: schema.livroCaixa.data,
            inicial: schema.livroCaixa.saldoInicial,
            vendas: schema.livroCaixa.vendas,
            recebimentos: schema.livroCaixa.recebimentos,
            repasses: schema.livroCaixa.repasses,
            despesas: schema.livroCaixa.despesas,
            final: schema.livroCaixa.saldoFinal,
            declarado: schema.livroCaixa.declarado,
            diferenca: schema.livroCaixa.diferenca,
            resultado: schema.livroCaixa.resultado,
            situacao: schema.livroCaixa.situacaoOperacional,
          })
          .from(schema.livroCaixa)
          .innerJoin(schema.empresas, eq(schema.empresas.id, schema.livroCaixa.empresaId))
          .where(
            and(
              inArray(schema.livroCaixa.empresaId, idsEmpresas),
              gte(schema.livroCaixa.data, filtros.de),
              lte(schema.livroCaixa.data, filtros.ate),
            ),
          )
          .orderBy(schema.livroCaixa.data, schema.empresas.codigo)
      : [];

    const totals = rows.reduce(
      (acc, r) => {
        acc.vendas += Number(r.vendas ?? 0);
        acc.recebimentos += Number(r.recebimentos ?? 0);
        acc.repasses += Number(r.repasses ?? 0);
        acc.despesas += Number(r.despesas ?? 0);
        return acc;
      },
      { vendas: 0, recebimentos: 0, repasses: 0, despesas: 0 },
    );
    const { faltas, sobras } = assinar(rows);

    const porEmpresa = new Map<string, { empresa: string; registros: number; vendas: number; recebimentos: number; repasses: number; despesas: number; faltas: number; sobras: number }>();
    for (const r of rows) {
      const chave = `${r.codigo}`;
      const atual = porEmpresa.get(chave) ?? { empresa: `${r.codigo} · ${r.empresa}`, registros: 0, vendas: 0, recebimentos: 0, repasses: 0, despesas: 0, faltas: 0, sobras: 0 };
      atual.registros++;
      atual.vendas += Number(r.vendas ?? 0);
      atual.recebimentos += Number(r.recebimentos ?? 0);
      atual.repasses += Number(r.repasses ?? 0);
      atual.despesas += Number(r.despesas ?? 0);
      if (r.resultado === "falta") atual.faltas += Math.abs(Number(r.diferenca ?? 0));
      if (r.resultado === "sobra") atual.sobras += Number(r.diferenca ?? 0);
      porEmpresa.set(chave, atual);
    }

    return {
      tipo,
      titulo: "Relatório financeiro — livro caixa",
      sistema,
      periodo,
      empresas: empresasLabel,
      usuario,
      geradoEm,
      resumo: [
        { label: "Lançamentos", valor: String(rows.length) },
        { label: "Vendas", valor: formatMoney(totals.vendas) },
        { label: "Recebimentos", valor: formatMoney(totals.recebimentos) },
        { label: "Repasses", valor: formatMoney(totals.repasses) },
        { label: "Despesas", valor: formatMoney(totals.despesas) },
        { label: "Faltas", valor: formatMoney(faltas) },
        { label: "Sobras", valor: formatMoney(sobras) },
      ],
      tabelas: [
        {
          titulo: "Resumo por empresa",
          headers: ["Empresa", "Lançamentos", "Vendas", "Recebimentos", "Repasses", "Despesas", "Faltas", "Sobras"],
          align: ["left", "right", "right", "right", "right", "right", "right", "right"],
          rows: [...porEmpresa.values()].map((e) => [
            e.empresa,
            e.registros,
            formatMoney(e.vendas),
            formatMoney(e.recebimentos),
            formatMoney(e.repasses),
            formatMoney(e.despesas),
            formatMoney(e.faltas),
            formatMoney(e.sobras),
          ]),
        },
        {
          titulo: "Lançamentos",
          headers: ["Data", "Empresa", "Inicial", "Vendas", "Recebim.", "Repasses", "Despesas", "Final sistema", "Declarado", "Diferença", "Resultado", "Situação"],
          align: ["left", "left", "right", "right", "right", "right", "right", "right", "right", "right", "left", "left"],
          rows: rows.map((r) => [
            formatDateBR(r.data),
            `${r.codigo} · ${r.empresa}`,
            money(r.inicial),
            money(r.vendas),
            money(r.recebimentos),
            money(r.repasses),
            money(r.despesas),
            money(r.final),
            money(r.declarado),
            money(r.diferenca),
            RESULTADO_LABEL[r.resultado] ?? r.resultado,
            r.situacao.replaceAll("_", " "),
          ]),
        },
      ],
      nomeArquivo: `relatorio-financeiro-${filtros.de}-a-${filtros.ate}`,
    };
  }

  if (tipo === "estoque") {
    const rows = idsEmpresas.length
      ? await db
          .select({
            empresaId: schema.empresas.id,
            codigo: schema.empresas.codigo,
            empresa: schema.empresas.nomeFantasia,
            data: schema.conferenciasEstoque.data,
            produto: schema.produtos.nome,
            unidade: schema.conferenciasEstoque.unidade,
            casas: schema.produtos.casasDecimais,
            fisico: schema.conferenciasEstoque.estoqueFisico,
            sistema: schema.conferenciasEstoque.estoqueSistema,
            diferenca: schema.conferenciasEstoque.diferenca,
            situacao: schema.conferenciasEstoque.situacao,
            classificacao: schema.conferenciasEstoque.classificacao,
          })
          .from(schema.conferenciasEstoque)
          .innerJoin(schema.empresas, eq(schema.empresas.id, schema.conferenciasEstoque.empresaId))
          .innerJoin(schema.produtos, eq(schema.produtos.id, schema.conferenciasEstoque.produtoId))
          .where(
            and(
              inArray(schema.conferenciasEstoque.empresaId, idsEmpresas),
              gte(schema.conferenciasEstoque.data, filtros.de),
              lte(schema.conferenciasEstoque.data, filtros.ate),
            ),
          )
          .orderBy(schema.conferenciasEstoque.data, schema.empresas.codigo, schema.produtos.nome)
      : [];

    const ok = rows.filter((r) => r.situacao === "ok").length;
    const divergentes = rows.filter((r) => r.situacao === "divergente").length;
    const pendentes = rows.filter((r) => r.situacao === "pendente").length;
    const faltas = rows.filter((r) => r.classificacao === "falta").length;
    const sobras = rows.filter((r) => r.classificacao === "sobra").length;

    return {
      tipo,
      titulo: "Relatório de estoque — conferências",
      sistema,
      periodo,
      empresas: empresasLabel,
      usuario,
      geradoEm,
      resumo: [
        { label: "Conferências", valor: String(rows.length) },
        { label: "OK", valor: String(ok) },
        { label: "Divergentes", valor: String(divergentes) },
        { label: "Pendentes", valor: String(pendentes) },
        { label: "Faltas", valor: String(faltas) },
        { label: "Sobras", valor: String(sobras) },
      ],
      tabelas: [
        {
          titulo: "Conferências de estoque",
          headers: ["Data", "Empresa", "Produto", "Un.", "Físico", "Sistema", "Diferença", "Situação"],
          align: ["left", "left", "left", "left", "right", "right", "right", "left"],
          rows: rows.map((r) => [
            formatDateBR(r.data),
            `${r.codigo} · ${r.empresa}`,
            r.produto,
            r.unidade,
            formatQuantity(r.fisico, r.casas),
            formatQuantity(r.sistema, r.casas),
            r.diferenca === null ? "" : `${Number(r.diferenca) > 0 ? "+" : ""}${formatQuantity(r.diferenca, r.casas)}`,
            `${SITUACAO_ESTOQUE_LABEL[r.situacao] ?? r.situacao}${r.classificacao !== "sem_divergencia" ? ` (${r.classificacao})` : ""}`,
          ]),
        },
      ],
      nomeArquivo: `relatorio-estoque-${filtros.de}-a-${filtros.ate}`,
    };
  }

  if (tipo === "consolidado") {
    const [caixa, estoque, divergencias] = await Promise.all([
      idsEmpresas.length
        ? db
            .select({
              empresaId: schema.livroCaixa.empresaId,
              registros: sql<number>`count(*)::int`,
              vendas: sql<string>`coalesce(sum(${schema.livroCaixa.vendas}), 0)`,
              recebimentos: sql<string>`coalesce(sum(${schema.livroCaixa.recebimentos}), 0)`,
              repasses: sql<string>`coalesce(sum(${schema.livroCaixa.repasses}), 0)`,
              despesas: sql<string>`coalesce(sum(${schema.livroCaixa.despesas}), 0)`,
              faltas: sql<string>`coalesce(sum(abs(${schema.livroCaixa.diferenca})) FILTER (WHERE ${schema.livroCaixa.resultado} = 'falta'), 0)`,
              sobras: sql<string>`coalesce(sum(${schema.livroCaixa.diferenca}) FILTER (WHERE ${schema.livroCaixa.resultado} = 'sobra'), 0)`,
            })
            .from(schema.livroCaixa)
            .where(
              and(
                inArray(schema.livroCaixa.empresaId, idsEmpresas),
                gte(schema.livroCaixa.data, filtros.de),
                lte(schema.livroCaixa.data, filtros.ate),
              ),
            )
            .groupBy(schema.livroCaixa.empresaId)
        : [],
      idsEmpresas.length
        ? db
            .select({
              empresaId: schema.conferenciasEstoque.empresaId,
              conferencias: sql<number>`count(*)::int`,
              divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
              pendentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'pendente')::int`,
            })
            .from(schema.conferenciasEstoque)
            .where(
              and(
                inArray(schema.conferenciasEstoque.empresaId, idsEmpresas),
                gte(schema.conferenciasEstoque.data, filtros.de),
                lte(schema.conferenciasEstoque.data, filtros.ate),
              ),
            )
            .groupBy(schema.conferenciasEstoque.empresaId)
        : [],
      idsEmpresas.length
        ? db
            .select({ empresaId: schema.divergencias.empresaId, abertas: sql<number>`count(*)::int` })
            .from(schema.divergencias)
            .where(
              and(
                inArray(schema.divergencias.empresaId, idsEmpresas),
                inArray(schema.divergencias.situacao, ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada"]),
              ),
            )
            .groupBy(schema.divergencias.empresaId)
        : [],
    ]);

    const caixaMap = new Map(caixa.map((c) => [c.empresaId, c]));
    const estoqueMap = new Map(estoque.map((e) => [e.empresaId, e]));
    const divMap = new Map(divergencias.map((d) => [d.empresaId, d.abertas]));
    const linhas = user.empresas
      .filter((e) => idsEmpresas.includes(e.id))
      .map((empresa) => {
        const c = caixaMap.get(empresa.id);
        const e = estoqueMap.get(empresa.id);
        return [
          `${empresa.codigo} · ${empresa.nomeFantasia}`,
          c?.registros ?? 0,
          formatMoney(Number(c?.vendas ?? 0)),
          formatMoney(Number(c?.faltas ?? 0)),
          formatMoney(Number(c?.sobras ?? 0)),
          e?.conferencias ?? 0,
          e?.divergentes ?? 0,
          divMap.get(empresa.id) ?? 0,
        ] as (string | number)[];
      });

    return {
      tipo,
      titulo: "Relatório consolidado por empresa",
      sistema,
      periodo,
      empresas: empresasLabel,
      usuario,
      geradoEm,
      resumo: [
        { label: "Empresas", valor: String(linhas.length) },
        { label: "Vendas no período", valor: formatMoney(caixa.reduce((a, c) => a + Number(c.vendas ?? 0), 0)) },
        { label: "Faltas no período", valor: formatMoney(caixa.reduce((a, c) => a + Number(c.faltas ?? 0), 0)) },
        { label: "Sobras no período", valor: formatMoney(caixa.reduce((a, c) => a + Number(c.sobras ?? 0), 0)) },
      ],
      tabelas: [
        {
          titulo: "Consolidado por empresa",
          headers: ["Empresa", "Lançamentos", "Vendas", "Faltas", "Sobras", "Conferências", "Diverg. estoque", "Diverg. abertas"],
          align: ["left", "right", "right", "right", "right", "right", "right", "right"],
          rows: linhas,
        },
      ],
      nomeArquivo: `relatorio-consolidado-${filtros.de}-a-${filtros.ate}`,
    };
  }

  // empresas
  const rows = await db
    .select({
      id: schema.empresas.id,
      codigo: schema.empresas.codigo,
      nome: schema.empresas.nomeFantasia,
      cidade: schema.empresas.cidade,
      estado: schema.empresas.estado,
      ativo: schema.empresas.ativo,
      modulos: schema.empresas.modulos,
      caixa: sql<number>`(select count(*)::int from ${schema.livroCaixa} lc where lc.empresa_id = ${schema.empresas.id})`,
      estoque: sql<number>`(select count(*)::int from ${schema.conferenciasEstoque} ce where ce.empresa_id = ${schema.empresas.id})`,
      abertas: sql<number>`(select count(*)::int from ${schema.divergencias} d where d.empresa_id = ${schema.empresas.id} and d.situacao in ('identificada','aguardando_analise','aguardando_retorno','em_tratamento','justificada'))`,
    })
    .from(schema.empresas)
    .where(idsEmpresas.length ? inArray(schema.empresas.id, idsEmpresas) : sql`false`)
    .orderBy(schema.empresas.codigo);

  return {
    tipo: "empresas",
    titulo: "Relatório de empresas e lojas",
    sistema,
    periodo: "Cadastro atual",
    empresas: empresasLabel,
    usuario,
    geradoEm,
    resumo: [
      { label: "Empresas", valor: String(rows.length) },
      { label: "Ativas", valor: String(rows.filter((r) => r.ativo).length) },
      { label: "Inativas", valor: String(rows.filter((r) => !r.ativo).length) },
      { label: "Divergências abertas", valor: String(rows.reduce((a, r) => a + r.abertas, 0)) },
    ],
    tabelas: [
      {
        titulo: "Empresas",
        headers: ["Código", "Nome", "Cidade/UF", "Status", "Caixa", "Estoque", "Diverg. abertas"],
        align: ["left", "left", "left", "left", "right", "right", "right"],
        rows: rows.map((r) => [
          r.codigo,
          r.nome,
          [r.cidade, r.estado].filter(Boolean).join("/") || "",
          r.ativo ? "Ativa" : "Inativa",
          r.modulos?.caixa ? r.caixa : "—",
          r.modulos?.estoque ? r.estoque : "—",
          r.abertas,
        ]),
      },
    ],
    nomeArquivo: `relatorio-empresas-${todayISO()}`,
  };
}
