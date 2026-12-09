import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, withApi } from "@/lib/auth";
import { marcarComoLida, marcarTodasComoLidas } from "@/lib/notifications";

export async function GET(req: Request) {
  return withApi(req, "notificacoes.ver", async (user) => {
    const { db } = await getDb();
    const limit = Math.max(1, Math.min(50, Math.trunc(Number(new URL(req.url).searchParams.get("limit")) || 10)));
    const itens = await db
      .select()
      .from(schema.notificacoes)
      .where(eq(schema.notificacoes.usuarioId, user.id))
      .orderBy(desc(schema.notificacoes.criadoEm))
      .limit(limit);
    const contagem = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.notificacoes)
      .where(and(eq(schema.notificacoes.usuarioId, user.id), isNull(schema.notificacoes.lidaEm)));
    return { itens, naoLidas: contagem[0]?.total ?? 0 };
  });
}

export async function POST(req: Request) {
  return withApi(req, "notificacoes.ver", async (user) => {
    const body = await req.json().catch(() => null);
    if (body?.todas === true) {
      await marcarTodasComoLidas(user.id);
    } else if (Array.isArray(body?.ids) && body.ids.length <= 200 && body.ids.every((id: unknown) => Number.isSafeInteger(id) && Number(id) > 0)) {
      await marcarComoLida(user.id, body.ids);
    } else {
      throw new ApiError(400, "Informe as notificações para marcar como lidas.");
    }
    return { ok: true };
  });
}
