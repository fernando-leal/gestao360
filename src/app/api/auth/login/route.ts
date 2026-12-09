import { z } from "zod";
import { sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "@/db";
import {
  SESSION_COOKIE,
  criarSessao,
  getRequestIp,
  isProduction,
  loginBloqueado,
  registrarTentativaLogin,
  validarOrigemRequisicao,
} from "@/lib/auth";
import { auditar } from "@/lib/audit";
import { cookies } from "next/headers";

const schemaLogin = z.object({
  email: z.string().trim().email("Informe um e-mail válido."),
  next: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    validarOrigemRequisicao(req);
    const ip = getRequestIp(req);
    const body = await req.json().catch(() => null);
    const parsed = schemaLogin.safeParse(body);
    if (!parsed.success) {
      return Response.json({ erro: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
    }
    const { email } = parsed.data;
    const senha = typeof body?.senha === "string" ? body.senha : "";
    if (!senha) return Response.json({ erro: "Informe sua senha." }, { status: 400 });

    if (await loginBloqueado(email, ip)) {
      return Response.json(
        { erro: "Muitas tentativas sem sucesso. Aguarde 15 minutos e tente novamente." },
        { status: 429 },
      );
    }

    const { db } = await getDb();
    const users = await db
      .select()
      .from(schema.usuarios)
      .where(sql`lower(${schema.usuarios.email}) = lower(${email})`)
      .limit(1);
    const user = users[0];
    const ok = !!user && user.ativo && !!user.senhaHash && (await bcrypt.compare(senha, user.senhaHash!));

    await registrarTentativaLogin(email, ip, ok);

    if (!ok || !user) {
      if (user) {
        await auditar({
          usuarioId: user.id,
          modulo: "autenticação",
          acao: "login_falha",
          entidade: "usuario",
          entidadeId: user.id,
          ip,
        });
      }
      return Response.json({ erro: "E-mail ou senha inválidos." }, { status: 401 });
    }

    if (user.senhaHash === null) {
      return Response.json({ erro: "A conta ainda não foi ativada. Verifique o convite enviado por e-mail." }, { status: 403 });
    }

    const { token, expiraEm } = await criarSessao(user.id, { ip, userAgent: req.headers.get("user-agent") });
    const store = await cookies();
    store.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction(),
      path: "/",
      expires: expiraEm,
    });
    store.delete("g360_empresa");

    await auditar({
      usuarioId: user.id,
      modulo: "autenticação",
      acao: "login_sucesso",
      entidade: "usuario",
      entidadeId: user.id,
      ip,
    });

    const next = typeof parsed.data.next === "string" && parsed.data.next.startsWith("/") && !parsed.data.next.startsWith("//") ? parsed.data.next : "/dashboard";
    return Response.json({ ok: true, redirect: next });
  } catch (error) {
    console.error("[login]", error);
    return Response.json({ erro: "Não foi possível concluir o acesso. Tente novamente." }, { status: 500 });
  }
}
