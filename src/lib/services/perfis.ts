import { z } from "zod";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, type AuthUser } from "@/lib/auth";
import { auditar } from "@/lib/audit";

export const perfilSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do perfil.").max(80),
  descricao: z.string().trim().max(500).nullable().optional(),
  permissaoChaves: z.array(z.string().trim().min(1)).default([]),
});

export type PerfilInput = z.infer<typeof perfilSchema>;

async function permissoesPorChaves(chaves: string[]) {
  const { db } = await getDb();
  if (chaves.length === 0) return [];
  return db
    .select({ id: schema.permissoes.id, chave: schema.permissoes.chave })
    .from(schema.permissoes)
    .where(inArray(schema.permissoes.chave, [...new Set(chaves)]));
}

async function aplicarPermissoes(perfilId: number, chaves: string[]) {
  const { db } = await getDb();
  const permissoes = await permissoesPorChaves(chaves);
  await db.delete(schema.perfilPermissoes).where(eq(schema.perfilPermissoes.perfilId, perfilId));
  if (permissoes.length > 0) {
    await db.insert(schema.perfilPermissoes).values(permissoes.map((p) => ({ perfilId, permissaoId: p.id })));
  }
  return permissoes.map((p) => p.chave);
}

async function validarPerfilExistente(user: AuthUser, perfil: typeof schema.perfis.$inferSelect) {
  if (perfil.nome === "Administrador") {
    throw new ApiError(403, "O perfil Administrador é protegido e possui todas as permissões.");
  }
  if (user.isAdmin) return;
  const { db } = await getDb();
  const chaves = await db.select({ chave: schema.permissoes.chave }).from(schema.perfilPermissoes)
    .innerJoin(schema.permissoes, eq(schema.permissoes.id, schema.perfilPermissoes.permissaoId))
    .where(eq(schema.perfilPermissoes.perfilId, perfil.id));
  validarConcessao(user, chaves.map(({ chave }) => chave));
}

function validarConcessao(user: AuthUser, chaves: string[]) {
  if (user.isAdmin) return;
  const naoConcedidas = chaves.filter((c) => !user.permissoes.includes(c));
  if (naoConcedidas.length > 0) {
    throw new ApiError(403, "Você não pode conceder permissões que não possui.");
  }
}

export async function criarPerfil(user: AuthUser, body: unknown) {
  const parsed = perfilSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const input = parsed.data;
  if (input.nome.toLowerCase() === "administrador") throw new ApiError(400, "Nome reservado.");
  validarConcessao(user, input.permissaoChaves);

  const { db } = await getDb();
  const existente = await db
    .select({ id: schema.perfis.id })
    .from(schema.perfis)
    .where(sql`lower(${schema.perfis.nome}) = ${input.nome.toLowerCase()}`)
    .limit(1);
  if (existente[0]) throw new ApiError(409, "Já existe um perfil com este nome.");

  const [criado] = await db
    .insert(schema.perfis)
    .values({ nome: input.nome, descricao: input.descricao?.trim() || null, sistema: false })
    .returning();
  const chaves = await aplicarPermissoes(criado.id, input.permissaoChaves);

  await auditar({
    usuarioId: user.id,
    modulo: "perfis",
    acao: "perfil_criado",
    entidade: "perfil",
    entidadeId: criado.id,
    valoresDepois: { nome: criado.nome, descricao: criado.descricao, permissoes: chaves },
  });
  return { perfil: criado, permissoes: chaves };
}

export async function atualizarPerfil(user: AuthUser, perfilId: number, body: unknown) {
  const parsed = perfilSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const input = parsed.data;
  validarConcessao(user, input.permissaoChaves);

  const { db } = await getDb();
  const rows = await db.select().from(schema.perfis).where(eq(schema.perfis.id, perfilId)).limit(1);
  const perfil = rows[0];
  if (!perfil) throw new ApiError(404, "Perfil não encontrado.");

  await validarPerfilExistente(user, perfil);
  if (input.nome.toLowerCase() === "administrador") throw new ApiError(400, "Nome reservado.");

  const duplicado = await db
    .select({ id: schema.perfis.id })
    .from(schema.perfis)
    .where(and(sql`lower(${schema.perfis.nome}) = ${input.nome.toLowerCase()}`, sql`${schema.perfis.id} <> ${perfilId}`))
    .limit(1);
  if (duplicado[0]) throw new ApiError(409, "Já existe outro perfil com este nome.");

  await db
    .update(schema.perfis)
    .set({
      nome: perfil.sistema ? perfil.nome : input.nome,
      descricao: input.descricao?.trim() || null,
      atualizadoEm: new Date(),
    })
    .where(eq(schema.perfis.id, perfilId));
  const chaves = await aplicarPermissoes(perfilId, input.permissaoChaves);

  await auditar({
    usuarioId: user.id,
    modulo: "perfis",
    acao: "perfil_atualizado",
    entidade: "perfil",
    entidadeId: perfilId,
    valoresAntes: { nome: perfil.nome, descricao: perfil.descricao },
    valoresDepois: { nome: perfil.sistema ? perfil.nome : input.nome, descricao: input.descricao?.trim() || null, permissoes: chaves },
  });
  return { ok: true, permissoes: chaves };
}

export async function excluirPerfil(user: AuthUser, perfilId: number) {
  const { db } = await getDb();
  const rows = await db.select().from(schema.perfis).where(eq(schema.perfis.id, perfilId)).limit(1);
  const perfil = rows[0];
  if (!perfil) throw new ApiError(404, "Perfil não encontrado.");
  if (perfil.sistema) throw new ApiError(400, "Perfis padrão do sistema não podem ser excluídos.");
  await validarPerfilExistente(user, perfil);
  const vinculos = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.usuarioPerfis)
    .where(eq(schema.usuarioPerfis.perfilId, perfilId));
  if ((vinculos[0]?.total ?? 0) > 0) throw new ApiError(409, "Existem usuários vinculados a este perfil. Desvincule antes de excluir.");

  await db.delete(schema.perfilPermissoes).where(eq(schema.perfilPermissoes.perfilId, perfilId));
  await db.delete(schema.perfis).where(eq(schema.perfis.id, perfilId));

  await auditar({
    usuarioId: user.id,
    modulo: "perfis",
    acao: "perfil_excluido",
    entidade: "perfil",
    entidadeId: perfilId,
    valoresAntes: { nome: perfil.nome, descricao: perfil.descricao },
  });
  return { ok: true };
}
