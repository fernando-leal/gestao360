import { getDb, schema, type Database } from "@/db";

export type AuditInput = {
  usuarioId?: number | null;
  empresaId?: number | null;
  modulo: string;
  acao: string;
  entidade?: string | null;
  entidadeId?: string | number | null;
  valoresAntes?: Record<string, unknown> | null;
  valoresDepois?: Record<string, unknown> | null;
  justificativa?: string | null;
  ip?: string | null;
};

const CAMPOS_SENSIVEIS = new Set([
  "senha",
  "senhaHash",
  "senha_hash",
  "token",
  "tokenHash",
  "token_hash",
  "conviteTokenHash",
  "resetTokenHash",
  "password",
]);

function limpar(valores: Record<string, unknown> | null | undefined) {
  if (!valores) return null;
  const copia: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(valores)) {
    if (CAMPOS_SENSIVEIS.has(chave)) continue;
    copia[chave] = valor;
  }
  return copia;
}

export async function auditar(input: AuditInput, executor?: Pick<Database, "insert">) {
  const db = executor ?? (await getDb()).db;
  await db.insert(schema.logsAuditoria).values({
    usuarioId: input.usuarioId ?? null,
    empresaId: input.empresaId ?? null,
    modulo: input.modulo,
    acao: input.acao,
    entidade: input.entidade ?? null,
    entidadeId: input.entidadeId != null ? String(input.entidadeId) : null,
    valoresAntes: limpar(input.valoresAntes),
    valoresDepois: limpar(input.valoresDepois),
    justificativa: input.justificativa ?? null,
    ip: input.ip ?? null,
  });
}
