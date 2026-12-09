import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, hasPermission, type AuthUser } from "@/lib/auth";
import { auditar } from "@/lib/audit";
import { notificar } from "@/lib/notifications";
import { getSettings } from "@/lib/settings";
import { SITUACAO_DIVERGENCIA_LABEL } from "@/lib/constants";

export type SituacaoDivergencia = "identificada" | "aguardando_analise" | "aguardando_retorno" | "em_tratamento" | "justificada" | "resolvida" | "encerrada";

const TRANSICOES: Record<SituacaoDivergencia, SituacaoDivergencia[]> = {
  identificada: ["aguardando_analise", "em_tratamento", "justificada", "resolvida", "encerrada"],
  aguardando_analise: ["aguardando_retorno", "em_tratamento", "justificada", "resolvida"],
  aguardando_retorno: ["em_tratamento", "justificada", "resolvida"],
  em_tratamento: ["justificada", "resolvida", "encerrada"],
  justificada: ["em_tratamento", "resolvida", "encerrada"],
  resolvida: ["encerrada"],
  encerrada: ["resolvida"],
};

function permissaoDaTransicao(situacao: SituacaoDivergencia) {
  return ["justificada", "resolvida", "encerrada"].includes(situacao) ? "divergencias.resolver" : "divergencias.tratar";
}

function transicoesDoFluxo(situacao: SituacaoDivergencia, completo: boolean) {
  return TRANSICOES[situacao].filter((destino) =>
    completo || (destino !== "aguardando_analise" && destino !== "aguardando_retorno"),
  );
}

export type DivergenciaDetalhe = {
  id: number;
  numero: string;
  tipo: "financeira" | "estoque";
  empresaId: number;
  empresaCodigo: string;
  empresaNome: string;
  dataRef: string;
  valorDiferenca: string;
  situacao: SituacaoDivergencia;
  descricao: string | null;
  justificativa: string | null;
  correcao: string | null;
  responsavel: string | null;
  abertaEm: string;
  resolvidaEm: string | null;
  produto: string | null;
  unidade: string | null;
  casaDecimais: number;
  origem: string;
  proximasSituacoes: SituacaoDivergencia[];
  exigirJustificativa: boolean;
  historico: { id: number; situacaoAnterior: string | null; situacaoNova: string | null; observacao: string | null; usuario: string | null; criadoEm: string }[];
};

export async function carregarDivergencia(user: AuthUser, id: number): Promise<DivergenciaDetalhe> {
  const { db } = await getDb();
  const rows = await db
    .select({
      divergencia: schema.divergencias,
      empresaCodigo: schema.empresas.codigo,
      empresaNome: schema.empresas.nomeFantasia,
      responsavel: schema.usuarios.nome,
      produto: schema.produtos.nome,
      unidade: schema.produtos.unidade,
      casas: schema.produtos.casasDecimais,
    })
    .from(schema.divergencias)
    .innerJoin(schema.empresas, eq(schema.empresas.id, schema.divergencias.empresaId))
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.divergencias.responsavelId))
    .leftJoin(schema.produtos, eq(schema.produtos.id, schema.divergencias.produtoId))
    .where(eq(schema.divergencias.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) throw new ApiError(404, "Divergência não encontrada.");
  if (!user.empresas.some((e) => e.id === row.divergencia.empresaId)) throw new ApiError(403, "Divergência fora do seu escopo de empresas.");

  const historico = await db
    .select({
      id: schema.historicoDivergencias.id,
      situacaoAnterior: schema.historicoDivergencias.situacaoAnterior,
      situacaoNova: schema.historicoDivergencias.situacaoNova,
      observacao: schema.historicoDivergencias.observacao,
      usuario: schema.usuarios.nome,
      criadoEm: schema.historicoDivergencias.criadoEm,
    })
    .from(schema.historicoDivergencias)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.historicoDivergencias.usuarioId))
    .where(eq(schema.historicoDivergencias.divergenciaId, id))
    .orderBy(desc(schema.historicoDivergencias.criadoEm));

  const settings = await getSettings();
  return {
    id: row.divergencia.id,
    numero: row.divergencia.numero,
    tipo: row.divergencia.tipo,
    empresaId: row.divergencia.empresaId,
    empresaCodigo: row.empresaCodigo,
    empresaNome: row.empresaNome,
    dataRef: row.divergencia.dataRef,
    valorDiferenca: row.divergencia.valorDiferenca,
    situacao: row.divergencia.situacao,
    descricao: row.divergencia.descricao,
    justificativa: row.divergencia.justificativa,
    correcao: row.divergencia.correcao,
    responsavel: row.responsavel,
    abertaEm: row.divergencia.abertaEm.toISOString(),
    resolvidaEm: row.divergencia.resolvidaEm ? row.divergencia.resolvidaEm.toISOString() : null,
    produto: row.produto,
    unidade: row.unidade,
    casaDecimais: row.casas ?? 0,
    origem: row.divergencia.livroCaixaId ? "Livro caixa" : row.divergencia.conferenciaEstoqueId ? "Conferência de estoque" : "Manual",
    proximasSituacoes: transicoesDoFluxo(row.divergencia.situacao, settings["divergencias.fluxo_completo"])
      .filter((destino) => hasPermission(user, permissaoDaTransicao(destino))),
    exigirJustificativa: settings["divergencias.exigir_justificativa"],
    historico: historico.map((h) => ({
      id: h.id,
      situacaoAnterior: h.situacaoAnterior,
      situacaoNova: h.situacaoNova,
      observacao: h.observacao,
      usuario: h.usuario,
      criadoEm: h.criadoEm.toISOString(),
    })),
  };
}

