import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { reabrirFechamento } from "@/lib/services/fechamentos";

const schema = z.object({ justificativa: z.string().trim().min(5, "Informe a justificativa da reabertura.") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "fechamentos.ver", async (user) => {
    const { id } = await params;
    const fechamentoId = Number(id);
    if (!Number.isInteger(fechamentoId)) throw new ApiError(400, "Fechamento inválido.");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const res = await reabrirFechamento(user, fechamentoId, parsed.data.justificativa, getRequestIp(req));
    return res;
  });
}
