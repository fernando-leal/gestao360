import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, type AuthUser } from "@/lib/auth";
import { auditar } from "@/lib/audit";

export const empresaSchema = z.object({
  codigo: z.string().trim().min(1, "Informe o código da empresa.").max(20, "Código muito longo."),
  nomeFantasia: z.string().trim().min(2, "Informe o nome fantasia.").max(120),
  razaoSocial: z.string().trim().max(160).nullable().optional(),
  cnpj: z.string().trim().max(20).nullable().optional(),
  telefone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().max(160).nullable().optional(),
  endereco: z.string().trim().max(200).nullable().optional(),
  cidade: z.string().trim().max(80).nullable().optional(),
  estado: z.string().trim().max(2).nullable().optional(),
  responsavelNome: z.string().trim().max(120).nullable().optional(),
  responsavelContato: z.string().trim().max(60).nullable().optional(),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
  modulos: z.object({ caixa: z.boolean(), estoque: z.boolean() }),
  calendarioId: z.number().int().nullable().optional(),
  empresaPaiId: z.number().int().nullable().optional(),
});

export type EmpresaInput = z.infer<typeof empresaSchema>;

export function normalizarEmpresa(body: unknown): EmpresaInput {
  const parsed = empresaSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
  }
  const data = parsed.data;
  const limpar = (v: string | null | undefined) => (v && v.trim() !== "" ? v.trim() : null);
  return {
    ...data,
    razaoSocial: limpar(data.razaoSocial),
    cnpj: limpar(data.cnpj),
    telefone: limpar(data.telefone),
    email: limpar(data.email),
    endereco: limpar(data.endereco),
    cidade: limpar(data.cidade),
    estado: limpar(data.estado)?.toUpperCase() ?? null,
    responsavelNome: limpar(data.responsavelNome),
    responsavelContato: limpar(data.responsavelContato),
    dataInicio: data.dataInicio ?? null,
    observacoes: limpar(data.observacoes),
    calendarioId: data.calendarioId ?? null,
    empresaPaiId: data.empresaPaiId ?? null,
  };
}

function valores(input: EmpresaInput) {
  return {
    codigo: input.codigo,
    nomeFantasia: input.nomeFantasia,
    razaoSocial: input.razaoSocial,
    cnpj: input.cnpj,
    telefone: input.telefone,
    email: input.email,
    endereco: input.endereco,
    cidade: input.cidade,
    estado: input.estado,
    responsavelNome: input.responsavelNome,
    responsavelContato: input.responsavelContato,
    dataInicio: input.dataInicio,
    observacoes: input.observacoes,
    modulos: input.modulos,
    calendarioId: input.calendarioId,
    empresaPaiId: input.empresaPaiId,
    atualizadoEm: new Date(),
  };
}

export async function criarEmpresa(user: AuthUser, input: EmpresaInput, ip?: string | null) {
  const { db } = await getDb();
  if (input.empresaPaiId) {
    const pai = await db
      .select({ id: schema.empresas.id, empresaPaiId: schema.empresas.empresaPaiId })
      .from(schema.empresas)
      .where(eq(schema.empresas.id, input.empresaPaiId))
      .limit(1);
    if (!pai[0]) throw new ApiError(400, "Empresa matriz não encontrada.");
    if (pai[0].empresaPaiId) throw new ApiError(400, "Não é permitido vincular uma loja a outra loja. Selecione uma matriz.");
  }
  const existente = await db
    .select({ id: schema.empresas.id })
    .from(schema.empresas)
    .where(eq(schema.empresas.codigo, input.codigo))
    .limit(1);
  if (existente[0]) throw new ApiError(409, "Já existe uma empresa com este código.");

  const [criada] = await db
    .insert(schema.empresas)
    .values({ ...valores(input), ativo: true })
    .returning();

  await auditar({
    usuarioId: user.id,
    empresaId: criada.id,
    modulo: "empresas",
    acao: "empresa_criada",
    entidade: "empresa",
    entidadeId: criada.id,
    valoresDepois: criada as unknown as Record<string, unknown>,
    ip,
  });
  return criada;
}

export async function atualizarEmpresa(user: AuthUser, id: number, input: EmpresaInput, ip?: string | null) {
  const { db } = await getDb();
  const atuais = await db.select().from(schema.empresas).where(eq(schema.empresas.id, id)).limit(1);
  const antes = atuais[0];
  if (!antes) throw new ApiError(404, "Empresa não encontrada.");
  if (input.empresaPaiId === id) throw new ApiError(400, "Uma empresa não pode ser matriz de si mesma.");
  if (input.empresaPaiId) {
    const pai = await db
      .select({ id: schema.empresas.id, empresaPaiId: schema.empresas.empresaPaiId })
      .from(schema.empresas)
      .where(eq(schema.empresas.id, input.empresaPaiId))
      .limit(1);
    if (!pai[0]) throw new ApiError(400, "Empresa matriz não encontrada.");
    if (pai[0].empresaPaiId) throw new ApiError(400, "Não é permitido vincular uma loja a outra loja. Selecione uma matriz.");
  }
  if (input.codigo !== antes.codigo) {
    const existente = await db
      .select({ id: schema.empresas.id })
      .from(schema.empresas)
      .where(eq(schema.empresas.codigo, input.codigo))
      .limit(1);
    if (existente[0]) throw new ApiError(409, "Já existe uma empresa com este código.");
  }

  const [atualizada] = await db
    .update(schema.empresas)
    .set(valores(input))
    .where(eq(schema.empresas.id, id))
    .returning();

  await auditar({
    usuarioId: user.id,
    empresaId: id,
    modulo: "empresas",
    acao: "empresa_alterada",
    entidade: "empresa",
    entidadeId: id,
    valoresAntes: antes as unknown as Record<string, unknown>,
    valoresDepois: atualizada as unknown as Record<string, unknown>,
    ip,
  });
  return atualizada;
}

export async function alterarStatusEmpresa(
  user: AuthUser,
  id: number,
  ativo: boolean,
  justificativa: string | null,
  ip?: string | null,
) {
  const { db } = await getDb();
  const atuais = await db.select().from(schema.empresas).where(eq(schema.empresas.id, id)).limit(1);
  const antes = atuais[0];
  if (!antes) throw new ApiError(404, "Empresa não encontrada.");
  if (antes.ativo === ativo) return antes;
  const [atualizada] = await db
    .update(schema.empresas)
    .set({ ativo, atualizadoEm: new Date() })
    .where(eq(schema.empresas.id, id))
    .returning();
  await auditar({
    usuarioId: user.id,
    empresaId: id,
    modulo: "empresas",
    acao: ativo ? "empresa_ativada" : "empresa_inativada",
    entidade: "empresa",
    entidadeId: id,
    valoresAntes: { ativo: antes.ativo },
    valoresDepois: { ativo },
    justificativa,
    ip,
  });
  return atualizada;
}
