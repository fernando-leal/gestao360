import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, withApi } from "@/lib/auth";
import { isDateISO } from "@/lib/dates";

export async function PUT(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    const data = String(body?.data ?? "");
    if (!isDateISO(data)) throw new ApiError(400, "Data inválida.");
    const dados = body?.dados;
    if (!dados || typeof dados !== "object") throw new ApiError(400, "Rascunho inválido.");
    const { db } = await getDb();
    const agora = new Date();
    await db
      .insert(schema.rascunhos)
      .values({ usuarioId: user.id, escopo: "caixa", chave: data, dados, atualizadoEm: agora })
      .onConflictDoUpdate({
        target: [schema.rascunhos.usuarioId, schema.rascunhos.escopo, schema.rascunhos.chave],
        set: { dados, atualizadoEm: agora },
      });
    return { ok: true, atualizadoEm: agora.toISOString() };
  });
}

export async function DELETE(req: Request) {
  return withApi(req, null, async (user) => {
    const url = new URL(req.url);
    const data = url.searchParams.get("data") ?? "";
    const { db } = await getDb();
    await db
      .delete(schema.rascunhos)
      .where(
        and(
          eq(schema.rascunhos.usuarioId, user.id),
          eq(schema.rascunhos.escopo, "caixa"),
          eq(schema.rascunhos.chave, data),
        ),
      );
    return { ok: true };
  });
}
