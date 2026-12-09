import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ApiError, SESSION_COOKIE, getRequestIp, hashToken, withApi } from "@/lib/auth";

const dadosSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  telefone: z.string().trim().max(40),
});

export async function PATCH(req: Request) {
  return withApi(req, null, async (user) => {
    const dados = dadosSchema.safeParse(await req.json().catch(() => null));
    if (!dados.success) throw new ApiError(400, "Confira o nome e o telefone.");
    const { db } = await getDb();
    await db.transaction(async (tx) => {
      const [antes] = await tx.select({ nome: schema.usuarios.nome, telefone: schema.usuarios.telefone })
        .from(schema.usuarios).where(eq(schema.usuarios.id, user.id)).for("update");
      const depois = { nome: dados.data.nome, telefone: dados.data.telefone || null };
      if (!antes || (antes.nome === depois.nome && antes.telefone === depois.telefone)) return;
      await tx.update(schema.usuarios).set({ ...depois, atualizadoEm: new Date() }).where(eq(schema.usuarios.id, user.id));
      await tx.insert(schema.logsAuditoria).values({
        usuarioId: user.id, modulo: "usuários", acao: "conta_atualizada", entidade: "usuario",
        entidadeId: String(user.id), valoresAntes: antes, valoresDepois: depois, ip: getRequestIp(req),
      });
    });
    return { ok: true };
  });
}

export async function DELETE(req: Request) {
  return withApi(req, null, async (user) => {
    const dados = z.object({ sessaoId: z.string().min(1).max(100) }).safeParse(await req.json().catch(() => null));
    if (!dados.success) throw new ApiError(400, "Sessão inválida.");
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) throw new ApiError(401, "Sessão expirada.");
    const { db } = await getDb();
    const agora = new Date();
    await db.transaction(async (tx) => {
      const sessoes = await tx.update(schema.sessoes).set({ revogadaEm: agora }).where(and(
        eq(schema.sessoes.usuarioId, user.id), isNull(schema.sessoes.revogadaEm), gt(schema.sessoes.expiraEm, agora),
        ne(schema.sessoes.tokenHash, hashToken(token)),
        dados.data.sessaoId === "outras" ? undefined : eq(schema.sessoes.id, dados.data.sessaoId),
      )).returning({ id: schema.sessoes.id });
      if (sessoes.length) await tx.insert(schema.logsAuditoria).values({
        usuarioId: user.id, modulo: "segurança", acao: "sessoes_revogadas",
        valoresDepois: { quantidade: sessoes.length }, ip: getRequestIp(req),
      });
    });
    return { ok: true };
  });
}
