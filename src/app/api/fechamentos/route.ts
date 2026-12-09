import { getRequestIp, withApi } from "@/lib/auth";
import { criarFechamento, fechamentoSchema } from "@/lib/services/fechamentos";
import { ApiError } from "@/lib/auth";

export async function POST(req: Request) {
  return withApi(req, "fechamentos.ver", async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = fechamentoSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const resultado = await criarFechamento(user, parsed.data, getRequestIp(req));
    return { ok: true, ...resultado };
  });
}
