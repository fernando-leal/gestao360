import { ApiError, withApi } from "@/lib/auth";
import { confirmarImportacao } from "@/lib/services/importacoes";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "importacoes.executar", async (user) => {
    const { id } = await params;
    const importacaoId = Number(id);
    if (!Number.isInteger(importacaoId) || importacaoId <= 0) throw new ApiError(404, "Importação não encontrada.");
    const resultado = await confirmarImportacao(user, importacaoId);
    return { ok: true, ...resultado };
  });
}
