import { and, eq, gte, inArray, lte, isNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDaysISO, isoWeekday, listDates } from "./dates";

export type CalendarioResumo = {
  id: number;
  nome: string;
  diasSemana: number[];
};

export async function calendarioDaEmpresa(empresaId: number): Promise<CalendarioResumo | null> {
  const { db } = await getDb();
  const rows = await db
    .select({
      id: schema.calendarios.id,
      nome: schema.calendarios.nome,
      diasSemana: schema.calendarios.diasSemana,
    })
    .from(schema.empresas)
    .leftJoin(schema.calendarios, eq(schema.calendarios.id, schema.empresas.calendarioId))
    .where(eq(schema.empresas.id, empresaId))
    .limit(1);
  if (rows[0]?.id) {
    return { id: rows[0].id, nome: rows[0].nome ?? "Calendário", diasSemana: rows[0].diasSemana ?? [1, 2, 3, 4, 5, 6] };
  }
  return calendarioPadrao();
}

export async function calendarioPadrao(): Promise<CalendarioResumo | null> {
  const { db } = await getDb();
  const rows = await db
    .select({ id: schema.calendarios.id, nome: schema.calendarios.nome, diasSemana: schema.calendarios.diasSemana })
    .from(schema.calendarios)
    .where(and(eq(schema.calendarios.ativo, true), eq(schema.calendarios.padrao, true)))
    .limit(1);
  if (rows[0]) return rows[0];
  const fallback = await db
    .select({ id: schema.calendarios.id, nome: schema.calendarios.nome, diasSemana: schema.calendarios.diasSemana })
    .from(schema.calendarios)
    .where(eq(schema.calendarios.ativo, true))
    .limit(1);
  return fallback[0] ?? null;
}

export async function diasOperacionais(empresaId: number, de: string, ate: string) {
  const calendario = await calendarioDaEmpresa(empresaId);
  if (!calendario) return [];
  const { db } = await getDb();
  const excecoes = await db
    .select()
    .from(schema.excecoesCalendario)
    .where(
      and(
        eq(schema.excecoesCalendario.calendarioId, calendario.id),
        gte(schema.excecoesCalendario.data, de),
        lte(schema.excecoesCalendario.data, ate),
        or(isNull(schema.excecoesCalendario.empresaId), eq(schema.excecoesCalendario.empresaId, empresaId)),
      ),
    );
  const porData = new Map<string, typeof excecoes>();
  for (const ex of excecoes) {
    const list = porData.get(ex.data) ?? [];
    list.push(ex);
    porData.set(ex.data, list);
  }
  const out: string[] = [];
  for (const data of listDates(de, ate)) {
    const exs = porData.get(data) ?? [];
    const extraordinaria = exs.some((e) => e.tipo === "extraordinaria");
    const bloqueio = exs.some((e) => e.tipo !== "extraordinaria");
    const operacional = extraordinaria || (calendario.diasSemana.includes(isoWeekday(data)) && !bloqueio);
    if (operacional) out.push(data);
  }
  return out;
}

