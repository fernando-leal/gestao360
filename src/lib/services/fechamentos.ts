import { z } from "zod";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema, type Database } from "@/db";
import { ApiError, type AuthUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { auditar } from "@/lib/audit";
import { notificar } from "@/lib/notifications";
import { isDateISO } from "@/lib/dates";

export const fechamentoSchema = z.object({
  modulo: z.enum(["caixa", "estoque", "geral"]),
  tipo: z.enum(["diario", "mensal"]),
  empresaId: z.number().int().nullable().optional(),
  empresaIds: z.array(z.number().int()).optional(),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  justificativa: z.string().trim().max(2000).nullable().optional(),
});

export type FechamentoInput = z.infer<typeof fechamentoSchema>;

function permissoesModulo(modulo: "caixa" | "estoque" | "geral", acao: "fechar" | "reabrir"): string[] {
  if (modulo === "geral") return [`caixa.${acao}`, `estoque.${acao}`];
  return [`${modulo}.${acao}`];
}

export async function verificarPeriodoAberto(db: Pick<Database, "select">, empresaId: number, modulo: "caixa" | "estoque", de: string, ate = de) {
  const f = schema.fechamentos;
  const [fechado] = await db.select({ id: f.id }).from(f).where(and(
    sql`(${f.empresaId} = ${empresaId} OR ${f.empresaId} IS NULL)`,
    inArray(f.modulo, [modulo, "geral"]), eq(f.status, "fechado"),
    lte(f.dataInicio, ate), gte(f.dataFim, de),
  )).limit(1);
  if (fechado) throw new ApiError(409, "O período possui um fechamento ativo. Solicite a reabertura.");
}

export async function criarFechamento(user: AuthUser, input: FechamentoInput, ip?: string | null) {
  const settings = await getSettings();
  const { db } = await getDb();

  const exigidas = permissoesModulo(input.modulo, "fechar");
  if (!exigidas.every((p) => user.permissoes.includes(p))) {
    throw new ApiError(403, "Seu perfil não possui permissão para fechar este módulo.");
  }
  if (!isDateISO(input.dataInicio) || !isDateISO(input.dataFim) || input.dataInicio > input.dataFim) {
    throw new ApiError(400, "Informe um período válido para o fechamento.");
  }
  if (input.tipo === "diario" && input.dataInicio !== input.dataFim) throw new ApiError(400, "O fechamento diário abrange apenas um dia.");

  // Empresas-alvo
  let alvoIds: number[];
  if (input.empresaIds && input.empresaIds.length > 0) {
    if (input.empresaIds.some((id) => !user.empresas.some((e) => e.id === id))) throw new ApiError(403, "Empresa não autorizada.");
    alvoIds = [...new Set(input.empresaIds)];
  } else if (input.empresaId) {
    if (!user.empresas.some((e) => e.id === input.empresaId)) throw new ApiError(403, "Empresa não autorizada.");
    alvoIds = [input.empresaId];
  } else {
    alvoIds = user.empresas.map((e) => e.id);
  }
  if (alvoIds.length === 0) throw new ApiError(400, "Selecione ao menos uma empresa.");

  const modulos: ("caixa" | "estoque")[] = input.modulo === "geral" ? ["caixa", "estoque"] : [input.modulo];

  // Pendências de conferência
  if (!settings["fechamento.permitir_pendencias"]) {
    const pendentes = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.conferenciasPrevistas)
      .where(
        and(
          inArray(schema.conferenciasPrevistas.empresaId, alvoIds),
          inArray(schema.conferenciasPrevistas.modulo, modulos),
          gte(schema.conferenciasPrevistas.data, input.dataInicio),
          lte(schema.conferenciasPrevistas.data, input.dataFim),
          isNull(schema.conferenciasPrevistas.concluidaEm),
          isNull(schema.conferenciasPrevistas.suspensaEm),
        ),
      );
    const totalPend = pendentes[0]?.total ?? 0;
    if (totalPend > 0) {
      throw new ApiError(409, `Existem ${totalPend} conferência(s) pendente(s) no período. Conclua as pendências ou ajuste a configuração de fechamento.`);
    }
  }

  // Divergências abertas
  if (!settings["fechamento.permitir_divergencias_abertas"]) {
    const abertas = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.divergencias)
      .where(
        and(
          inArray(schema.divergencias.empresaId, alvoIds),
          gte(schema.divergencias.dataRef, input.dataInicio),
          lte(schema.divergencias.dataRef, input.dataFim),
          inArray(schema.divergencias.tipo, modulos.map((modulo) => modulo === "caixa" ? "financeira" : "estoque")),
          inArray(schema.divergencias.situacao, ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada"]),
        ),
      );
    const totalDiv = abertas[0]?.total ?? 0;
    if (totalDiv > 0) {
      throw new ApiError(409, `Existem ${totalDiv} divergência(s) em aberto no período. Resolva-as ou ajuste a configuração de fechamento.`);
    }
  }

  const resultado = await db.transaction(async (tx) => {
    const resumos: Record<string, unknown> = {};
    let fechamentoId: number | null = null;

    for (const empresaId of alvoIds) {
      for (const modulo of modulos) {
        await verificarPeriodoAberto(tx, empresaId, modulo, input.dataInicio, input.dataFim);
        if (modulo === "caixa") {
          const totais = await tx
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
            .where(
              and(
                eq(schema.livroCaixa.empresaId, empresaId),
                gte(schema.livroCaixa.data, input.dataInicio),
                lte(schema.livroCaixa.data, input.dataFim),
              ),
            );
          resumos[`caixa_${empresaId}`] = totais[0];
        } else {
          const totais = await tx
            .select({
              registros: sql<number>`count(*)::int`,
              divergentes: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'divergente')::int`,
              ok: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.situacao} = 'ok')::int`,
            })
            .from(schema.conferenciasEstoque)
            .where(
              and(
                eq(schema.conferenciasEstoque.empresaId, empresaId),
                gte(schema.conferenciasEstoque.data, input.dataInicio),
                lte(schema.conferenciasEstoque.data, input.dataFim),
              ),
            );
          resumos[`estoque_${empresaId}`] = totais[0];
        }

        const [criado] = await tx
          .insert(schema.fechamentos)
          .values({
            empresaId,
            modulo,
            tipo: input.tipo,
            dataInicio: input.dataInicio,
            dataFim: input.dataFim,
            status: "fechado",
            resumo: { totais: { [`${modulo}_${empresaId}`]: resumos[`${modulo}_${empresaId}`] } },
            fechadoPor: user.id,
            fechadoEm: new Date(),
            justificativa: input.justificativa ?? null,
            criadoPor: user.id,
          })
          .returning({ id: schema.fechamentos.id });
        fechamentoId = criado.id;

        if (modulo === "caixa") {
          await tx
            .update(schema.livroCaixa)
            .set({ fechamentoId: criado.id, situacaoOperacional: "fechado", atualizadoEm: new Date(), atualizadoPor: user.id, versao: sql`${schema.livroCaixa.versao} + 1` })
            .where(
              and(
                eq(schema.livroCaixa.empresaId, empresaId),
                gte(schema.livroCaixa.data, input.dataInicio),
                lte(schema.livroCaixa.data, input.dataFim),
              ),
            );
        } else {
          await tx
            .update(schema.conferenciasEstoque)
            .set({ fechamentoId: criado.id, atualizadoEm: new Date(), atualizadoPor: user.id, versao: sql`${schema.conferenciasEstoque.versao} + 1` })
            .where(
              and(
                eq(schema.conferenciasEstoque.empresaId, empresaId),
                gte(schema.conferenciasEstoque.data, input.dataInicio),
                lte(schema.conferenciasEstoque.data, input.dataFim),
              ),
            );
        }
      }
    }

    await auditar({
      usuarioId: user.id,
      modulo: "fechamentos",
      acao: "fechamento_criado",
      entidade: "fechamento",
      entidadeId: fechamentoId,
      valoresDepois: { modulo: input.modulo, tipo: input.tipo, dataInicio: input.dataInicio, dataFim: input.dataFim, empresas: alvoIds },
      justificativa: input.justificativa ?? null,
      ip,
    }, tx);

    return { fechamentoId, empresas: alvoIds.length, resumos };
  });

  await Promise.all(alvoIds.map((empresaId) => notificar({
    empresaId,
    tipo: "fechamento",
    titulo: "Período fechado",
    mensagem: `Fechamento ${input.modulo} do período ${input.dataInicio.split("-").reverse().join("/")} a ${input.dataFim.split("-").reverse().join("/")} foi concluído.`,
    link: "/caixa/fechamentos",
    chave: `fechamento-${resultado.fechamentoId}`,
    excluirUsuarioId: user.id,
  })));

  return resultado;
}

