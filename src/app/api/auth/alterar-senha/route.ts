import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { getDb, schema } from "@/db";
import { SESSION_COOKIE, hashToken, validarSenha, withApi } from "@/lib/auth";
import { auditar } from "@/lib/audit";

const schemaBody = z.object({
  senhaAtual: z.string().min(1),
  novaSenha: z.string().min(8),
  confirmacao: z.string().min(8),
});

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = schemaBody.safeParse(body);
    if (!parsed.success) return Response.json({ erro: "Dados inválidos." }, { status: 400 });
    if (parsed.data.novaSenha !== parsed.data.confirmacao) {
      return Response.json({ erro: "A confirmação não coincide com a nova senha." }, { status: 400 });
    }
    const erroSenha = validarSenha(parsed.data.novaSenha);
    if (erroSenha) return Response.json({ erro: erroSenha }, { status: 400 });

    const { db } = await getDb();
    const rows = await db
      .select({ senhaHash: schema.usuarios.senhaHash })
      .from(schema.usuarios)
      .where(eq(schema.usuarios.id, user.id))
      .limit(1);
    const hash = rows[0]?.senhaHash;
    if (!hash || !(await bcrypt.compare(parsed.data.senhaAtual, hash))) {
      return Response.json({ erro: "A senha atual está incorreta." }, { status: 400 });
    }

    await db
      .update(schema.usuarios)
      .set({ senhaHash: await bcrypt.hash(parsed.data.novaSenha, 12), atualizadoEm: new Date() })
      .where(eq(schema.usuarios.id, user.id));

    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (token) {
      await db
        .update(schema.sessoes)
        .set({ revogadaEm: new Date() })
        .where(
          and(
            eq(schema.sessoes.usuarioId, user.id),
            ne(schema.sessoes.tokenHash, hashToken(token)),
          ),
        );
    }

    await auditar({
      usuarioId: user.id,
      modulo: "minha conta",
      acao: "senha_alterada",
      entidade: "usuario",
      entidadeId: user.id,
    });

    return { ok: true, mensagem: "Senha alterada com sucesso." };
  });
}
