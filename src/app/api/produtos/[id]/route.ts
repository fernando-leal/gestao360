import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { alterarStatusProduto, atualizarProduto, normalizarProduto } from "@/lib/services/produtos";

const statusSchema = z.object({ ativo: z.boolean() });

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "produtos.editar", async (user) => {
    const { id } = await params;
    const produtoId = Number(id);
    if (!Number.isInteger(produtoId)) throw new ApiError(400, "Produto inválido.");
    const body = await req.json().catch(() => null);
    const input = normalizarProduto(body);
    const produto = await atualizarProduto(user, produtoId, input, getRequestIp(req));
    return { ok: true, produto };
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "produtos.inativar", async (user) => {
    const { id } = await params;
    const produtoId = Number(id);
    if (!Number.isInteger(produtoId)) throw new ApiError(400, "Produto inválido.");
    const body = await req.json().catch(() => null);
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Status inválido.");
    const produto = await alterarStatusProduto(user, produtoId, parsed.data.ativo, getRequestIp(req));
    return { ok: true, produto };
  });
}
