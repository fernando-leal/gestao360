import { z } from "zod";
import { ApiError, getRequestIp, hasAnyPermission, withApi } from "@/lib/auth";
import { isDateISO } from "@/lib/dates";
import { normalizarEntradaEstoque, salvarLoteEstoque } from "@/lib/services/estoque";

const schema = z.object({
  empresaId: z.number().int(),
  data: z.string(),
  itens: z.array(z.record(z.string(), z.unknown())).min(1, "Nenhum item para salvar.").max(1000),
});

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    if (!hasAnyPermission(user, ["estoque.lancar", "estoque.editar"])) throw new ApiError(403, "Sem permissão para gravar estoque.");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.");
    if (!isDateISO(parsed.data.data)) throw new ApiError(400, "Data inválida.");
    const itens = parsed.data.itens.map((item) =>
      normalizarEntradaEstoque({ ...item, empresaId: parsed.data.empresaId, data: parsed.data.data }),
    );
    const res = await salvarLoteEstoque(user, parsed.data.empresaId, parsed.data.data, itens, getRequestIp(req));
    return { ok: true, ...res };
  });
}
