import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AuthUser } from "@/lib/auth";
import { ApiError, hasPermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { calcularEstoque } from "@/lib/calc";
import { parseQuantityInput } from "@/lib/format";
import { CLASSIFICACAO_ESTOQUE_LABEL } from "@/lib/constants";
import { auditar } from "@/lib/audit";
import { notificar } from "@/lib/notifications";
import { isDateISO } from "@/lib/dates";
import { verificarPeriodoAberto } from "./fechamentos";

export type EstoqueEntrada = {
  empresaId: number;
  produtoId: number;
  data: string;
  estoqueFisico: string | null;
  estoqueSistema: string | null;
  observacoes?: string | null;
  origemInfo?: string | null;
  versao?: number | null;
};

export type EstoqueRegistro = typeof schema.conferenciasEstoque.$inferSelect;

export type EstoqueGridProduto = {
  produtoId: number;
  codigoInterno: string;
  nome: string;
  unidade: string;
  casasDecimais: number;
  registro: EstoqueRegistro | null;
};

export type EstoqueGridEmpresa = {
  empresaId: number;
  codigo: string;
  nomeFantasia: string;
  ativo: boolean;
  produtos: EstoqueGridProduto[];
};

export function normalizarEntradaEstoque(body: Record<string, unknown>): EstoqueEntrada {
  function qty(key: string): string | null {
    const raw = body[key];
    if (raw === null || raw === undefined) return null;
    const text = String(raw).trim();
    if (text === "") return null;
    const valor = parseQuantityInput(text, 3);
    if (valor === null || !/^-?\d{1,15}\.\d{3}$/.test(valor)) throw new ApiError(400, `Quantidade inválida: ${key}.`);
    return valor;
  }
  return {
    empresaId: Number(body.empresaId),
    produtoId: Number(body.produtoId),
    data: String(body.data ?? ""),
    estoqueFisico: qty("estoqueFisico"),
    estoqueSistema: qty("estoqueSistema"),
    observacoes: typeof body.observacoes === "string" ? body.observacoes : null,
    origemInfo: typeof body.origemInfo === "string" ? body.origemInfo : null,
    versao: body.versao === null || body.versao === undefined || body.versao === "" ? null : Number(body.versao),
  };
}

export async function carregarGridEstoque(
  user: AuthUser,
  data: string,
  empresaFiltro?: number | null,
): Promise<EstoqueGridEmpresa[]> {
  const { db } = await getDb();
  const ids = user.empresas.map((e) => e.id);
  if (ids.length === 0) return [];
  const filtro = empresaFiltro && ids.includes(empresaFiltro) ? [empresaFiltro] : ids;

  const empresasRows = await db
    .select({
      id: schema.empresas.id,
      codigo: schema.empresas.codigo,
      nomeFantasia: schema.empresas.nomeFantasia,
      ativo: schema.empresas.ativo,
    })
    .from(schema.empresas)
    .where(and(inArray(schema.empresas.id, filtro), sql`${schema.empresas.modulos}->>'estoque' = 'true'`))
    .orderBy(schema.empresas.codigo);

  const empresaIds = empresasRows.map((e) => e.id);
  if (empresaIds.length === 0) return [];

  const vinculos = await db
    .select({
      empresaId: schema.empresaProdutos.empresaId,
      produtoId: schema.produtos.id,
      codigoInterno: schema.produtos.codigoInterno,
      nome: schema.produtos.nome,
      unidade: schema.produtos.unidade,
      casasDecimais: schema.produtos.casasDecimais,
      ativo: schema.produtos.ativo,
    })
    .from(schema.empresaProdutos)
    .innerJoin(schema.produtos, eq(schema.produtos.id, schema.empresaProdutos.produtoId))
    .where(
      and(
        inArray(schema.empresaProdutos.empresaId, empresaIds),
        eq(schema.empresaProdutos.ativo, true),
        eq(schema.produtos.ativo, true),
      ),
    )
    .orderBy(schema.produtos.nome);

  const registros = await db
    .select()
    .from(schema.conferenciasEstoque)
    .where(and(inArray(schema.conferenciasEstoque.empresaId, empresaIds), eq(schema.conferenciasEstoque.data, data)));

  const registroMap = new Map<string, EstoqueRegistro>();
  for (const r of registros) registroMap.set(`${r.empresaId}:${r.produtoId}`, r);

  const porEmpresa = new Map<number, EstoqueGridProduto[]>();
  for (const v of vinculos) {
    const lista = porEmpresa.get(v.empresaId) ?? [];
    lista.push({
      produtoId: v.produtoId,
      codigoInterno: v.codigoInterno,
      nome: v.nome,
      unidade: v.unidade,
      casasDecimais: v.casasDecimais,
      registro: registroMap.get(`${v.empresaId}:${v.produtoId}`) ?? null,
    });
    porEmpresa.set(v.empresaId, lista);
  }

  return empresasRows.map((e) => ({
    empresaId: e.id,
    codigo: e.codigo,
    nomeFantasia: e.nomeFantasia,
    ativo: e.ativo,
    produtos: porEmpresa.get(e.id) ?? [],
  }));
}

async function validarContexto(user: AuthUser, empresaId: number, produtoId: number, data: string) {
  if (!Number.isInteger(empresaId) || !user.empresas.some((e) => e.id === empresaId)) {
    throw new ApiError(403, "Empresa não autorizada para este usuário.");
  }
  if (!Number.isInteger(produtoId)) throw new ApiError(400, "Produto inválido.");
  if (!isDateISO(data)) throw new ApiError(400, "Data de referência inválida.");
  const { db } = await getDb();
  const empresaRows = await db
    .select({ ativo: schema.empresas.ativo, modulos: schema.empresas.modulos })
    .from(schema.empresas)
    .where(eq(schema.empresas.id, empresaId))
    .limit(1);
  const empresa = empresaRows[0];
  if (!empresa) throw new ApiError(404, "Empresa não encontrada.");
  if (!empresa.modulos?.estoque) throw new ApiError(400, "O módulo de estoque não está habilitado para esta empresa.");

  const produtoRows = await db
    .select({ id: schema.produtos.id, casasDecimais: schema.produtos.casasDecimais, unidade: schema.produtos.unidade, ativo: schema.produtos.ativo })
    .from(schema.produtos)
    .where(eq(schema.produtos.id, produtoId))
    .limit(1);
  const produto = produtoRows[0];
  if (!produto) throw new ApiError(404, "Produto não encontrado.");
  const vinculo = await db
    .select({ id: schema.empresaProdutos.id })
    .from(schema.empresaProdutos)
    .where(
      and(
        eq(schema.empresaProdutos.empresaId, empresaId),
        eq(schema.empresaProdutos.produtoId, produtoId),
        eq(schema.empresaProdutos.ativo, true),
      ),
    )
    .limit(1);
  if (!vinculo[0]) throw new ApiError(400, "Este produto não está vinculado à empresa selecionada.");
  return { empresa, produto };
}

export async function salvarEstoque(
  user: AuthUser,
  entrada: EstoqueEntrada,
  ip?: string | null,
  opts: { permitirConflito?: boolean; silencioso?: boolean; importacao?: { id: number; arquivo: string; aba: string; linha: number; registroId: number } } = {},
): Promise<{ registro: EstoqueRegistro; criado: boolean; divergenciaCriada: boolean }> {
  if (!opts.importacao && !hasPermission(user, entrada.versao == null ? "estoque.lancar" : "estoque.editar")) {
    throw new ApiError(403, "Seu perfil não permite gravar esta conferência.");
  }
  const { produto } = await validarContexto(user, entrada.empresaId, entrada.produtoId, entrada.data);
  const { db } = await getDb();
  const settings = await getSettings();

  const existingRows = await db
    .select()
    .from(schema.conferenciasEstoque)
    .where(
      and(
        eq(schema.conferenciasEstoque.empresaId, entrada.empresaId),
        eq(schema.conferenciasEstoque.produtoId, entrada.produtoId),
        eq(schema.conferenciasEstoque.data, entrada.data),
      ),
    )
    .limit(1);
  const existing = existingRows[0];

  if (existing) {
    if (entrada.versao === null || entrada.versao === undefined) {
      throw new ApiError(409, "Já existe uma conferência para este produto e data. Recarregue a tela para editá-la.");
    }
    if (existing.versao !== entrada.versao && !opts.permitirConflito) {
      throw new ApiError(409, "Esta conferência foi alterada por outro usuário. Recarregue os dados antes de salvar.", {
        versaoAtual: existing.versao,
        registro: existing,
      });
    }
    if (existing.fechamentoId) {
      const fech = await db
        .select({ status: schema.fechamentos.status })
        .from(schema.fechamentos)
        .where(eq(schema.fechamentos.id, existing.fechamentoId))
        .limit(1);
      if (fech[0]?.status === "fechado") {
        throw new ApiError(409, "Esta conferência pertence a um período fechado. Solicite a reabertura do fechamento.");
      }
    }
  }

  const calc = calcularEstoque(entrada, {
    permitirSistemaNegativo: settings["estoque.permitir_sistema_negativo"],
    casas: produto.casasDecimais,
  });
  if (calc.erro) throw new ApiError(400, calc.erro);

  let criado = false;
  let divergenciaCriada = false;
  let resultado: EstoqueRegistro | undefined;

  await db.transaction(async (tx) => {
    await verificarPeriodoAberto(tx, entrada.empresaId, "estoque", entrada.data);
    const values = {
      empresaId: entrada.empresaId,
      produtoId: entrada.produtoId,
      data: entrada.data,
      unidade: produto.unidade,
      estoqueFisico: entrada.estoqueFisico,
      estoqueSistema: entrada.estoqueSistema,
      diferenca: calc.diferenca,
      situacao: calc.situacao,
      classificacao: calc.classificacao,
      observacoes: entrada.observacoes ?? null,
      atualizadoPor: user.id,
      atualizadoEm: new Date(),
    };

    if (existing) {
      const updated = await tx
        .update(schema.conferenciasEstoque)
        .set({ ...values, versao: existing.versao + 1 })
        .where(and(eq(schema.conferenciasEstoque.id, existing.id), eq(schema.conferenciasEstoque.versao, existing.versao)))
        .returning();
      if (updated.length === 0) {
        throw new ApiError(409, "O registro foi alterado por outro usuário durante o salvamento. Recarregue os dados.");
      }
      resultado = updated[0];
    } else {
      const inserted = await tx
        .insert(schema.conferenciasEstoque)
        .values({
          ...values, criadoPor: user.id,
          ...(opts.importacao && {
            origemArquivo: opts.importacao.arquivo, origemAba: opts.importacao.aba,
            origemLinha: opts.importacao.linha, importacaoId: opts.importacao.id,
          }),
        })
        .returning();
      resultado = inserted[0];
      criado = true;
    }
    if (!resultado) throw new ApiError(500, "Não foi possível salvar a conferência.");
    if (opts.importacao) {
      await tx.update(schema.importacaoRegistros).set({
        status: "importado", entidade: "conferencia_estoque", entidadeId: resultado.id, erro: null,
      }).where(and(eq(schema.importacaoRegistros.id, opts.importacao.registroId), eq(schema.importacaoRegistros.importacaoId, opts.importacao.id)));
    }

    const divExistente = await tx
      .select()
      .from(schema.divergencias)
      .where(eq(schema.divergencias.conferenciaEstoqueId, resultado.id))
      .limit(1);

    if (calc.classificacao === "falta" || calc.classificacao === "sobra") {
      if (divExistente[0]) {
        if (!["resolvida", "encerrada"].includes(divExistente[0].situacao)) {
          await tx
            .update(schema.divergencias)
            .set({ valorDiferenca: calc.diferenca!, dataRef: entrada.data, atualizadoEm: new Date() })
            .where(eq(schema.divergencias.id, divExistente[0].id));
        }
      } else {
        const [div] = await tx
          .insert(schema.divergencias)
          .values({
            numero: `TMP-${crypto.randomUUID()}`,
            tipo: "estoque",
            empresaId: entrada.empresaId,
            dataRef: entrada.data,
            conferenciaEstoqueId: resultado.id,
            produtoId: entrada.produtoId,
            valorDiferenca: calc.diferenca!,
            situacao: "identificada",
            responsavelId: user.id,
            descricao: `Divergência identificada na conferência de estoque: ${CLASSIFICACAO_ESTOQUE_LABEL[calc.classificacao]}.`,
          })
          .returning({ id: schema.divergencias.id });
        await tx
          .update(schema.divergencias)
          .set({ numero: `EST-${entrada.data.slice(0, 4)}-${String(div.id).padStart(6, "0")}` })
          .where(eq(schema.divergencias.id, div.id));
        await tx.insert(schema.historicoDivergencias).values({
          divergenciaId: div.id,
          situacaoNova: "identificada",
          observacao: "Ocorrência criada automaticamente a partir da conferência de estoque.",
          usuarioId: user.id,
        });
        divergenciaCriada = true;
      }
    } else if (divExistente[0] && !["resolvida", "encerrada"].includes(divExistente[0].situacao) && calc.situacao === "ok") {
      await tx.insert(schema.historicoDivergencias).values({
        divergenciaId: divExistente[0].id,
        situacaoAnterior: divExistente[0].situacao,
        situacaoNova: divExistente[0].situacao,
        observacao: "Valores do estoque alterados. A ocorrência original foi preservada para análise.",
        usuarioId: user.id,
      });
    }

    const prev = await tx
      .select({ id: schema.conferenciasPrevistas.id })
      .from(schema.conferenciasPrevistas)
      .where(
        and(
          eq(schema.conferenciasPrevistas.empresaId, entrada.empresaId),
          eq(schema.conferenciasPrevistas.modulo, "estoque"),
          eq(schema.conferenciasPrevistas.data, entrada.data),
        ),
      )
      .limit(1);
    if (prev[0]) {
      const esperados = await tx.select({
        total: sql<number>`count(*)::int`,
        pendentes: sql<number>`count(*) FILTER (
          WHERE ${schema.conferenciasEstoque.id} IS NULL OR ${schema.conferenciasEstoque.situacao} = 'pendente'
        )::int`,
      }).from(schema.empresaProdutos)
        .innerJoin(schema.produtos, eq(schema.produtos.id, schema.empresaProdutos.produtoId))
        .leftJoin(schema.conferenciasEstoque, and(
          eq(schema.conferenciasEstoque.empresaId, entrada.empresaId),
          eq(schema.conferenciasEstoque.produtoId, schema.produtos.id),
          eq(schema.conferenciasEstoque.data, entrada.data),
        ))
        .where(and(
          eq(schema.empresaProdutos.empresaId, entrada.empresaId),
          eq(schema.empresaProdutos.ativo, true),
          eq(schema.produtos.ativo, true),
        ));
      const completo = esperados[0].total > 0 && esperados[0].pendentes === 0;
      await tx.update(schema.conferenciasPrevistas)
        .set({ concluidaEm: completo ? new Date() : null })
        .where(eq(schema.conferenciasPrevistas.id, prev[0].id));
    }
  });

  await auditar({
    usuarioId: user.id,
    empresaId: entrada.empresaId,
    modulo: "estoque",
    acao: criado ? "conferencia_criada" : "conferencia_alterada",
    entidade: "conferencia_estoque",
    entidadeId: resultado!.id,
    valoresAntes: existing ? (existing as unknown as Record<string, unknown>) : null,
    valoresDepois: resultado as unknown as Record<string, unknown>,
    ip,
  });

  if (divergenciaCriada && !opts.silencioso) {
    await notificar({
      empresaId: entrada.empresaId,
      tipo: "divergencia",
      titulo: "Nova divergência de estoque",
      mensagem: `Foi identificada uma ${CLASSIFICACAO_ESTOQUE_LABEL[calc.classificacao].toLowerCase()} na conferência de estoque de ${entrada.data.split("-").reverse().join("/")}.`,
      link: "/estoque/divergencias",
      chave: `divergencia-estoque-${resultado!.id}`,
      excluirUsuarioId: user.id,
    });
  }

  return { registro: resultado!, criado, divergenciaCriada };
}

export async function salvarLoteEstoque(
  user: AuthUser,
  empresaId: number,
  data: string,
  itens: EstoqueEntrada[],
  ip?: string | null,
) {
  const resultados: { produtoId: number; ok: boolean; erro?: string; registro?: EstoqueRegistro }[] = [];
  for (const item of itens) {
    try {
      const salvo = await salvarEstoque(user, { ...item, empresaId, data }, ip, { permitirConflito: false });
      resultados.push({ produtoId: item.produtoId, ok: true, registro: salvo.registro });
    } catch (error) {
      resultados.push({
        produtoId: item.produtoId,
        ok: false,
        erro: error instanceof ApiError ? error.message : "Erro ao salvar.",
      });
    }
  }
  return {
    total: resultados.length,
    salvos: resultados.filter((r) => r.ok).length,
    falhas: resultados.filter((r) => !r.ok).length,
    resultados,
  };
}