export async function reabrirFechamento(user: AuthUser, id: number, justificativa: string, ip?: string | null) {
  const { db } = await getDb();
  const rows = await db.select().from(schema.fechamentos).where(eq(schema.fechamentos.id, id)).limit(1);
  const fechamento = rows[0];
  if (!fechamento) throw new ApiError(404, "Fechamento não encontrado.");
  if (fechamento.empresaId && !user.empresas.some((e) => e.id === fechamento.empresaId)) {
    throw new ApiError(403, "Fechamento fora do seu escopo de empresas.");
  }
  if (fechamento.status === "reaberto") throw new ApiError(409, "Este fechamento já está reaberto.");
  const exigidas = permissoesModulo(fechamento.modulo, "reabrir");
  if (!exigidas.every((p) => user.permissoes.includes(p))) {
    throw new ApiError(403, "Seu perfil não possui permissão para reabrir este módulo.");
  }
  if (!justificativa || justificativa.trim().length < 5) {
    throw new ApiError(400, "Informe a justificativa da reabertura.");
  }

  await db.transaction(async (tx) => {
    const [reaberto] = await tx
      .update(schema.fechamentos)
      .set({ status: "reaberto", reabertoPor: user.id, reabertoEm: new Date(), justificativa })
      .where(and(eq(schema.fechamentos.id, id), eq(schema.fechamentos.status, "fechado"))).returning({ id: schema.fechamentos.id });
    if (!reaberto) throw new ApiError(409, "Este fechamento já está reaberto.");

    if (fechamento.modulo === "caixa" || fechamento.modulo === "geral") {
      await tx
        .update(schema.livroCaixa)
        .set({ fechamentoId: null, situacaoOperacional: "reaberto", atualizadoEm: new Date(), atualizadoPor: user.id, versao: sql`${schema.livroCaixa.versao} + 1` })
        .where(eq(schema.livroCaixa.fechamentoId, id));
    }
    if (fechamento.modulo === "estoque" || fechamento.modulo === "geral") {
      await tx
        .update(schema.conferenciasEstoque)
        .set({ fechamentoId: null, atualizadoEm: new Date(), atualizadoPor: user.id, versao: sql`${schema.conferenciasEstoque.versao} + 1` })
        .where(eq(schema.conferenciasEstoque.fechamentoId, id));
    }
  });

  await auditar({
    usuarioId: user.id,
    empresaId: fechamento.empresaId,
    modulo: "fechamentos",
    acao: "fechamento_reaberto",
    entidade: "fechamento",
    entidadeId: id,
    valoresAntes: { status: "fechado" },
    valoresDepois: { status: "reaberto" },
    justificativa,
    ip,
  });

  return { ok: true };
}
