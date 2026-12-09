import { ApiError, withApi } from "@/lib/auth";
import { atualizarPerfil, excluirPerfil } from "@/lib/services/perfis";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "perfis.gerenciar", async (user) => {
    const { id } = await params;
    const perfilId = Number(id);
    if (!Number.isInteger(perfilId) || perfilId <= 0) throw new ApiError(404, "Perfil não encontrado.");
    const body = await req.json().catch(() => null);
    if (!body) throw new ApiError(400, "Dados inválidos.");
    const resultado = await atualizarPerfil(user, perfilId, body);
    return resultado;
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "perfis.gerenciar", async (user) => {
    const { id } = await params;
    const perfilId = Number(id);
    if (!Number.isInteger(perfilId) || perfilId <= 0) throw new ApiError(404, "Perfil não encontrado.");
    return excluirPerfil(user, perfilId);
  });
}
