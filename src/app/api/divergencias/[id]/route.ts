import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { atualizarDivergencia, carregarDivergencia } from "@/lib/services/divergencias";

const schema = z.object({
  situacao: z.enum(["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada", "resolvida", "encerrada"]),
  justificativa: z.string().trim().max(2000).nullable().optional(),
  correcao: z.string().trim().max(2000).nullable().optional(),
  observacao: z.string().trim().max(2000).nullable().optional(),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "divergencias.ver", async (user) => {
    const { id } = await params;
    const divergenciaId = Number(id);
    if (!Number.isInteger(divergenciaId)) throw new ApiError(400, "Divergência inválida.");
    const divergencia = await carregarDivergencia(user, divergenciaId);
    return { ok: true, divergencia };
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "divergencias.ver", async (user) => {
    const { id } = await params;
    const divergenciaId = Number(id);
    if (!Number.isInteger(divergenciaId)) throw new ApiError(400, "Divergência inválida.");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const divergencia = await atualizarDivergencia(user, divergenciaId, parsed.data, getRequestIp(req));
    return { ok: true, divergencia };
  });
}
