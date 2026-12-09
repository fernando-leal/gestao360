import { assertEmpresa, getRequestIp, hasAnyPermission, withApi, ApiError } from "@/lib/auth";
import { carregarGridCaixa, normalizarEntrada, salvarCaixa } from "@/lib/services/caixa";
import { isDateISO } from "@/lib/dates";

export async function GET(req: Request) {
  return withApi(req, null, async (user) => {
    if (!hasAnyPermission(user, ["caixa.ver", "caixa.lancar"])) throw new ApiError(403, "Sem permissão para consultar o livro caixa.");
    const url = new URL(req.url);
    const data = url.searchParams.get("data") ?? "";
    if (!isDateISO(data)) throw new ApiError(400, "Data inválida.");
    const filtro = url.searchParams.get("empresa");
    const empresa = filtro ? assertEmpresa(user, filtro) : null;
    const rows = await carregarGridCaixa(user, data, empresa);
    return { data, rows };
  });
}

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new ApiError(400, "Dados inválidos.");
    const entrada = normalizarEntrada(body as Record<string, unknown>);
    if (!hasAnyPermission(user, ["caixa.lancar", "caixa.editar"])) throw new ApiError(403, "Sem permissão para salvar o livro caixa.");

    const res = await salvarCaixa(user, entrada, getRequestIp(req));
    return { ok: true, ...res };
  });
}

export async function DELETE(req: Request) {
  return withApi(req, null, async () => {
    throw new ApiError(405, "Exclusão de lançamentos não é permitida. Utilize o fluxo de correção e auditoria.");
  });
}
