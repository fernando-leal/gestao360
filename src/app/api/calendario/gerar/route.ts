import { z } from "zod";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { diffDaysISO, isDateISO } from "@/lib/dates";
import { gerarConferencias } from "@/lib/calendar";
import { auditar } from "@/lib/audit";

const schema = z.object({
  de: z.string(),
  ate: z.string(),
  empresaIds: z.array(z.number().int()).optional(),
});

export async function POST(req: Request) {
  return withApi(req, "calendario.gerenciar", async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.");
    if (!isDateISO(parsed.data.de) || !isDateISO(parsed.data.ate)) throw new ApiError(400, "Período inválido.");
    if (parsed.data.de > parsed.data.ate) throw new ApiError(400, "A data inicial é posterior à final.");
    if (diffDaysISO(parsed.data.de, parsed.data.ate) > 366) throw new ApiError(400, "Selecione um período de até um ano.");
    const ids = parsed.data.empresaIds?.length
      ? parsed.data.empresaIds.filter((id) => user.empresas.some((e) => e.id === id))
      : user.empresas.map((e) => e.id);
    if (ids.length === 0) throw new ApiError(400, "Selecione ao menos uma empresa autorizada.");
    const res = await gerarConferencias({ de: parsed.data.de, ate: parsed.data.ate, empresaIds: ids, criadoPor: user.id });
    await auditar({
      usuarioId: user.id,
      modulo: "calendário",
      acao: "conferencias_geradas",
      entidade: "conferencias_previstas",
      entidadeId: null,
      valoresDepois: { ...res, de: parsed.data.de, ate: parsed.data.ate, empresas: ids.length },
      ip: getRequestIp(req),
    });
    return { ok: true, ...res };
  });
}
