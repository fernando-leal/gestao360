import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { vincularProdutoEmpresas } from "@/lib/services/produtos";

const schema = z.object({ empresaIds: z.array(z.number().int()) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "produtos.editar", async (user) => {
    const { id } = await params;
    const produtoId = Number(id);
    if (!Number.isInteger(produtoId)) throw new ApiError(400, "Produto inválido.");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.");
    const res = await vincularProdutoEmpresas(user, produtoId, parsed.data.empresaIds, getRequestIp(req));
    return res;
  });
}
