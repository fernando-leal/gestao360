import { ApiError, withApi } from "@/lib/auth";
import { criarUsuario } from "@/lib/services/usuarios";

export async function POST(req: Request) {
  return withApi(req, "usuarios.gerenciar", async (user) => {
    const body = await req.json().catch(() => null);
    if (!body) throw new ApiError(400, "Dados inválidos.");
    const resultado = await criarUsuario(user, body);
    return { ok: true, ...resultado };
  });
}
