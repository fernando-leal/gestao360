import { ApiError, withApi } from "@/lib/auth";
import { analisarImportacao, type ImportTipo } from "@/lib/services/importacoes";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return withApi(req, "importacoes.executar", async (user) => {
    const form = await req.formData().catch(() => null);
    if (!form) throw new ApiError(400, "Envio inválido. Use multipart/form-data.");
    const arquivo = form.get("arquivo");
    const tipo = String(form.get("tipo") ?? "");
    if (!(arquivo instanceof File)) throw new ApiError(400, "Selecione um arquivo para importar.");
    if (tipo !== "livro_caixa" && tipo !== "estoque") throw new ApiError(400, "Tipo de importação inválido.");
    const empresaRaw = String(form.get("empresaId") ?? "");
    const empresaId = empresaRaw ? Number(empresaRaw) : null;
    if (empresaId !== null && (!Number.isInteger(empresaId) || empresaId <= 0)) {
      throw new ApiError(400, "Empresa inválida.");
    }

    const resultado = await analisarImportacao(user, { arquivo, tipo: tipo as ImportTipo, empresaId });
    return { ok: true, ...resultado };
  });
}
