import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { getDb, schema } from "@/db";
import { PERMISSOES_CATALOGO } from "./constants";
import { getSettings } from "./settings";

export const SESSION_COOKIE = "g360_session";
export const COMPANY_COOKIE = "g360_empresa";
export const THEME_COOKIE = "g360_tema";

export type AuthEmpresa = {
  id: number;
  codigo: string;
  nomeFantasia: string;
  ativo: boolean;
  modulos: { caixa: boolean; estoque: boolean };
};

export type AuthUser = {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  tema: string;
  todasEmpresas: boolean;
  isAdmin: boolean;
  perfis: { id: number; nome: string }[];
  permissoes: string[];
  empresas: AuthEmpresa[];
  empresaSelecionadaId: number | null;
  empresaSelecionada: AuthEmpresa | null;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function gerarToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function isProduction() {
  return process.env.NODE_ENV === "production";
}

export const getAuthUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = hashToken(token);
  const { db } = await getDb();

  const rows = await db
    .select({
      sessaoId: schema.sessoes.id,
      usuarioId: schema.usuarios.id,
      nome: schema.usuarios.nome,
      email: schema.usuarios.email,
      telefone: schema.usuarios.telefone,
      tema: schema.usuarios.tema,
      todasEmpresas: schema.usuarios.todasEmpresas,
      ativo: schema.usuarios.ativo,
    })
    .from(schema.sessoes)
    .innerJoin(schema.usuarios, eq(schema.usuarios.id, schema.sessoes.usuarioId))
    .where(
      and(
        eq(schema.sessoes.tokenHash, tokenHash),
        isNull(schema.sessoes.revogadaEm),
        gt(schema.sessoes.expiraEm, new Date()),
        eq(schema.usuarios.ativo, true),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const perfilRows = await db
    .select({ id: schema.perfis.id, nome: schema.perfis.nome })
    .from(schema.usuarioPerfis)
    .innerJoin(schema.perfis, eq(schema.perfis.id, schema.usuarioPerfis.perfilId))
    .where(eq(schema.usuarioPerfis.usuarioId, row.usuarioId));

  const isAdmin = perfilRows.some((p) => p.nome === "Administrador");
  let permissoes: string[] = [];
  if (isAdmin) {
    permissoes = PERMISSOES_CATALOGO.map((p) => p.chave);
  } else if (perfilRows.length > 0) {
    const permRows = await db
      .selectDistinct({ chave: schema.permissoes.chave })
      .from(schema.perfilPermissoes)
      .innerJoin(schema.permissoes, eq(schema.permissoes.id, schema.perfilPermissoes.permissaoId))
      .where(
        sql`${schema.perfilPermissoes.perfilId} IN (${sql.join(
          perfilRows.map((p) => sql`${p.id}`),
          sql`, `,
        )})`,
      );
    permissoes = permRows.map((p) => p.chave);
  }

  let empresasRows: AuthEmpresa[] = [];
  if (isAdmin || row.todasEmpresas) {
    const all = await db
      .select({
        id: schema.empresas.id,
        codigo: schema.empresas.codigo,
        nomeFantasia: schema.empresas.nomeFantasia,
        ativo: schema.empresas.ativo,
        modulos: schema.empresas.modulos,
      })
      .from(schema.empresas)
      .orderBy(schema.empresas.codigo);
    empresasRows = all;
  } else {
    const linked = await db
      .select({
        id: schema.empresas.id,
        codigo: schema.empresas.codigo,
        nomeFantasia: schema.empresas.nomeFantasia,
        ativo: schema.empresas.ativo,
        modulos: schema.empresas.modulos,
      })
      .from(schema.usuarioEmpresas)
      .innerJoin(schema.empresas, eq(schema.empresas.id, schema.usuarioEmpresas.empresaId))
      .where(eq(schema.usuarioEmpresas.usuarioId, row.usuarioId))
      .orderBy(schema.empresas.codigo);
    empresasRows = linked;
  }

  const cookieStore2 = await cookies();
  const raw = cookieStore2.get(COMPANY_COOKIE)?.value;
  let empresaSelecionadaId: number | null = null;
  if (raw && raw !== "all") {
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && empresasRows.some((e) => e.id === parsed)) {
      empresaSelecionadaId = parsed;
    }
  } else if (!raw && empresasRows.filter((e) => e.ativo).length === 1) {
    empresaSelecionadaId = empresasRows.find((e) => e.ativo)!.id;
  }

  return {
    id: row.usuarioId,
    nome: row.nome,
    email: row.email,
    telefone: row.telefone,
    tema: row.tema,
    todasEmpresas: row.todasEmpresas,
    isAdmin,
    perfis: perfilRows,
    permissoes,
    empresas: empresasRows,
    empresaSelecionadaId,
    empresaSelecionada: empresasRows.find((e) => e.id === empresaSelecionadaId) ?? null,
  };
});

