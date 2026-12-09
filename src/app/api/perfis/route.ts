import { ApiError, withApi } from "@/lib/auth";
import { criarPerfil } from "@/lib/services/perfis";

export async function POST(req: Request) {
  return withApi(req, "perfis.gerenciar", async (user) => {
    const body = await req.json().catch(() => null);
    if (!body) throw new ApiError(400, "Dados inválidos.");
    const resultado = await criarPerfil(user, body);
    return { ok: true, ...resultado };
  });
}
