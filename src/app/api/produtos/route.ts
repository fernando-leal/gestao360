import { getRequestIp, withApi } from "@/lib/auth";
import { criarProduto, normalizarProduto } from "@/lib/services/produtos";

export async function POST(req: Request) {
  return withApi(req, "produtos.criar", async (user) => {
    const body = await req.json().catch(() => null);
    const input = normalizarProduto(body);
    const produto = await criarProduto(user, input, getRequestIp(req));
    return { ok: true, produto };
  });
}
