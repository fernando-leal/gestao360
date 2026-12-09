import { ApiError, withApi } from "@/lib/auth";
import { atualizarUsuario } from "@/lib/services/usuarios";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "usuarios.gerenciar", async (user) => {
    const { id } = await params;
    const usuarioId = Number(id);
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) throw new ApiError(404, "Usuário não encontrado.");
    const body = await req.json().catch(() => null);
    if (!body) throw new ApiError(400, "Dados inválidos.");
    const resultado = await atualizarUsuario(user, usuarioId, body);
    return resultado;
  });
}
