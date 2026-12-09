"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, FileSpreadsheet, Loader2, RotateCcw, Undo2, Wallet, Boxes } from "lucide-react";
import { toast } from "sonner";
import { formatDateTimeBR } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";

export type ImportacaoLinha = {
  id: number;
  tipo: "livro_caixa" | "estoque";
  arquivoNome: string;
  status: string;
  totalLinhas: number;
  importados: number;
  ignorados: number;
  erros: number;
  usuario: string | null;
  criadoEm: string;
  concluidoEm: string | null;
  revertidoEm: string | null;
  avisos: string[];
};

type Detalhe = {
  importacao: {
    id: number;
    tipo: "livro_caixa" | "estoque";
    arquivoNome: string;
    status: string;
    totalLinhas: number;
    importados: number;
    ignorados: number;
    erros: number;
    criadoEm: string;
    resumo: Record<string, unknown> | null;
  };
  registros: {
    id: number;
    linha: number;
    status: string;
    erro: string | null;
    entidade: string | null;
    entidadeId: number | null;
    dados: Record<string, unknown> | null;
  }[];
};

const STATUS_LABEL: Record<string, string> = {
  rascunho: "Rascunho",
  validado: "Validado",
  concluido: "Concluído",
  falhou: "Falhou",
  revertido: "Revertido",
};

