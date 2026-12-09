import { hasPermission, requirePermission } from "@/lib/auth";
import { isDateISO, startOfMonthISO, todayISO } from "@/lib/dates";
import { carregarRelatorio } from "@/lib/reports";
import { ReportView } from "../_components/report-view";

export const metadata = { title: "Relatórios financeiros" };

export default async function RelatorioFinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string; empresa?: string }>;
}) {
  const user = await requirePermission("relatorios.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : startOfMonthISO(hoje);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const empresaId = Number(params.empresa) || null;
  const report = await carregarRelatorio("financeiro", user, { de, ate, empresaId });

  return (
    <ReportView
      report={report}
      de={de}
      ate={ate}
      empresa={params.empresa ?? null}
      empresas={user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia }))}
      action="/relatorios/financeiros"
      tipo="financeiro"
      podeExportar={hasPermission(user, "relatorios.exportar")}
    />
  );
}
