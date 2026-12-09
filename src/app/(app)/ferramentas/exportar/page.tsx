import Link from "next/link";
import { FileSpreadsheet, FileText, Table2, Download, Upload, History } from "lucide-react";
import { hasPermission, requirePermission } from "@/lib/auth";
import { isDateISO, startOfMonthISO, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Exportar informações" };

const RELATORIOS = [
  { tipo: "financeiro", titulo: "Relatório financeiro", descricao: "Livro caixa detalhado e resumo por empresa.", href: "/relatorios/financeiros" },
  { tipo: "estoque", titulo: "Relatório de estoque", descricao: "Conferências com físico, sistema e diferenças.", href: "/relatorios/estoque" },
  { tipo: "consolidado", titulo: "Relatório consolidado", descricao: "Indicadores por empresa e divergências abertas.", href: "/relatorios/consolidados" },
  { tipo: "empresas", titulo: "Relatório de empresas", descricao: "Cadastro, módulos habilitados e volume de registros.", href: "/relatorios/empresas" },
];

export default async function ExportarPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string; empresa?: string }>;
}) {
  const user = await requirePermission("relatorios.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const de = isDateISO(params.de) ? params.de : startOfMonthISO(hoje);
  const ate = isDateISO(params.ate) ? params.ate : hoje;
  const podeExportar = hasPermission(user, "relatorios.exportar");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Exportar informações"
        description="Gere arquivos Excel, PDF e CSV com identificação do sistema, período, empresas, usuário e data/hora. O acesso respeita suas permissões e o escopo de empresas."
        badge={<Badge variant="outline">{de} a {ate}</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/ferramentas/importar"><Upload /> Importar planilhas</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/ferramentas/importacoes"><History /> Histórico de importações</Link>
            </Button>
          </>
        }
      />

      <Card className="p-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Empresa</label>
            <select name="empresa" defaultValue={params.empresa ?? ""} className="h-8 rounded-lg border border-border bg-input px-2 text-xs">
              <option value="">Todas as autorizadas</option>
              {user.empresas.map((e) => <option key={e.id} value={String(e.id)}>{e.codigo} · {e.nomeFantasia}</option>)}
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
          <Button type="submit" size="sm" variant="outline">Aplicar</Button>
          {!podeExportar ? <Badge variant="secondary">Seu perfil não permite exportar</Badge> : null}
        </form>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {RELATORIOS.map((r) => {
          const qs = new URLSearchParams({ de, ate, ...(params.empresa ? { empresa: params.empresa } : {}) });
          return (
            <Card key={r.tipo} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{r.titulo}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{r.descricao}</p>
                </div>
                <Download className="size-4 text-muted-foreground" />
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`${r.href}?${qs.toString()}`}>Visualizar</Link>
                </Button>
                {podeExportar ? (
                  <>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/relatorios/${r.tipo}/exportar?${qs.toString()}&formato=xlsx`} download><FileSpreadsheet /> Excel</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/relatorios/${r.tipo}/exportar?${qs.toString()}&formato=pdf`} download><FileText /> PDF</a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/relatorios/${r.tipo}/exportar?${qs.toString()}&formato=csv`} download><Table2 /> CSV</a>
                    </Button>
                  </>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      <p className="text-[10px] text-muted-foreground">
        Os arquivos incluem nome do sistema, título, período, empresas, data/hora de geração e usuário responsável. Exportações são registradas em auditoria.
      </p>
    </div>
  );
}
