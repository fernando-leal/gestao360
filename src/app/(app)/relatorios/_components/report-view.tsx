import Link from "next/link";
import { Download, FileSpreadsheet, FileText, Table2 } from "lucide-react";
import type { ReportData, ReportTipo } from "@/lib/reports";
import { formatDateBR } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ReportView({
  report,
  de,
  ate,
  empresa,
  empresas,
  action,
  tipo,
  podeExportar,
}: {
  report: ReportData;
  de: string;
  ate: string;
  empresa: string | null;
  empresas: { id: number; codigo: string; nomeFantasia: string }[];
  action: string;
  tipo: ReportTipo;
  podeExportar: boolean;
}) {
  const qs = new URLSearchParams({ de, ate, ...(empresa ? { empresa } : {}) });

  return (
    <div className="space-y-4">
      <PageHeader
        title={report.titulo}
        description={`${report.sistema} · Gerado em ${report.geradoEm} por ${report.usuario}.`}
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{report.periodo}</Badge>
            <Badge variant="secondary">{report.empresas}</Badge>
          </div>
        }
        actions={
          podeExportar ? (
            <>
              <Button asChild variant="outline" size="sm">
                <a href={`/api/relatorios/${tipo}/exportar?${qs.toString()}&formato=xlsx`} download>
                  <FileSpreadsheet /> Excel
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`/api/relatorios/${tipo}/exportar?${qs.toString()}&formato=pdf`} download>
                  <FileText /> PDF
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`/api/relatorios/${tipo}/exportar?${qs.toString()}&formato=csv`} download>
                  <Table2 /> CSV
                </a>
              </Button>
            </>
          ) : (
            <Badge variant="secondary" className="gap-1"><Download className="size-3" /> Exportação não autorizada</Badge>
          )
        }
      />

      {tipo !== "empresas" ? (
        <Card className="p-3">
          <form method="get" action={action} className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Empresa</label>
              <select name="empresa" defaultValue={empresa ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
                <option value="">Todas as autorizadas</option>
                {empresas.map((e) => <option key={e.id} value={String(e.id)}>{e.codigo} · {e.nomeFantasia}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">De</label>
              <input type="date" name="de" defaultValue={de} className="h-8 rounded-lg border border-border bg-input px-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Até</label>
              <input type="date" name="ate" defaultValue={ate} className="h-8 rounded-lg border border-border bg-input px-2 text-xs" />
            </div>
            <Button type="submit" size="sm" variant="outline">Aplicar filtros</Button>
            <span className="text-[10px] text-muted-foreground">Período atual: {formatDateBR(de)} a {formatDateBR(ate)}</span>
          </form>
        </Card>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {report.resumo.map((item) => (
          <Card key={item.label} className="p-2.5">
            <p className="text-[10px] font-medium text-muted-foreground">{item.label}</p>
            <p className="mt-0.5 text-sm font-semibold tabular">{item.valor}</p>
          </Card>
        ))}
      </div>

      {report.tabelas.map((tabela) => (
        <Card key={tabela.titulo} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-xs font-semibold">{tabela.titulo}</p>
            <span className="text-[10px] text-muted-foreground">{tabela.rows.length} linha(s)</span>
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[800px] text-xs">
              <thead className="sticky top-0 bg-muted/80 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                <tr>
                  {tabela.headers.map((h, i) => (
                    <th key={h} className={`whitespace-nowrap px-3 py-2 font-semibold ${tabela.align?.[i] === "right" ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabela.rows.length === 0 ? (
                  <tr><td colSpan={tabela.headers.length} className="px-3 py-8 text-center text-muted-foreground">Nenhum dado no período selecionado.</td></tr>
                ) : (
                  tabela.rows.map((row, ri) => (
                    <tr key={ri} className="border-t border-border/60 hover:bg-muted/30">
                      {row.map((celula, ci) => (
                        <td
                          key={ci}
                          className={`whitespace-nowrap px-3 py-1.5 ${tabela.align?.[ci] === "right" ? "text-right tabular" : "text-left"}`}
                        >
                          {celula}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      <p className="text-[10px] text-muted-foreground">
        Relatório gerado a partir dos dados do sistema. Totais de valores monetários e quantidades não são somados entre si.
      </p>
    </div>
  );
}
