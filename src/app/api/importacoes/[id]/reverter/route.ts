import { z } from "zod";
import { ApiError, withApi } from "@/lib/auth";
import { reverterImportacao } from "@/lib/services/importacoes";

const bodySchema = z.object({
  justificativa: z.string().trim().min(5, "Informe a justificativa da reversão (mínimo 5 caracteres).").max(2000),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "importacoes.reverter", async (user) => {
    const { id } = await params;
    const importacaoId = Number(id);
    if (!Number.isInteger(importacaoId) || importacaoId <= 0) throw new ApiError(404, "Importação não encontrada.");
    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const resultado = await reverterImportacao(user, importacaoId, parsed.data.justificativa);
    return { ok: true, ...resultado };
  });
}
