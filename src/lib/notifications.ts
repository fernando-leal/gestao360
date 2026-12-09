import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type NotificacaoInput = {
  empresaId?: number | null;
  tipo: string;
  titulo: string;
  mensagem: string;
  link?: string | null;
  chave?: string | null;
  usuarioIds?: number[];
  excluirUsuarioId?: number | null;
};

/** Cria notificações para os usuários com acesso à empresa (ou para usuários específicos). */
export async function notificar(input: NotificacaoInput) {
  const { db } = await getDb();
  let ids = input.usuarioIds;
  if (!ids) {
    const conditions = [eq(schema.usuarios.ativo, true)];
    if (input.empresaId) {
      const vinculados = await db
        .select({ id: schema.usuarioEmpresas.usuarioId })
        .from(schema.usuarioEmpresas)
        .where(eq(schema.usuarioEmpresas.empresaId, input.empresaId));
      const cond = [eq(schema.usuarios.todasEmpresas, true)];
      if (vinculados.length > 0) cond.push(inArray(schema.usuarios.id, vinculados.map((v) => v.id)));
      conditions.push(or(...cond)!);
    }
    const rows = await db
      .select({ id: schema.usuarios.id })
      .from(schema.usuarios)
      .where(and(...conditions));
    ids = rows.map((r) => r.id);
  }
  ids = ids.filter((id) => id !== input.excluirUsuarioId);
  if (ids.length === 0) return 0;

  const values = ids.map((usuarioId) => ({
    usuarioId,
    empresaId: input.empresaId ?? null,
    tipo: input.tipo,
    titulo: input.titulo,
    mensagem: input.mensagem,
    link: input.link ?? null,
    chave: input.chave ? `${input.chave}:${usuarioId}` : null,
  }));
  await db.insert(schema.notificacoes).values(values).onConflictDoNothing();
  return values.length;
}

export async function marcarComoLida(usuarioId: number, ids: number[]) {
  if (ids.length === 0) return;
  const { db } = await getDb();
  await db
    .update(schema.notificacoes)
    .set({ lidaEm: new Date() })
    .where(and(eq(schema.notificacoes.usuarioId, usuarioId), inArray(schema.notificacoes.id, ids), isNull(schema.notificacoes.lidaEm)));
}

export async function marcarTodasComoLidas(usuarioId: number) {
  const { db } = await getDb();
  await db
    .update(schema.notificacoes)
    .set({ lidaEm: new Date() })
    .where(and(eq(schema.notificacoes.usuarioId, usuarioId), isNull(schema.notificacoes.lidaEm)));
}

export async function contarNaoLidas(usuarioId: number) {
  const { db } = await getDb();
  const rows = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.notificacoes)
    .where(and(eq(schema.notificacoes.usuarioId, usuarioId), isNull(schema.notificacoes.lidaEm)));
  return rows[0]?.total ?? 0;
}
