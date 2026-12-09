import { z } from "zod";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { gerarToken, hashToken, isProduction, validarOrigemRequisicao } from "@/lib/auth";
import { auditar } from "@/lib/audit";
import { enviarEmail, templateEmail } from "@/lib/mailer";

const schemaBody = z.object({ email: z.string().trim().email() });

export async function POST(req: Request) {
  try {
    validarOrigemRequisicao(req);
    const body = await req.json().catch(() => null);
    const parsed = schemaBody.safeParse(body);
    const respostaGenerica = {
      ok: true,
      mensagem: "Se o e-mail informado estiver cadastrado, você receberá as instruções para redefinir sua senha.",
    };
    if (!parsed.success) return Response.json(respostaGenerica);
    const email = parsed.data.email.toLowerCase();
    const { db } = await getDb();
    const users = await db
      .select({ id: schema.usuarios.id, nome: schema.usuarios.nome, ativo: schema.usuarios.ativo })
      .from(schema.usuarios)
      .where(sql`lower(${schema.usuarios.email}) = ${email}`)
      .limit(1);
    const user = users[0];
    if (!user || !user.ativo) return Response.json(respostaGenerica);

    const token = gerarToken(32);
    const expira = new Date(Date.now() + 30 * 60 * 1000);
    await db
      .update(schema.usuarios)
      .set({ resetTokenHash: hashToken(token), resetExpiraEm: expira })
      .where(sql`${schema.usuarios.id} = ${user.id}`);

    const base = process.env.APP_URL ?? "http://localhost:3000";
    const link = `${base}/redefinir-senha?token=${token}`;
    const envio = await enviarEmail({
      to: email,
      subject: "Redefinição de senha — Gestão360",
      html: templateEmail(
        "Redefinir sua senha",
        `Olá, ${user.nome}. Recebemos uma solicitação para redefinir sua senha. O link abaixo é válido por 30 minutos e só pode ser utilizado uma vez.`,
        link,
        "Redefinir senha",
      ),
      text: `Redefina sua senha: ${link}`,
    });

    await auditar({
      usuarioId: user.id,
      modulo: "autenticação",
      acao: "solicitacao_recuperacao_senha",
      entidade: "usuario",
      entidadeId: user.id,
    });

    return Response.json({
      ...respostaGenerica,
      ...(!isProduction() ? { devLink: link, emailEnviado: envio.enviado } : {}),
    });
  } catch (error) {
    console.error("[forgot]", error);
    return Response.json(
      { ok: true, mensagem: "Se o e-mail informado estiver cadastrado, você receberá as instruções para redefinir sua senha." },
    );
  }
}
