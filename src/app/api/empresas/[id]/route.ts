import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { alterarStatusEmpresa, atualizarEmpresa, normalizarEmpresa } from "@/lib/services/empresas";

const statusSchema = z.object({ ativo: z.boolean(), justificativa: z.string().trim().max(1000).nullable().optional() });

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "empresas.editar", async (user) => {
    const { id } = await params;
    const empresaId = Number(id);
    if (!Number.isInteger(empresaId)) throw new ApiError(400, "Empresa inválida.");
    const body = await req.json().catch(() => null);
    const input = normalizarEmpresa(body);
    const empresa = await atualizarEmpresa(user, empresaId, input, getRequestIp(req));
    return { ok: true, empresa };
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "empresas.inativar", async (user) => {
    const { id } = await params;
    const empresaId = Number(id);
    if (!Number.isInteger(empresaId)) throw new ApiError(400, "Empresa inválida.");
    const body = await req.json().catch(() => null);
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Status inválido.");
    const empresa = await alterarStatusEmpresa(user, empresaId, parsed.data.ativo, parsed.data.justificativa ?? null, getRequestIp(req));
    return { ok: true, empresa };
  });
}
