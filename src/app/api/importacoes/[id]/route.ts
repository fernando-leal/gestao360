import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, withApi } from "@/lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "importacoes.ver", async (user) => {
    const { id } = await params;
    const importacaoId = Number(id);
    if (!Number.isInteger(importacaoId) || importacaoId <= 0) throw new ApiError(404, "Importação não encontrada.");
    const { db } = await getDb();
    const rows = await db.select().from(schema.importacoes).where(eq(schema.importacoes.id, importacaoId)).limit(1);
    const importacao = rows[0];
    if (!importacao) throw new ApiError(404, "Importação não encontrada.");
    if (!user.isAdmin && importacao.usuarioId !== user.id) throw new ApiError(404, "Importação não encontrada.");
    const registros = await db
      .select()
      .from(schema.importacaoRegistros)
      .where(eq(schema.importacaoRegistros.importacaoId, importacaoId))
      .orderBy(desc(schema.importacaoRegistros.id))
      .limit(500);
    const { arquivoCaminho: _arquivoPrivado, ...dados } = importacao;
    return { ok: true, importacao: dados, registros };
  });
}
