import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "@/db";
import { hashToken, validarOrigemRequisicao, validarSenha } from "@/lib/auth";
import { auditar } from "@/lib/audit";

const schemaBody = z.object({
  token: z.string().min(10),
  senha: z.string().min(8),
  confirmacao: z.string().min(8),
});

export async function POST(req: Request) {
  try {
    validarOrigemRequisicao(req);
    const body = await req.json().catch(() => null);
    const parsed = schemaBody.safeParse(body);
    if (!parsed.success) return Response.json({ erro: "Dados inválidos." }, { status: 400 });
    const { token, senha, confirmacao } = parsed.data;
    if (senha !== confirmacao) return Response.json({ erro: "As senhas não coincidem." }, { status: 400 });
    const erroSenha = validarSenha(senha);
    if (erroSenha) return Response.json({ erro: erroSenha }, { status: 400 });

    const { db } = await getDb();
    const senhaHash = await bcrypt.hash(senha, 12);
    const redefinida = await db.transaction(async (tx) => {
      const [user] = await tx.update(schema.usuarios).set({
        senhaHash, resetTokenHash: null, resetExpiraEm: null, conviteTokenHash: null, conviteExpiraEm: null,
        emailVerificadoEm: new Date(), atualizadoEm: new Date(),
      }).where(sql`${schema.usuarios.resetTokenHash} = ${hashToken(token)} AND ${schema.usuarios.resetExpiraEm} > now()
        AND ${schema.usuarios.ativo}`).returning({ id: schema.usuarios.id });
      if (!user) return false;
      await tx.update(schema.sessoes).set({ revogadaEm: new Date() })
        .where(and(eq(schema.sessoes.usuarioId, user.id), isNull(schema.sessoes.revogadaEm)));
      await auditar({
        usuarioId: user.id, modulo: "autenticação", acao: "senha_redefinida", entidade: "usuario", entidadeId: user.id,
      }, tx);
      return true;
    });
    if (!redefinida) return Response.json({ erro: "Link inválido ou expirado. Solicite uma nova recuperação de senha." }, { status: 400 });

    return Response.json({ ok: true, mensagem: "Senha redefinida com sucesso. Faça login novamente." });
  } catch (error) {
    console.error("[reset]", error);
    return Response.json({ erro: "Não foi possível redefinir a senha." }, { status: 500 });
  }
}
