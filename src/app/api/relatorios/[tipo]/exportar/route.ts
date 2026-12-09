import { ApiError, assertEmpresa, getRequestIp, hasPermission, withApi } from "@/lib/auth";
import { carregarRelatorio, type ReportTipo } from "@/lib/reports";
import { gerarArquivo, type FormatoExport } from "@/lib/export";
import { isDateISO, startOfMonthISO, todayISO } from "@/lib/dates";
import { auditar } from "@/lib/audit";

const TIPOS: ReportTipo[] = ["financeiro", "estoque", "consolidado", "empresas"];
const FORMATOS: FormatoExport[] = ["csv", "xlsx", "pdf"];

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  return withApi(req, "relatorios.exportar", async (user) => {
    if (!hasPermission(user, "relatorios.ver")) throw new ApiError(403, "Sem acesso aos relatórios.");
    const { tipo } = await params;
    if (!TIPOS.includes(tipo as ReportTipo)) throw new ApiError(404, "Relatório não encontrado.");
    const url = new URL(req.url);
    const formato = (url.searchParams.get("formato") ?? "xlsx") as FormatoExport;
    if (!FORMATOS.includes(formato)) throw new ApiError(400, "Formato inválido.");
    const hoje = todayISO();
    const de = isDateISO(url.searchParams.get("de")) ? url.searchParams.get("de")! : startOfMonthISO(hoje);
    const ate = isDateISO(url.searchParams.get("ate")) ? url.searchParams.get("ate")! : hoje;
    if (de > ate) throw new ApiError(400, "Período inválido.");
    const empresa = url.searchParams.get("empresa");
    const empresaId = empresa ? assertEmpresa(user, empresa) : null;

    const report = await carregarRelatorio(tipo as ReportTipo, user, { de, ate, empresaId });
    const arquivo = await gerarArquivo(report, formato);
    const nome = `${report.nomeArquivo}.${arquivo.extensao}`;

    await auditar({
      usuarioId: user.id,
      empresaId: empresaId ?? null,
      modulo: "relatórios",
      acao: "relatorio_exportado",
      entidade: "relatorio",
      entidadeId: tipo,
      valoresDepois: { tipo, formato, de, ate, empresaId },
      ip: getRequestIp(req),
    });

    return new Response(new Uint8Array(arquivo.buffer), {
      status: 200,
      headers: {
        "Content-Type": arquivo.contentType,
        "Content-Disposition": `attachment; filename="${nome.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(nome)}`,
        "Cache-Control": "no-store",
      },
    });
  });
}
