import { z } from "zod";
import bcrypt from "bcryptjs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, gerarToken, hashToken, isProduction, validarSenha, type AuthUser } from "@/lib/auth";
import { auditar } from "@/lib/audit";
import { enviarEmail, templateEmail } from "@/lib/mailer";

export const usuarioSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do usuário.").max(120),
  email: z.string().trim().email("Informe um e-mail válido.").max(160),
  telefone: z.string().trim().max(40).nullable().optional(),
  ativo: z.boolean().default(true),
  todasEmpresas: z.boolean().default(false),
  perfilIds: z.array(z.number().int().positive()).default([]),
  empresaIds: z.array(z.number().int().positive()).default([]),
});

export type UsuarioInput = z.infer<typeof usuarioSchema>;

function normalizar(input: UsuarioInput) {
  return {
    nome: input.nome.trim(),
    email: input.email.toLowerCase().trim(),
    telefone: input.telefone?.trim() || null,
    ativo: input.ativo,
    todasEmpresas: input.todasEmpresas,
    perfilIds: [...new Set(input.perfilIds)],
    empresaIds: input.todasEmpresas ? [] : [...new Set(input.empresaIds)],
  };
}

async function validarVinculos(user: AuthUser, input: ReturnType<typeof normalizar>) {
  const { db } = await getDb();
  const empresasPermitidas = new Set(user.empresas.map((e) => e.id));
  if (!user.isAdmin && !user.todasEmpresas && input.todasEmpresas) {
    throw new ApiError(403, "Você não pode conceder acesso a todas as empresas.");
  }
  if (!user.isAdmin && input.empresaIds.some((id) => !empresasPermitidas.has(id))) {
    throw new ApiError(403, "Você só pode vincular empresas às quais tem acesso.");
  }
  if (input.perfilIds.length > 0) {
    const perfis = await db
      .select({ id: schema.perfis.id, nome: schema.perfis.nome })
      .from(schema.perfis)
      .where(inArray(schema.perfis.id, input.perfilIds));
    if (perfis.length !== input.perfilIds.length) throw new ApiError(400, "Um ou mais perfis informados não existem.");
    if (!user.isAdmin && perfis.some((perfil) => perfil.nome === "Administrador")) {
      throw new ApiError(403, "Somente administradores podem atribuir esse perfil.");
    }
  }
  if (!user.isAdmin && input.perfilIds.length > 0) {
    const permissoes = await db
      .select({ chave: schema.permissoes.chave })
      .from(schema.perfilPermissoes)
      .innerJoin(schema.permissoes, eq(schema.permissoes.id, schema.perfilPermissoes.permissaoId))
      .where(inArray(schema.perfilPermissoes.perfilId, input.perfilIds));
    const naoConcedidas = permissoes.filter((p) => !user.permissoes.includes(p.chave));
    if (naoConcedidas.length > 0) {
      throw new ApiError(403, "Você não pode atribuir perfis com permissões que você não possui.");
    }
  }
}

async function sincronizarPerfis(usuarioId: number, perfilIds: number[]) {
  const { db } = await getDb();
  await db.delete(schema.usuarioPerfis).where(eq(schema.usuarioPerfis.usuarioId, usuarioId));
  if (perfilIds.length > 0) {
    await db.insert(schema.usuarioPerfis).values(perfilIds.map((perfilId) => ({ usuarioId, perfilId })));
  }
}

async function sincronizarEmpresas(usuarioId: number, empresaIds: number[], todasEmpresas: boolean) {
  const { db } = await getDb();
  await db.delete(schema.usuarioEmpresas).where(eq(schema.usuarioEmpresas.usuarioId, usuarioId));
  if (!todasEmpresas && empresaIds.length > 0) {
    await db.insert(schema.usuarioEmpresas).values(empresaIds.map((empresaId) => ({ usuarioId, empresaId })));
  }
}

