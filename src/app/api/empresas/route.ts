import { getRequestIp, withApi } from "@/lib/auth";
import { criarEmpresa, normalizarEmpresa } from "@/lib/services/empresas";

export async function POST(req: Request) {
  return withApi(req, "empresas.criar", async (user) => {
    const body = await req.json().catch(() => null);
    const input = normalizarEmpresa(body);
    const empresa = await criarEmpresa(user, input, getRequestIp(req));
    return { ok: true, empresa };
  });
}