function StatusImp({ status }: { status: string }) {
  const variants: Record<string, "outline" | "info" | "success" | "danger" | "warning" | "secondary"> = {
    rascunho: "outline",
    validado: "info",
    concluido: "success",
    falhou: "danger",
    revertido: "warning",
  };
  return <Badge variant={variants[status] ?? "secondary"}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function ImportacoesClient({
  linhas,
  podeReverter,
}: {
  linhas: ImportacaoLinha[];
  podeReverter: boolean;
}) {
  const router = useRouter();
  const [detalheId, setDetalheId] = React.useState<number | null>(null);
  const [detalhe, setDetalhe] = React.useState<Detalhe | null>(null);
  const [carregando, setCarregando] = React.useState(false);
  const [reverterId, setReverterId] = React.useState<number | null>(null);
  const [justificativa, setJustificativa] = React.useState("");
  const [processando, setProcessando] = React.useState(false);

  async function abrir(id: number) {
    setDetalheId(id);
    setDetalhe(null);
    setCarregando(true);
    try {
      const res = await fetch(`/api/importacoes/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível carregar a importação.");
        setDetalheId(null);
        return;
      }
      setDetalhe(json as Detalhe);
    } catch {
      toast.error("Falha de conexão.");
      setDetalheId(null);
    } finally {
      setCarregando(false);
    }
  }

  async function reverter() {
    if (!reverterId) return;
    if (justificativa.trim().length < 5) {
      toast.error("Informe a justificativa da reversão (mínimo 5 caracteres).");
      return;
    }
    setProcessando(true);
    try {
      const res = await fetch(`/api/importacoes/${reverterId}/reverter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ justificativa }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível reverter a importação.");
        return;
      }
      toast.success(`Reversão processada: ${json.removidos} removido(s), ${json.bloqueados} preservado(s).`);
      setReverterId(null);
      setJustificativa("");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setProcessando(false);
    }
  }

  return (
    <>
      {linhas.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileSpreadsheet />}
            title="Nenhuma importação registrada"
            description="Analise uma planilha de livro caixa ou estoque em Importar planilhas. Todo lote fica registrado aqui para consulta e reversão controlada."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">#</th>
                  <th className="px-3 py-2 text-left font-semibold">Tipo</th>
                  <th className="px-3 py-2 text-left font-semibold">Arquivo</th>
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Linhas</th>
                  <th className="px-3 py-2 text-right font-semibold">Importados</th>
                  <th className="px-3 py-2 text-right font-semibold">Ignorados</th>
                  <th className="px-3 py-2 text-right font-semibold">Erros</th>
                  <th className="px-3 py-2 text-left font-semibold">Responsável</th>
                  <th className="px-3 py-2 text-left font-semibold">Criado em</th>
                  <th className="px-3 py-2 text-right font-semibold" />
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono text-[11px]">{l.id}</td>
                    <td className="px-3 py-2">
                      <Badge variant={l.tipo === "livro_caixa" ? "info" : "outline"} className="gap-1">
                        {l.tipo === "livro_caixa" ? <Wallet className="size-3" /> : <Boxes className="size-3" />}
                        {l.tipo === "livro_caixa" ? "Caixa" : "Estoque"}
                      </Badge>
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2" title={l.arquivoNome}>{l.arquivoNome}</td>
                    <td className="px-3 py-2"><StatusImp status={l.status} /></td>
                    <td className="px-3 py-2 text-right tabular">{l.totalLinhas}</td>
                    <td className="px-3 py-2 text-right tabular text-success">{l.importados}</td>
                    <td className="px-3 py-2 text-right tabular text-warning">{l.ignorados}</td>
                    <td className={`px-3 py-2 text-right tabular ${l.erros > 0 ? "text-danger" : ""}`}>{l.erros}</td>
                    <td className="px-3 py-2">{l.usuario ?? "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateTimeBR(l.criadoEm)}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button variant="outline" size="sm" onClick={() => abrir(l.id)}><Eye /> Detalhes</Button>
                        {podeReverter && l.status === "concluido" ? (
                          <Button variant="ghost" size="sm" onClick={() => { setReverterId(l.id); setJustificativa(""); }}>
                            <Undo2 /> Reverter
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={detalheId !== null} onOpenChange={(open) => { if (!open) { setDetalheId(null); setDetalhe(null); } }}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="size-4 text-primary" /> Importação #{detalheId}</DialogTitle>
            <DialogDescription>{detalhe ? detalhe.importacao.arquivoNome : "Carregando..."}</DialogDescription>
          </DialogHeader>
          {carregando ? (
            <div className="flex justify-center py-10"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : detalhe ? (
            <div className="space-y-3">
              <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
                <div><span className="text-muted-foreground">Tipo: </span>{detalhe.importacao.tipo === "livro_caixa" ? "Livro caixa" : "Estoque"}</div>
                <div><span className="text-muted-foreground">Status: </span><StatusImp status={detalhe.importacao.status} /></div>
                <div><span className="text-muted-foreground">Total: </span>{detalhe.importacao.totalLinhas}</div>
                <div><span className="text-muted-foreground">Importados: </span>{detalhe.importacao.importados}</div>
                <div><span className="text-muted-foreground">Ignorados: </span>{detalhe.importacao.ignorados}</div>
                <div><span className="text-muted-foreground">Erros: </span>{detalhe.importacao.erros}</div>
                <div><span className="text-muted-foreground">Criado: </span>{formatDateTimeBR(detalhe.importacao.criadoEm)}</div>
              </div>
              <div className="max-h-[460px] overflow-auto rounded-lg border border-border">
                <table className="w-full min-w-[600px] text-xs">
                  <thead className="sticky top-0 bg-muted/80 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Linha</th>
                      <th className="px-3 py-2 text-left font-semibold">Status</th>
                      <th className="px-3 py-2 text-left font-semibold">Entidade</th>
                      <th className="px-3 py-2 text-left font-semibold">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalhe.registros.length === 0 ? (
                      <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">Sem registros.</td></tr>
                    ) : (
                      detalhe.registros.map((r) => (
                        <tr key={r.id} className="border-t border-border/60">
                          <td className="px-3 py-1.5 tabular">{r.linha}</td>
                          <td className="px-3 py-1.5"><Badge variant={r.status === "importado" ? "success" : r.status === "erro" ? "danger" : "secondary"}>{r.status}</Badge></td>
                          <td className="px-3 py-1.5 text-muted-foreground">{r.entidade ? `${r.entidade} #${r.entidadeId ?? ""}` : "—"}</td>
                          <td className="px-3 py-1.5 text-[10px] text-muted-foreground">{r.erro ?? "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={reverterId !== null} onOpenChange={(open) => { if (!open) setReverterId(null); }}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><RotateCcw className="size-4 text-warning" /> Reverter importação #{reverterId}</DialogTitle>
            <DialogDescription>
              Registros com edições, fechamentos ou divergências são preservados. A reversão é auditada.
            </DialogDescription>
          </DialogHeader>
          <Field label="Justificativa" required hint="Mínimo de 5 caracteres. Ficará registrada na auditoria.">
            <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={3} maxLength={2000} placeholder="Motivo da reversão..." />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverterId(null)} disabled={processando}>Cancelar</Button>
            <Button variant="danger" onClick={reverter} disabled={processando || justificativa.trim().length < 5}>
              {processando ? <Loader2 className="animate-spin" /> : <Undo2 />} Confirmar reversão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