export async function gerarConferencias(input: {
  de: string;
  ate: string;
  empresaIds?: number[] | null;
  criadoPor?: number | null;
}) {
  const { db } = await getDb();
  const empresas = await db
    .select({
      id: schema.empresas.id,
      modulos: schema.empresas.modulos,
      calendarioId: schema.empresas.calendarioId,
    })
    .from(schema.empresas)
    .where(eq(schema.empresas.ativo, true));

  const filtradas =
    input.empresaIds
      ? empresas.filter((e) => input.empresaIds!.includes(e.id))
      : empresas;

  const padrao = await calendarioPadrao();
  const calIds = [...new Set(filtradas.map((e) => e.calendarioId ?? padrao?.id).filter((v): v is number => !!v))];
  const excecoes = calIds.length
    ? await db
        .select()
        .from(schema.excecoesCalendario)
        .where(
          and(
            inArray(schema.excecoesCalendario.calendarioId, calIds),
            gte(schema.excecoesCalendario.data, input.de),
            lte(schema.excecoesCalendario.data, input.ate),
          ),
        )
    : [];

  const calRows = calIds.length
    ? await db
        .select({ id: schema.calendarios.id, diasSemana: schema.calendarios.diasSemana })
        .from(schema.calendarios)
        .where(inArray(schema.calendarios.id, calIds))
    : [];
  const calMap = new Map(calRows.map((c) => [c.id, c.diasSemana]));

  const values: {
    empresaId: number;
    modulo: "caixa" | "estoque";
    data: string;
    origem: string;
  }[] = [];

  for (const empresa of filtradas) {
    const calId = empresa.calendarioId ?? padrao?.id;
    const dias = calId ? calMap.get(calId) ?? padrao?.diasSemana ?? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    for (const data of listDates(input.de, input.ate)) {
      const exs = excecoes.filter(
        (ex) => ex.calendarioId === calId && ex.data === data && (ex.empresaId === null || ex.empresaId === empresa.id),
      );
      const extraordinaria = exs.some((e) => e.tipo === "extraordinaria");
      const bloqueio = exs.some((e) => e.tipo !== "extraordinaria");
      const operacional = extraordinaria || (dias.includes(isoWeekday(data)) && !bloqueio);
      if (!operacional) continue;
      if (empresa.modulos?.caixa) values.push({ empresaId: empresa.id, modulo: "caixa", data, origem: extraordinaria ? "extraordinaria" : "calendario" });
      if (empresa.modulos?.estoque) values.push({ empresaId: empresa.id, modulo: "estoque", data, origem: extraordinaria ? "extraordinaria" : "calendario" });
    }
  }

  let geradas = 0;
  let suspensas = 0;
  let reativadas = 0;
  const previsoes = schema.conferenciasPrevistas;
  const esperadas = new Set(values.map((p) => `${p.empresaId}:${p.data}:${p.modulo}`));
  if (filtradas.length) await db.transaction(async (tx) => {
    const existentes = await tx.select().from(previsoes).where(and(
      inArray(previsoes.empresaId, filtradas.map((e) => e.id)),
      gte(previsoes.data, input.de), lte(previsoes.data, input.ate), isNull(previsoes.concluidaEm),
    )).for("update");
    const suspender: number[] = [];
    const reativar: number[] = [];
    for (const p of existentes) {
      const prevista = esperadas.has(`${p.empresaId}:${p.data}:${p.modulo}`);
      if (prevista && p.suspensaEm) reativar.push(p.id);
      if (!prevista && !p.suspensaEm) suspender.push(p.id);
    }
    const chunk = 400;
    for (let i = 0; i < suspender.length; i += chunk) {
      const alteradas = await tx.update(previsoes).set({ suspensaEm: new Date() })
        .where(inArray(previsoes.id, suspender.slice(i, i + chunk))).returning({ id: previsoes.id });
      suspensas += alteradas.length;
    }
    for (let i = 0; i < reativar.length; i += chunk) {
      const alteradas = await tx.update(previsoes).set({ suspensaEm: null })
        .where(inArray(previsoes.id, reativar.slice(i, i + chunk))).returning({ id: previsoes.id });
      reativadas += alteradas.length;
    }
    for (let i = 0; i < values.length; i += chunk) {
      const inseridas = await tx.insert(previsoes).values(values.slice(i, i + chunk))
        .onConflictDoNothing().returning({ id: previsoes.id });
      geradas += inseridas.length;
    }
  });
  return { geradas, suspensas, reativadas, previstasCalculadas: values.length, empresas: filtradas.length };
}

export async function marcarPrevistaConcluida(
  empresaId: number,
  modulo: "caixa" | "estoque",
  data: string,
) {
  const { db } = await getDb();
  await db
    .update(schema.conferenciasPrevistas)
    .set({ concluidaEm: new Date() })
    .where(
      and(
        eq(schema.conferenciasPrevistas.empresaId, empresaId),
        eq(schema.conferenciasPrevistas.modulo, modulo),
        eq(schema.conferenciasPrevistas.data, data),
      ),
    );
}

/** Verifica se todos os produtos vinculados já possuem conferência preenchida na data. */
export async function estoqueConferenciaCompleta(empresaId: number, data: string) {
  const { db } = await getDb();
  const rows = await db
    .select({
      total: sql<number>`count(*)::int`,
      preenchidos: sql<number>`count(*) FILTER (WHERE ${schema.conferenciasEstoque.estoqueFisico} IS NOT NULL AND ${schema.conferenciasEstoque.estoqueSistema} IS NOT NULL)::int`,
    })
    .from(schema.empresaProdutos)
    .leftJoin(
      schema.conferenciasEstoque,
      and(
        eq(schema.conferenciasEstoque.produtoId, schema.empresaProdutos.produtoId),
        eq(schema.conferenciasEstoque.empresaId, schema.empresaProdutos.empresaId),
        eq(schema.conferenciasEstoque.data, data),
      ),
    )
    .where(and(eq(schema.empresaProdutos.empresaId, empresaId), eq(schema.empresaProdutos.ativo, true)));
  const row = rows[0];
  return !!row && row.total > 0 && row.preenchidos >= row.total;
}

export function ultimosDiasUteis(quantidade: number, ate = new Date()): string[] {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(ate);
  const out: string[] = [];
  let cursor = hoje;
  while (out.length < quantidade) {
    if (isoWeekday(cursor) <= 6) out.push(cursor);
    cursor = addDaysISO(cursor, -1);
  }
  return out.reverse();
}
