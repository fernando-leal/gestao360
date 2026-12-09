import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, type AuthUser } from "@/lib/auth";
import { auditar } from "@/lib/audit";

export const produtoSchema = z.object({
  codigoInterno: z.string().trim().min(1, "Informe o código interno.").max(40),
  codigoExterno: z.string().trim().max(60).nullable().optional(),
  nome: z.string().trim().min(1, "Informe o nome do produto.").max(160),
  descricao: z.string().trim().max(500).nullable().optional(),
  categoria: z.string().trim().max(80).nullable().optional(),
  unidade: z.string().trim().min(1).max(8),
  casasDecimais: z.number().int().min(0).max(4),
  observacoes: z.string().trim().max(1000).nullable().optional(),
});

export type ProdutoInput = z.infer<typeof produtoSchema>;

export function normalizarProduto(body: unknown): ProdutoInput {
  const parsed = produtoSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  const limpar = (v: string | null | undefined) => (v && v.trim() !== "" ? v.trim() : null);
  return {
    ...parsed.data,
    unidade: parsed.data.unidade.toUpperCase(),
    codigoExterno: limpar(parsed.data.codigoExterno),
    descricao: limpar(parsed.data.descricao),
    categoria: limpar(parsed.data.categoria),
    observacoes: limpar(parsed.data.observacoes),
  };
}

function valores(input: ProdutoInput) {
  return {
    codigoInterno: input.codigoInterno,
    codigoExterno: input.codigoExterno,
    nome: input.nome,
    descricao: input.descricao,
    categoria: input.categoria,
    unidade: input.unidade,
    casasDecimais: input.casasDecimais,
    observacoes: input.observacoes,
    atualizadoEm: new Date(),
  };
}

export async function criarProduto(user: AuthUser, input: ProdutoInput, ip?: string | null) {
  const { db } = await getDb();
  const existente = await db
    .select({ id: schema.produtos.id })
    .from(schema.produtos)
    .where(eq(schema.produtos.codigoInterno, input.codigoInterno))
    .limit(1);
  if (existente[0]) throw new ApiError(409, "Já existe um produto com este código interno.");
  const [criado] = await db
    .insert(schema.produtos)
    .values({ ...valores(input), ativo: true })
    .returning();
  await auditar({
    usuarioId: user.id,
    modulo: "produtos",
    acao: "produto_criado",
    entidade: "produto",
    entidadeId: criado.id,
    valoresDepois: criado as unknown as Record<string, unknown>,
    ip,
  });
  return criado;
}

export async function atualizarProduto(user: AuthUser, id: number, input: ProdutoInput, ip?: string | null) {
  const { db } = await getDb();
  const rows = await db.select().from(schema.produtos).where(eq(schema.produtos.id, id)).limit(1);
  const antes = rows[0];
  if (!antes) throw new ApiError(404, "Produto não encontrado.");
  if (input.codigoInterno !== antes.codigoInterno) {
    const existente = await db
      .select({ id: schema.produtos.id })
      .from(schema.produtos)
      .where(eq(schema.produtos.codigoInterno, input.codigoInterno))
      .limit(1);
    if (existente[0]) throw new ApiError(409, "Já existe um produto com este código interno.");
  }
  const [atualizado] = await db
    .update(schema.produtos)
    .set(valores(input))
    .where(eq(schema.produtos.id, id))
    .returning();
  await auditar({
    usuarioId: user.id,
    modulo: "produtos",
    acao: "produto_alterado",
    entidade: "produto",
    entidadeId: id,
    valoresAntes: antes as unknown as Record<string, unknown>,
    valoresDepois: atualizado as unknown as Record<string, unknown>,
    ip,
  });
  return atualizado;
}

export async function alterarStatusProduto(user: AuthUser, id: number, ativo: boolean, ip?: string | null) {
  const { db } = await getDb();
  const rows = await db.select().from(schema.produtos).where(eq(schema.produtos.id, id)).limit(1);
  const antes = rows[0];
  if (!antes) throw new ApiError(404, "Produto não encontrado.");
  const [atualizado] = await db
    .update(schema.produtos)
    .set({ ativo, atualizadoEm: new Date() })
    .where(eq(schema.produtos.id, id))
    .returning();
  await auditar({
    usuarioId: user.id,
    modulo: "produtos",
    acao: ativo ? "produto_ativado" : "produto_inativado",
    entidade: "produto",
    entidadeId: id,
    valoresAntes: { ativo: antes.ativo },
    valoresDepois: { ativo },
    ip,
  });
  return atualizado;
}

export async function vincularProdutoEmpresas(
  user: AuthUser,
  produtoId: number,
  empresaIds: number[],
  ip?: string | null,
) {
  const { db } = await getDb();
  const rows = await db.select({ id: schema.produtos.id }).from(schema.produtos).where(eq(schema.produtos.id, produtoId)).limit(1);
  if (!rows[0]) throw new ApiError(404, "Produto não encontrado.");
  const permitidas = empresaIds.filter((id) => user.empresas.some((e) => e.id === id));
  if (permitidas.length !== empresaIds.length) throw new ApiError(403, "Uma ou mais empresas não são autorizadas.");

  if (permitidas.length === 0) {
    await db.delete(schema.empresaProdutos).where(eq(schema.empresaProdutos.produtoId, produtoId));
  } else {
    await db
      .update(schema.empresaProdutos)
      .set({ ativo: false })
      .where(eq(schema.empresaProdutos.produtoId, produtoId));
    await db
      .insert(schema.empresaProdutos)
      .values(permitidas.map((empresaId) => ({ empresaId, produtoId, ativo: true })))
      .onConflictDoUpdate({
        target: [schema.empresaProdutos.empresaId, schema.empresaProdutos.produtoId],
        set: { ativo: true },
      });
  }

  await auditar({
    usuarioId: user.id,
    modulo: "produtos",
    acao: "produto_vinculado_empresas",
    entidade: "produto",
    entidadeId: produtoId,
    valoresDepois: { empresas: permitidas },
    ip,
  });
  return { ok: true, empresas: permitidas.length };
}
