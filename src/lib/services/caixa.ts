import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AuthUser } from "@/lib/auth";
import { ApiError, hasPermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { calcularCaixa, derivarSituacaoOperacional } from "@/lib/calc";
import { parseMoneyInput } from "@/lib/format";
import { ORIGENS_INFO, RESULTADO_LABEL } from "@/lib/constants";
import { auditar } from "@/lib/audit";
import { notificar } from "@/lib/notifications";
import { isDateISO } from "@/lib/dates";
import { sql } from "drizzle-orm";
import { verificarPeriodoAberto } from "./fechamentos";

export type CaixaEntrada = {
  empresaId: number;
  data: string;
  saldoInicial: string | null;
  vendas: string | null;
  recebimentos: string | null;
  repasses: string | null;
  despesas: string | null;
  declarado: string | null;
  situacaoOperacional?: string | null;
  origemInfo?: string | null;
  observacoes?: string | null;
  versao?: number | null;
};

export type CaixaRegistro = typeof schema.livroCaixa.$inferSelect;

export function normalizarEntrada(body: Record<string, unknown>): CaixaEntrada {
  function money(key: string): string | null {
    const raw = body[key];
    if (raw === null || raw === undefined) return null;
    const text = String(raw).trim();
    if (text === "") return null;
    const valor = parseMoneyInput(text);
    if (valor === null || !/^-?\d{1,16}\.\d{2}$/.test(valor)) throw new ApiError(400, `Valor monetário inválido: ${key}.`);
    return valor;
  }
  return {
    empresaId: Number(body.empresaId),
    data: String(body.data ?? ""),
    saldoInicial: money("saldoInicial"),
    vendas: money("vendas"),
    recebimentos: money("recebimentos"),
    repasses: money("repasses"),
    despesas: money("despesas"),
    declarado: money("declarado"),
    situacaoOperacional: typeof body.situacaoOperacional === "string" ? body.situacaoOperacional : null,
    origemInfo: typeof body.origemInfo === "string" ? body.origemInfo : null,
    observacoes: typeof body.observacoes === "string" ? body.observacoes : null,
    versao: body.versao === null || body.versao === undefined ? null : Number(body.versao),
  };
}

export async function carregarGridCaixa(user: AuthUser, data: string, empresaFiltro?: number | null) {
  const { db } = await getDb();
  const ids = user.empresas.map((e) => e.id);
  if (ids.length === 0) return [];
  const filtro = empresaFiltro && ids.includes(empresaFiltro) ? [empresaFiltro] : ids;
  const rows = await db
    .select({
      empresaId: schema.empresas.id,
      codigo: schema.empresas.codigo,
      nomeFantasia: schema.empresas.nomeFantasia,
      ativo: schema.empresas.ativo,
      modulos: schema.empresas.modulos,
      registro: schema.livroCaixa,
    })
    .from(schema.empresas)
    .leftJoin(
      schema.livroCaixa,
      and(eq(schema.livroCaixa.empresaId, schema.empresas.id), eq(schema.livroCaixa.data, data)),
    )
    .where(and(inArray(schema.empresas.id, filtro), sql`${schema.empresas.modulos}->>'caixa' = 'true'`))
    .orderBy(schema.empresas.codigo);
  return rows.filter((r) => r.ativo || r.registro);
}

export async function salvarCaixa(
  user: AuthUser,
  entrada: CaixaEntrada,
  ip?: string | null,
  opts: { permitirConflito?: boolean; silencioso?: boolean; importacao?: { id: number; arquivo: string; aba: string; linha: number; registroId: number } } = {},
): Promise<{ registro: CaixaRegistro; criado: boolean; divergenciaCriada: boolean }> {
  if (!Number.isInteger(entrada.empresaId) || !user.empresas.some((e) => e.id === entrada.empresaId)) {
    throw new ApiError(403, "Empresa não autorizada para este usuário.");
  }
  if (!isDateISO(entrada.data)) throw new ApiError(400, "Data de referência inválida.");
  if (!opts.importacao && !hasPermission(user, entrada.versao == null ? "caixa.lancar" : "caixa.editar")) {
    throw new ApiError(403, "Seu perfil não permite gravar este lançamento.");
  }
  const { db } = await getDb();
  const settings = await getSettings();
  const obrigatorios = settings["caixa.campos_obrigatorios"];

  const empresaRows = await db
    .select({ ativo: schema.empresas.ativo, modulos: schema.empresas.modulos })
    .from(schema.empresas)
    .where(eq(schema.empresas.id, entrada.empresaId))
    .limit(1);
  const empresa = empresaRows[0];
  if (!empresa) throw new ApiError(404, "Empresa não encontrada.");
  if (!empresa.modulos?.caixa) throw new ApiError(400, "O módulo de livro caixa não está habilitado para esta empresa.");

  const existingRows = await db
    .select()
    .from(schema.livroCaixa)
    .where(and(eq(schema.livroCaixa.empresaId, entrada.empresaId), eq(schema.livroCaixa.data, entrada.data)))
    .limit(1);
  const existing = existingRows[0];
  if (!existing && !empresa.ativo) throw new ApiError(400, "Não é possível lançar em uma empresa inativa.");

  if (existing) {
    if (entrada.versao === null || entrada.versao === undefined) {
      throw new ApiError(409, "Já existe um lançamento para esta empresa e data. Recarregue a tela para editá-lo.");
    }
    if (existing.versao !== entrada.versao && !opts.permitirConflito) {
      throw new ApiError(409, "Este lançamento foi alterado por outro usuário. Recarregue os dados antes de salvar.", {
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
        throw new ApiError(409, "Este lançamento pertence a um período fechado. Solicite a reabertura do fechamento.");
      }
    }
  }

  const calc = calcularCaixa(entrada, {
    camposObrigatorios: obrigatorios,
    ausentesComoZero: settings["caixa.ausentes_como_zero"],
  });

  if (entrada.situacaoOperacional && ["concluido", "fechado", "reaberto"].includes(entrada.situacaoOperacional) &&
      entrada.situacaoOperacional !== existing?.situacaoOperacional) {
    throw new ApiError(400, "Altere a situação pelo fluxo de conferência ou fechamento.");
  }
  if (existing?.situacaoOperacional === "concluido") throw new ApiError(409, "Reabra a conferência antes de alterar o lançamento.");
  const situacao = derivarSituacaoOperacional(
    calc.resultado,
    [entrada.saldoInicial, entrada.vendas, entrada.recebimentos, entrada.repasses, entrada.despesas, entrada.declarado].some((v) => v !== null),
  );

  const origem = entrada.origemInfo && ORIGENS_INFO.some((o) => o.value === entrada.origemInfo) ? entrada.origemInfo : null;

  let criado = false;
  let divergenciaCriada = false;
  let resultado: CaixaRegistro | undefined;

  await db.transaction(async (tx) => {
    await verificarPeriodoAberto(tx, entrada.empresaId, "caixa", entrada.data);
    const values = {
      empresaId: entrada.empresaId,
      data: entrada.data,
      saldoInicial: entrada.saldoInicial,
      vendas: entrada.vendas,
      recebimentos: entrada.recebimentos,
      repasses: entrada.repasses,
      despesas: entrada.despesas,
      saldoFinal: calc.saldoFinal,
      declarado: entrada.declarado,
      diferenca: calc.diferenca,
      resultado: calc.resultado,
      situacaoOperacional: situacao as typeof schema.livroCaixa.$inferInsert.situacaoOperacional,
      origemInfo: origem,
      observacoes: entrada.observacoes ?? null,
      atualizadoPor: user.id,
      atualizadoEm: new Date(),
    };

    if (existing) {
      const updated = await tx
        .update(schema.livroCaixa)
        .set({ ...values, versao: existing.versao + 1 })
        .where(and(eq(schema.livroCaixa.id, existing.id), eq(schema.livroCaixa.versao, existing.versao)))
        .returning();
      if (updated.length === 0) {
        throw new ApiError(409, "O registro foi alterado por outro usuário durante o salvamento. Recarregue os dados.");
      }
      resultado = updated[0];
    } else {
      const inserted = await tx
        .insert(schema.livroCaixa)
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

    if (!resultado) throw new ApiError(500, "Não foi possível salvar o lançamento.");
    if (opts.importacao) {
      await tx.update(schema.importacaoRegistros).set({
        status: "importado", entidade: "livro_caixa", entidadeId: resultado.id, erro: null,
      }).where(and(eq(schema.importacaoRegistros.id, opts.importacao.registroId), eq(schema.importacaoRegistros.importacaoId, opts.importacao.id)));
    }

    // Sincroniza divergência financeira sem apagar o histórico original.
    const divExistente = await tx
      .select()
      .from(schema.divergencias)
      .where(eq(schema.divergencias.livroCaixaId, resultado.id))
      .limit(1);
    if (calc.resultado === "falta" || calc.resultado === "sobra") {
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
            tipo: "financeira",
            empresaId: entrada.empresaId,
            dataRef: entrada.data,
            livroCaixaId: resultado.id,
            valorDiferenca: calc.diferenca!,
            situacao: "identificada",
            responsavelId: user.id,
            descricao: `Divergência identificada automaticamente na conferência de caixa: ${RESULTADO_LABEL[calc.resultado]}.`,
          })
          .returning({ id: schema.divergencias.id });
        await tx
          .update(schema.divergencias)
          .set({ numero: `FIN-${entrada.data.slice(0, 4)}-${String(div.id).padStart(6, "0")}` })
          .where(eq(schema.divergencias.id, div.id));
        await tx.insert(schema.historicoDivergencias).values({
          divergenciaId: div.id,
          situacaoNova: "identificada",
          observacao: "Ocorrência criada automaticamente a partir do lançamento de caixa.",
          usuarioId: user.id,
        });
        divergenciaCriada = true;
      }
    } else if (divExistente[0] && !["resolvida", "encerrada"].includes(divExistente[0].situacao) && calc.resultado === "sem_divergencia") {
      await tx.insert(schema.historicoDivergencias).values({
        divergenciaId: divExistente[0].id,
        situacaoAnterior: divExistente[0].situacao,
        situacaoNova: divExistente[0].situacao,
        observacao: "Valores do caixa alterados. A ocorrência original foi preservada para análise.",
        usuarioId: user.id,
      });
    }

    // Atualiza conferência prevista
    const prev = await tx
      .select({ id: schema.conferenciasPrevistas.id })
      .from(schema.conferenciasPrevistas)
      .where(
        and(
          eq(schema.conferenciasPrevistas.empresaId, entrada.empresaId),
          eq(schema.conferenciasPrevistas.modulo, "caixa"),
          eq(schema.conferenciasPrevistas.data, entrada.data),
        ),
      )
      .limit(1);
    if (prev[0]) {
      await tx.update(schema.conferenciasPrevistas).set({ concluidaEm: null }).where(eq(schema.conferenciasPrevistas.id, prev[0].id));
    }
  });

  await auditar({
    usuarioId: user.id,
    empresaId: entrada.empresaId,
    modulo: "livro caixa",
    acao: criado ? "lancamento_criado" : "lancamento_alterado",
    entidade: "livro_caixa",
    entidadeId: resultado!.id,
    valoresAntes: existing ? (existing as unknown as Record<string, unknown>) : null,
    valoresDepois: resultado as unknown as Record<string, unknown>,
    ip,
  });

  if (divergenciaCriada && !opts.silencioso) {
    await notificar({
      empresaId: entrada.empresaId,
      tipo: "divergencia",
      titulo: "Nova divergência de caixa",
      mensagem: `Foi identificada uma ${RESULTADO_LABEL[calc.resultado].toLowerCase()} no caixa de ${entrada.data.split("-").reverse().join("/")}.`,
      link: "/divergencias?tipo=financeira",
      chave: `divergencia-caixa-${resultado!.id}`,
      excluirUsuarioId: user.id,
    });
  }

  return { registro: resultado!, criado, divergenciaCriada };
}