function linkConvite(token: string) {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/ativar?token=${token}`;
}

async function enviarConvite(email: string, nome: string, token: string) {
  const link = linkConvite(token);
  const envio = await enviarEmail({
    to: email,
    subject: "Convite de acesso — Gestão360",
    html: templateEmail(
      "Bem-vindo(a) ao Gestão360",
      `Olá, ${nome}. Sua conta foi criada. Defina sua senha pelo botão abaixo. O convite é válido por 7 dias e só pode ser utilizado uma vez.`,
      link,
      "Ativar minha conta",
    ),
    text: `Ative sua conta: ${link}`,
  });
  return { link, enviado: envio.enviado };
}

async function carregarAlvo(user: AuthUser, usuarioId: number) {
  const { db } = await getDb();
  const [alvo] = await db.select().from(schema.usuarios).where(eq(schema.usuarios.id, usuarioId));
  if (!alvo) throw new ApiError(404, "Usuário não encontrado.");
  if (!user.isAdmin) {
    const [perfis, empresas] = await Promise.all([
      db.select({ id: schema.usuarioPerfis.perfilId }).from(schema.usuarioPerfis).where(eq(schema.usuarioPerfis.usuarioId, usuarioId)),
      db.select({ id: schema.usuarioEmpresas.empresaId }).from(schema.usuarioEmpresas).where(eq(schema.usuarioEmpresas.usuarioId, usuarioId)),
    ]);
    await validarVinculos(user, normalizar({
      nome: alvo.nome, email: alvo.email, telefone: alvo.telefone, ativo: alvo.ativo, todasEmpresas: alvo.todasEmpresas,
      perfilIds: perfis.map(({ id }) => id), empresaIds: empresas.map(({ id }) => id),
    }));
  }
  return alvo;
}


export async function criarUsuario(user: AuthUser, body: unknown) {
  const parsed = usuarioSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const input = normalizar(parsed.data);
  await validarVinculos(user, input);

  const { db } = await getDb();
  const existente = await db
    .select({ id: schema.usuarios.id })
    .from(schema.usuarios)
    .where(sql`lower(${schema.usuarios.email}) = ${input.email}`)
    .limit(1);
  if (existente[0]) throw new ApiError(409, "Já existe um usuário com este e-mail.");

  const token = gerarToken(32);
  const expira = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [criado] = await db
    .insert(schema.usuarios)
    .values({
      nome: input.nome,
      email: input.email,
      telefone: input.telefone,
      ativo: input.ativo,
      todasEmpresas: input.todasEmpresas,
      conviteTokenHash: hashToken(token),
      conviteExpiraEm: expira,
    })
    .returning();

  await sincronizarPerfis(criado.id, input.perfilIds);
  await sincronizarEmpresas(criado.id, input.empresaIds, input.todasEmpresas);

  const envio = input.ativo ? await enviarConvite(input.email, input.nome, token) : { enviado: false, link: linkConvite(token) };

  await auditar({
    usuarioId: user.id,
    modulo: "usuários",
    acao: "usuario_criado",
    entidade: "usuario",
    entidadeId: criado.id,
    valoresDepois: {
      nome: criado.nome,
      email: criado.email,
      ativo: criado.ativo,
      todasEmpresas: criado.todasEmpresas,
      perfis: input.perfilIds,
      empresas: input.empresaIds,
      conviteEnviado: envio.enviado,
    },
  });

  return {
    usuario: { id: criado.id, nome: criado.nome, email: criado.email },
    conviteEnviado: envio.enviado,
    linkConvite: !isProduction() ? envio.link : undefined,
  };
}

export async function atualizarUsuario(user: AuthUser, usuarioId: number, body: unknown) {
  const parsed = usuarioSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const input = normalizar(parsed.data);
  await validarVinculos(user, input);

  if (usuarioId === user.id && !input.ativo) throw new ApiError(400, "Você não pode inativar o próprio usuário.");

  const { db } = await getDb();
  const atual = await carregarAlvo(user, usuarioId);
  if (user.isAdmin && usuarioId === user.id && !user.perfis.some((p) => p.nome === "Administrador" && input.perfilIds.includes(p.id))) {
    throw new ApiError(400, "Você não pode remover o próprio perfil de Administrador.");
  }

  const duplicado = await db
    .select({ id: schema.usuarios.id })
    .from(schema.usuarios)
    .where(and(sql`lower(${schema.usuarios.email}) = ${input.email}`, sql`${schema.usuarios.id} <> ${usuarioId}`))
    .limit(1);
  if (duplicado[0]) throw new ApiError(409, "Já existe outro usuário com este e-mail.");

  if (!user.isAdmin && atual.todasEmpresas && !input.todasEmpresas) {
    throw new ApiError(403, "Somente administradores podem restringir o escopo de empresas.");
  }

  await db
    .update(schema.usuarios)
    .set({
      nome: input.nome,
      email: input.email,
      telefone: input.telefone,
      ativo: input.ativo,
      todasEmpresas: input.todasEmpresas,
      atualizadoEm: new Date(),
    })
    .where(eq(schema.usuarios.id, usuarioId));

  await sincronizarPerfis(usuarioId, input.perfilIds);
  await sincronizarEmpresas(usuarioId, input.empresaIds, input.todasEmpresas);

  if (!input.ativo) {
    await db
      .update(schema.sessoes)
      .set({ revogadaEm: new Date() })
      .where(and(eq(schema.sessoes.usuarioId, usuarioId), sql`${schema.sessoes.revogadaEm} IS NULL`));
  }

  await auditar({
    usuarioId: user.id,
    modulo: "usuários",
    acao: "usuario_atualizado",
    entidade: "usuario",
    entidadeId: usuarioId,
    valoresAntes: {
      nome: atual.nome,
      email: atual.email,
      telefone: atual.telefone,
      ativo: atual.ativo,
      todasEmpresas: atual.todasEmpresas,
    },
    valoresDepois: {
      nome: input.nome,
      email: input.email,
      telefone: input.telefone,
      ativo: input.ativo,
      todasEmpresas: input.todasEmpresas,
      perfis: input.perfilIds,
      empresas: input.empresaIds,
    },
  });

  return { ok: true };
}

export async function reenviarConvite(user: AuthUser, usuarioId: number) {
  const { db } = await getDb();
  const alvo = await carregarAlvo(user, usuarioId);
  if (!alvo.ativo) throw new ApiError(400, "Ative o usuário antes de enviar o convite.");
  if (alvo.senhaHash) throw new ApiError(409, "A conta já foi ativada. Use a redefinição de senha.");
  const token = gerarToken(32);
  const expira = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db
    .update(schema.usuarios)
    .set({ conviteTokenHash: hashToken(token), conviteExpiraEm: expira, atualizadoEm: new Date() })
    .where(eq(schema.usuarios.id, usuarioId));
  const envio = await enviarConvite(alvo.email, alvo.nome, token);
  await auditar({
    usuarioId: user.id,
    modulo: "usuários",
    acao: "convite_reenviado",
    entidade: "usuario",
    entidadeId: usuarioId,
    valoresDepois: { enviado: envio.enviado },
  });
  return { conviteEnviado: envio.enviado, linkConvite: !isProduction() ? envio.link : undefined };
}

export async function gerarLinkRedefinicao(user: AuthUser, usuarioId: number) {
  const { db } = await getDb();
  const alvo = await carregarAlvo(user, usuarioId);
  const token = gerarToken(32);
  const expira = new Date(Date.now() + 30 * 60 * 1000);
  await db
    .update(schema.usuarios)
    .set({ resetTokenHash: hashToken(token), resetExpiraEm: expira, atualizadoEm: new Date() })
    .where(eq(schema.usuarios.id, usuarioId));
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/redefinir-senha?token=${token}`;
  const envio = await enviarEmail({
    to: alvo.email,
    subject: "Redefinição de senha — Gestão360",
    html: templateEmail(
      "Redefinir senha",
      `Olá, ${alvo.nome}. Um administrador solicitou a redefinição da sua senha. O link é válido por 30 minutos e só pode ser usado uma vez.`,
      link,
      "Redefinir senha",
    ),
    text: `Redefina sua senha: ${link}`,
  });
  await auditar({
    usuarioId: user.id,
    modulo: "usuários",
    acao: "link_redefinicao_gerado",
    entidade: "usuario",
    entidadeId: usuarioId,
    valoresDepois: { email: alvo.email, enviado: envio.enviado },
  });
  return { enviado: envio.enviado, link: !isProduction() ? link : undefined };
}

export async function definirSenhaTemporaria(user: AuthUser, usuarioId: number, senha: string) {
  const { db } = await getDb();
  const alvo = await carregarAlvo(user, usuarioId);
  const erroSenha = validarSenha(senha);
  if (erroSenha) throw new ApiError(400, erroSenha);
  await db
    .update(schema.usuarios)
    .set({ senhaHash: await bcrypt.hash(senha, 12), conviteTokenHash: null, conviteExpiraEm: null, atualizadoEm: new Date() })
    .where(eq(schema.usuarios.id, usuarioId));
  await db
    .update(schema.sessoes)
    .set({ revogadaEm: new Date() })
    .where(and(eq(schema.sessoes.usuarioId, usuarioId), sql`${schema.sessoes.revogadaEm} IS NULL`));
  await auditar({
    usuarioId: user.id,
    modulo: "usuários",
    acao: "senha_redefinida_por_admin",
    entidade: "usuario",
    entidadeId: usuarioId,
    valoresDepois: { email: alvo.email },
  });
  return { ok: true };
}
