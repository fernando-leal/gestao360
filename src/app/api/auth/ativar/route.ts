import { z } from "zod";
import { sql } from "drizzle-orm";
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
    const [user] = await db
      .update(schema.usuarios)
      .set({
        senhaHash: await bcrypt.hash(senha, 12),
        conviteTokenHash: null,
        conviteExpiraEm: null,
        emailVerificadoEm: new Date(),
        atualizadoEm: new Date(),
      })
      .where(sql`${schema.usuarios.conviteTokenHash} = ${hashToken(token)} AND ${schema.usuarios.conviteExpiraEm} > now()
        AND ${schema.usuarios.ativo} AND ${schema.usuarios.senhaHash} IS NULL`)
      .returning({ id: schema.usuarios.id });
    if (!user) return Response.json({ erro: "Convite inválido ou expirado. Solicite um novo convite ao administrador." }, { status: 400 });

    await auditar({
      usuarioId: user.id,
      modulo: "autenticação",
      acao: "convite_ativado",
      entidade: "usuario",
      entidadeId: user.id,
    });

    return Response.json({ ok: true, mensagem: "Acesso ativado com sucesso. Faça login para continuar." });
  } catch (error) {
    console.error("[activate]", error);
    return Response.json({ erro: "Não foi possível ativar o acesso." }, { status: 500 });
  }
}