export async function atualizarDivergencia(
  user: AuthUser,
  id: number,
  input: { situacao: SituacaoDivergencia; justificativa?: string | null; correcao?: string | null; observacao?: string | null },
  ip?: string | null,
) {
  const { db } = await getDb();
  const settings = await getSettings();
  const rows = await db.select().from(schema.divergencias).where(eq(schema.divergencias.id, id)).limit(1);
  const antes = rows[0];
  if (!antes) throw new ApiError(404, "Divergência não encontrada.");
  if (!user.empresas.some((e) => e.id === antes.empresaId)) throw new ApiError(403, "Divergência fora do seu escopo de empresas.");

  if (!hasPermission(user, permissaoDaTransicao(input.situacao))) {
    throw new ApiError(403, "Seu perfil não permite esta mudança de situação.");
  }
  const permitidas = transicoesDoFluxo(antes.situacao, settings["divergencias.fluxo_completo"]);
  if (!permitidas.includes(input.situacao)) {
    throw new ApiError(
      400,
      `Não é possível alterar de "${SITUACAO_DIVERGENCIA_LABEL[antes.situacao] ?? antes.situacao}" para "${SITUACAO_DIVERGENCIA_LABEL[input.situacao] ?? input.situacao}".`,
    );
  }
  const resolvendo = input.situacao === "resolvida" || input.situacao === "encerrada";
  const exigirJustificativa = settings["divergencias.exigir_justificativa"];
  if ((exigirJustificativa || resolvendo) && !(input.justificativa && input.justificativa.trim().length >= 5)) {
    throw new ApiError(400, "Informe uma justificativa com pelo menos 5 caracteres.");
  }
  if (resolvendo && !input.correcao && !antes.correcao) {
    throw new ApiError(400, "Descreva a correção aplicada antes de resolver a divergência.");
  }

  const [atualizada] = await db
    .update(schema.divergencias)
    .set({
      situacao: input.situacao,
      justificativa: input.justificativa?.trim() || antes.justificativa,
      correcao: input.correcao?.trim() || antes.correcao,
      responsavelId: user.id,
      resolvidaEm: resolvendo ? new Date() : null,
      atualizadoEm: new Date(),
    })
    .where(eq(schema.divergencias.id, id))
    .returning();

  await db.insert(schema.historicoDivergencias).values({
    divergenciaId: id,
    situacaoAnterior: antes.situacao,
    situacaoNova: input.situacao,
    observacao: input.observacao?.trim() || input.justificativa?.trim() || null,
    usuarioId: user.id,
  });

  await auditar({
    usuarioId: user.id,
    empresaId: antes.empresaId,
    modulo: "divergências",
    acao: "divergencia_atualizada",
    entidade: "divergencia",
    entidadeId: id,
    valoresAntes: { situacao: antes.situacao, justificativa: antes.justificativa, correcao: antes.correcao },
    valoresDepois: { situacao: input.situacao, justificativa: input.justificativa ?? antes.justificativa, correcao: input.correcao ?? antes.correcao },
    justificativa: input.justificativa ?? null,
    ip,
  });

  if (resolvendo) {
    await notificar({
      empresaId: antes.empresaId,
      tipo: "divergencia",
      titulo: "Divergência resolvida",
      mensagem: `A divergência ${antes.numero} foi ${input.situacao === "encerrada" ? "encerrada" : "resolvida"}.`,
      link: `/divergencias?id=${id}`,
      chave: `divergencia-resolvida-${id}-${Date.now()}`,
      excluirUsuarioId: user.id,
    });
  }

  return atualizada;
}

export async function resumoDivergencias(user: AuthUser, empresaIds: number[]) {
  if (empresaIds.length === 0) return { total: 0, abertas: 0, financeiras: 0, estoque: 0, resolvidas: 0 };
  const { db } = await getDb();
  const rows = await db
    .select({
      total: sql<number>`count(*)::int`,
      abertas: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.situacao} IN ('identificada','aguardando_analise','aguardando_retorno','em_tratamento','justificada'))::int`,
      financeiras: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'financeira')::int`,
      estoque: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.tipo} = 'estoque')::int`,
      resolvidas: sql<number>`count(*) FILTER (WHERE ${schema.divergencias.situacao} IN ('resolvida','encerrada'))::int`,
    })
    .from(schema.divergencias)
    .where(inArray(schema.divergencias.empresaId, empresaIds));
  return rows[0] ?? { total: 0, abertas: 0, financeiras: 0, estoque: 0, resolvidas: 0 };
}