export async function requireUser(): Promise<AuthUser> {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(permission: string | string[]): Promise<AuthUser> {
  const user = await requireUser();
  const list = Array.isArray(permission) ? permission : [permission];
  if (!list.every((p) => user.permissoes.includes(p))) redirect("/sem-acesso");
  return user;
}

export function hasPermission(user: AuthUser | null, permission: string | string[]) {
  if (!user) return false;
  const list = Array.isArray(permission) ? permission : [permission];
  return list.every((p) => user.permissoes.includes(p));
}

export function hasAnyPermission(user: AuthUser | null, permission: string | string[]) {
  if (!user) return false;
  const list = Array.isArray(permission) ? permission : [permission];
  return list.some((p) => user.permissoes.includes(p));
}

export function empresaAutorizada(user: AuthUser, empresaId: number | null | undefined) {
  if (!empresaId) return false;
  return user.empresas.some((e) => e.id === empresaId);
}

export function empresaIdsPermitidas(user: AuthUser): number[] {
  return user.empresas.map((e) => e.id);
}

export async function criarSessao(
  usuarioId: number,
  meta: { ip?: string | null; userAgent?: string | null },
) {
  const { db } = await getDb();
  const settings = await getSettings();
  const token = gerarToken(32);
  const horas = Number(settings["seguranca.sessao_horas"]) || 12;
  const expiraEm = new Date(Date.now() + horas * 60 * 60 * 1000);
  await db.insert(schema.sessoes).values({
    id: crypto.randomUUID(),
    usuarioId,
    tokenHash: hashToken(token),
    expiraEm,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });
  await db.update(schema.usuarios).set({ ultimoAcessoEm: new Date() }).where(eq(schema.usuarios.id, usuarioId));
  return { token, expiraEm };
}

export async function encerrarSessaoAtual() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const { db } = await getDb();
  await db
    .update(schema.sessoes)
    .set({ revogadaEm: new Date() })
    .where(eq(schema.sessoes.tokenHash, hashToken(token)));
}

export async function revogarTodasSessoes(usuarioId: number) {
  const { db } = await getDb();
  await db
    .update(schema.sessoes)
    .set({ revogadaEm: new Date() })
    .where(and(eq(schema.sessoes.usuarioId, usuarioId), isNull(schema.sessoes.revogadaEm)));
}

export function validarSenha(senha: string): string | null {
  if (senha.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (!/[A-Z]/.test(senha)) return "A senha deve conter pelo menos uma letra maiúscula.";
  if (!/[a-z]/.test(senha)) return "A senha deve conter pelo menos uma letra minúscula.";
  if (!/[0-9]/.test(senha)) return "A senha deve conter pelo menos um número.";
  return null;
}

export function gerarNumeroDivergencia(id: number, dataRef: string, tipo: "financeira" | "estoque") {
  const prefixo = tipo === "financeira" ? "FIN" : "EST";
  return `${prefixo}-${dataRef.slice(0, 4)}-${String(id).padStart(6, "0")}`;
}

export async function registrarTentativaLogin(email: string | null, ip: string | null, sucesso: boolean) {
  const { db } = await getDb();
  await db.insert(schema.tentativasLogin).values({ email, ip, sucesso });
}

export async function loginBloqueado(email: string, ip: string | null) {
  const { db } = await getDb();
  const settings = await getSettings();
  const max = Number(settings["seguranca.max_tentativas"]) || 5;
  const rows = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.tentativasLogin)
    .where(
      and(
        sql`lower(${schema.tentativasLogin.email}) = lower(${email})`,
        eq(schema.tentativasLogin.sucesso, false),
        sql`${schema.tentativasLogin.criadoEm} > now() - interval '15 minutes'`,
        ip ? sql`(${schema.tentativasLogin.ip} = ${ip} OR ${schema.tentativasLogin.ip} IS NULL)` : sql`true`,
      ),
    );
  return (rows[0]?.total ?? 0) >= max;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function requireApi(permission?: string | string[]): Promise<AuthUser> {
  const user = await getAuthUser();
  if (!user) throw new ApiError(401, "Sessão expirada. Faça login novamente.");
  if (permission) {
    const list = Array.isArray(permission) ? permission : [permission];
    if (!list.every((p) => user.permissoes.includes(p))) {
      throw new ApiError(403, "Você não possui permissão para esta ação.");
    }
  }
  return user;
}

export function assertEmpresa(user: AuthUser, empresaId: number | string | null | undefined) {
  const id = Number(empresaId);
  if (!Number.isInteger(id) || !user.empresas.some((e) => e.id === id)) {
    throw new ApiError(403, "Empresa não autorizada para este usuário.");
  }
  return id;
}

export function getRequestIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() ?? null;
  return req.headers.get("x-real-ip");
}

export function validarOrigemRequisicao(req: Request) {
  verificarOrigem(req);
}

function verificarOrigem(req: Request) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (!origin) return; // chamadas server-side / ferramentas
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(req.url).origin);
  } catch {}
  if (process.env.APP_URL) {
    try {
      allowed.add(new URL(process.env.APP_URL).origin);
    } catch {}
  }
  if (!allowed.has(origin)) {
    throw new ApiError(403, "Origem da requisição não permitida.");
  }
}

export async function withApi(
  req: Request,
  permission: string | string[] | null,
  handler: (user: AuthUser) => Promise<unknown>,
): Promise<Response> {
  try {
    verificarOrigem(req);
    const user = await requireApi(permission ?? undefined);
    const result = await handler(user);
    if (result instanceof Response) return result;
    return Response.json(result ?? { ok: true });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ erro: error.message, detalhes: error.details }, { status: error.status });
    }
    const err = error as { code?: string; cause?: { code?: string } } | null;
    const codigo = err?.code ?? err?.cause?.code;
    if (codigo === "23505") {
      return Response.json(
        { erro: "Já existe um registro com estes dados. Verifique duplicidades." },
        { status: 409 },
      );
    }
    if (codigo === "23503") {
      return Response.json({ erro: "Registro relacionado não encontrado." }, { status: 409 });
    }
    console.error("[api]", error);
    return Response.json({ erro: "Erro interno ao processar a solicitação." }, { status: 500 });
  }
}
