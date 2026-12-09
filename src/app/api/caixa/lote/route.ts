import { ApiError, getRequestIp, hasAnyPermission, withApi } from "@/lib/auth";
import { normalizarEntrada, salvarCaixa } from "@/lib/services/caixa";
import { isDateISO } from "@/lib/dates";

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    if (!hasAnyPermission(user, ["caixa.lancar", "caixa.editar"])) throw new ApiError(403, "Sem permissão para salvar o livro caixa.");
    const body = await req.json().catch(() => null);
    const data = String(body?.data ?? "");
    if (!isDateISO(data)) throw new ApiError(400, "Data inválida.");
    const itens = Array.isArray(body?.itens) ? body.itens : [];
    if (itens.length === 0) throw new ApiError(400, "Nenhum lançamento para salvar.");
    if (itens.length > 100) throw new ApiError(400, "Envie no máximo 100 lançamentos por lote.");

    const ip = getRequestIp(req);
    const resultados: {
      empresaId: number;
      ok: boolean;
      erro?: string;
      detalhes?: unknown;
      registro?: unknown;
    }[] = [];
    let sucesso = 0;
    let falhas = 0;

    for (const item of itens) {
      try {
        const entrada = normalizarEntrada({ ...item, data });
        const res = await salvarCaixa(user, entrada, ip);
        resultados.push({ empresaId: entrada.empresaId, ok: true, registro: res.registro });
        sucesso++;
      } catch (error) {
        const err = error as ApiError;
        resultados.push({
          empresaId: Number(item?.empresaId),
          ok: false,
          erro: err instanceof ApiError ? err.message : "Falha ao salvar este lançamento.",
          detalhes: err instanceof ApiError ? err.details : undefined,
        });
        falhas++;
      }
    }
    return { ok: falhas === 0, sucesso, falhas, resultados };
  });
}
