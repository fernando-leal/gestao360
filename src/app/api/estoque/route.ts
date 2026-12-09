import { getRequestIp, withApi } from "@/lib/auth";
import { normalizarEntradaEstoque, salvarEstoque } from "@/lib/services/estoque";

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    const entrada = normalizarEntradaEstoque(body ?? {});
    const res = await salvarEstoque(user, entrada, getRequestIp(req));
    return { ok: true, registro: res.registro, criado: res.criado, divergenciaCriada: res.divergenciaCriada };
  });
}
