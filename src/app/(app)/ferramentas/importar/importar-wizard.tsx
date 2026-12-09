"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";

type Etapa = "selecao" | "preview" | "concluido";

type Linha = {
  linha: number;
  aba: string;
  data: string | null;
  empresaTexto?: string | null;
  produtoTexto?: string | null;
  status: "novo" | "existente" | "erro" | "ignorado";
  erros: string[];
  avisos: string[];
};

type Analise = {
  importacaoId: number;
  layout: string;
  abas: string[];
  total: number;
  novos: number;
  existentes: number;
  erros: number;
  ignorados: number;
  avisosGlobais: string[];
  linhas: Linha[];
  truncado: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  novo: "Novo",
  existente: "Já existe",
  erro: "Erro",
  ignorado: "Ignorado",
};

export function ImportarWizard({
  empresas,
  modulos,
}: {
  empresas: { id: number; codigo: string; nomeFantasia: string }[];
  modulos: { caixa: boolean; estoque: boolean };
}) {
  const router = useRouter();
  const [etapa, setEtapa] = React.useState<Etapa>("selecao");
  const [tipo, setTipo] = React.useState<"livro_caixa" | "estoque">(modulos.caixa ? "livro_caixa" : "estoque");
  const [empresaId, setEmpresaId] = React.useState("");
  const [arquivo, setArquivo] = React.useState<File | null>(null);
  const [analisando, setAnalisando] = React.useState(false);
  const [confirmando, setConfirmando] = React.useState(false);
  const [analise, setAnalise] = React.useState<Analise | null>(null);
  const [resultado, setResultado] = React.useState<{ importados: number; ignorados: number; erros: number; mensagens: string[] } | null>(null);
  const [filtroStatus, setFiltroStatus] = React.useState<string>("todos");

  async function analisar(event: React.FormEvent) {
    event.preventDefault();
    if (!arquivo) {
      toast.error("Selecione o arquivo da planilha.");
      return;
    }
    setAnalisando(true);
    try {
      const form = new FormData();
      form.set("arquivo", arquivo);
      form.set("tipo", tipo);
      if (empresaId) form.set("empresaId", empresaId);
      const res = await fetch("/api/importacoes", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível analisar a planilha.");
        return;
      }
      setAnalise(json as Analise);
      setFiltroStatus("todos");
      setEtapa("preview");
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setAnalisando(false);
    }
  }

  async function confirmar() {
    if (!analise) return;
    setConfirmando(true);
    try {
      const res = await fetch(`/api/importacoes/${analise.importacaoId}/confirmar`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível concluir a importação.");
        return;
      }
      setResultado(json as typeof resultado);
      setEtapa("concluido");
      toast.success("Importação processada.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setConfirmando(false);
    }
  }

  function reiniciar() {
    setEtapa("selecao");
    setAnalise(null);
    setResultado(null);
    setArquivo(null);
  }

  const linhasFiltradas = React.useMemo(() => {
    if (!analise) return [];
    if (filtroStatus === "todos") return analise.linhas;
    return analise.linhas.filter((l) => l.status === filtroStatus);
  }, [analise, filtroStatus]);

  if (etapa === "selecao") {
    return (
      <Card className="p-4">
        <form onSubmit={analisar} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo de importação" required>
              <Select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
                <option value="livro_caixa" disabled={!modulos.caixa}>Livro caixa (planilha por blocos de data)</option>
                <option value="estoque" disabled={!modulos.estoque}>Estoque (planilha tabular por loja e produto)</option>
              </Select>
            </Field>
            <Field label="Filtrar por empresa (opcional)">
              <Select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)}>
                <option value="">Identificar empresas na planilha</option>
                {empresas.map((e) => (
                  <option key={e.id} value={String(e.id)}>{e.codigo} · {e.nomeFantasia}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Arquivo" required hint="Formatos aceitos: .xlsx, .xls ou .csv (máximo 15 MB).">
            <Input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-2.5 file:py-1 file:text-[11px] file:font-medium file:text-primary-foreground"
            />
          </Field>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <p className="mb-1 font-semibold text-foreground">Como funciona</p>
            <ul className="list-disc space-y-0.5 pl-4">
              <li>A planilha é analisada, o layout e os cabeçalhos são detectados automaticamente.</li>
              <li>Os cálculos oficiais (saldo final, diferença, situação) são recalculados e as divergências da planilha são sinalizadas.</li>
              <li>Registros já existentes são preservados.</li>
              <li>Nenhuma linha é gravada antes da sua confirmação. O arquivo fica armazenado de forma privada para rastreabilidade.</li>
            </ul>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={analisando}>
              {analisando ? <Loader2 className="animate-spin" /> : <Upload />} Analisar planilha
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  if (etapa === "preview" && analise) {
    return (
      <div className="space-y-3">
        <Card className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Prévia da importação</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{analise.layout}</p>
              <p className="text-[10px] text-muted-foreground">Abas: {analise.abas.join(", ")}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline">{analise.total} linha(s)</Badge>
              <Badge variant="success">{analise.novos} nova(s)</Badge>
              <Badge variant="warning">{analise.existentes} já existente(s)</Badge>
              {analise.erros > 0 ? <Badge variant="danger">{analise.erros} com erro</Badge> : null}
              {analise.ignorados > 0 ? <Badge variant="secondary">{analise.ignorados} ignorada(s)</Badge> : null}
            </div>
          </div>

          {analise.avisosGlobais.length > 0 ? (
            <div className="mt-3 space-y-1 rounded-lg border border-warning/40 bg-warning-soft/40 p-3 text-[11px]">
              {analise.avisosGlobais.map((a, i) => (
                <p key={i} className="flex items-start gap-1.5"><AlertTriangle className="mt-0.5 size-3 shrink-0 text-warning" /> {a}</p>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={reiniciar} disabled={confirmando}>
              <RotateCcw /> Trocar arquivo
            </Button>
            <Button onClick={confirmar} disabled={confirmando || analise.novos === 0}>
              {confirmando ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Confirmar importação
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <p className="text-xs font-semibold">Linhas analisadas</p>
            <div className="flex flex-wrap gap-1">
              {["todos", "novo", "existente", "erro", "ignorado"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFiltroStatus(s)}
                  className={cn(
                    "rounded px-2 py-1 text-[10px] font-medium transition-colors",
                    filtroStatus === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {s === "todos" ? "Todas" : STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="sticky top-0 bg-muted/80 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Linha</th>
                  <th className="px-3 py-2 text-left font-semibold">Aba</th>
                  <th className="px-3 py-2 text-left font-semibold">Data</th>
                  <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                  <th className="px-3 py-2 text-left font-semibold">Produto</th>
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="px-3 py-2 text-left font-semibold">Observações</th>
                </tr>
              </thead>
              <tbody>
                {linhasFiltradas.length === 0 ? (
                  <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Nenhuma linha neste filtro.</td></tr>
                ) : (
                  linhasFiltradas.map((l, i) => (
                    <tr key={`${l.aba}-${l.linha}-${i}`} className="border-t border-border/60 align-top hover:bg-muted/30">
                      <td className="px-3 py-1.5 tabular">{l.linha}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{l.aba}</td>
                      <td className="px-3 py-1.5 tabular">{l.data ? l.data.split("-").reverse().join("/") : "—"}</td>
                      <td className="px-3 py-1.5">{l.empresaTexto ?? "—"}</td>
                      <td className="px-3 py-1.5">{l.produtoTexto ?? "—"}</td>
                      <td className="px-3 py-1.5">
                        <Badge variant={l.status === "novo" ? "success" : l.status === "existente" ? "warning" : l.status === "erro" ? "danger" : "secondary"}>
                          {STATUS_LABEL[l.status]}
                        </Badge>
                      </td>
                      <td className="max-w-[360px] px-3 py-1.5 text-[10px]">
                        {l.erros.length > 0 ? (
                          <ul className="space-y-0.5 text-danger">
                            {l.erros.map((e, j) => <li key={j} className="flex items-start gap-1"><XCircle className="mt-0.5 size-2.5 shrink-0" /> {e}</li>)}
                          </ul>
                        ) : null}
                        {l.avisos.length > 0 ? (
                          <ul className="space-y-0.5 text-warning">
                            {l.avisos.map((a, j) => <li key={j} className="flex items-start gap-1"><AlertTriangle className="mt-0.5 size-2.5 shrink-0" /> {a}</li>)}
                          </ul>
                        ) : null}
                        {l.erros.length === 0 && l.avisos.length === 0 ? <span className="text-muted-foreground">—</span> : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {analise.truncado ? <p className="border-t border-border px-3 py-2 text-[10px] text-muted-foreground">Exibindo as primeiras 300 linhas. Todas as linhas analisadas estão registradas no histórico da importação.</p> : null}
        </Card>
      </div>
    );
  }

  if (etapa === "concluido" && resultado) {
    return (
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-5 text-success" />
          <p className="text-sm font-semibold">Importação concluída</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-success-soft/30 p-3">
            <p className="text-[10px] font-medium text-muted-foreground">Importados</p>
            <p className="text-lg font-semibold tabular">{resultado.importados}</p>
          </div>
          <div className="rounded-lg border border-border bg-warning-soft/30 p-3">
            <p className="text-[10px] font-medium text-muted-foreground">Ignorados</p>
            <p className="text-lg font-semibold tabular">{resultado.ignorados}</p>
          </div>
          <div className="rounded-lg border border-border bg-danger-soft/30 p-3">
            <p className="text-[10px] font-medium text-muted-foreground">Erros</p>
            <p className="text-lg font-semibold tabular">{resultado.erros}</p>
          </div>
        </div>
        {resultado.mensagens.length > 0 ? (
          <div className="rounded-lg border border-border p-3">
            <p className="mb-1 text-[11px] font-semibold">Ocorrências</p>
            <ul className="max-h-52 space-y-1 overflow-y-auto text-[10px] text-muted-foreground">
              {resultado.mensagens.map((m, i) => <li key={i}>• {m}</li>)}
            </ul>
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={reiniciar}><Upload /> Nova importação</Button>
          <Button asChild variant="outline"><a href="/ferramentas/importacoes">Ver histórico</a></Button>
        </div>
      </Card>
    );
  }

  return null;
}
