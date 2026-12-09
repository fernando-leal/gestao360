"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, Save, Wallet, Boxes } from "lucide-react";
import { toast } from "sonner";
import { formatDateBR, formatDateTimeBR } from "@/lib/dates";
import { formatMoney, formatQuantity } from "@/lib/format";
import { SITUACAO_DIVERGENCIA_LABEL } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";
import { Evidencias } from "./evidencias";

export type DivergenciaLinha = {
  id: number;
  numero: string;
  tipo: "financeira" | "estoque";
  empresaId: number;
  empresa: string;
  dataRef: string;
  valor: string;
  situacao: string;
  descricao: string | null;
  abertaEm: string;
  responsavel: string | null;
  produto: string | null;
  unidade: string | null;
  casas: number;
  origem: string;
};

type Detalhe = {
  id: number;
  numero: string;
  tipo: "financeira" | "estoque";
  empresaCodigo: string;
  empresaNome: string;
  dataRef: string;
  valorDiferenca: string;
  situacao: string;
  descricao: string | null;
  justificativa: string | null;
  correcao: string | null;
  responsavel: string | null;
  abertaEm: string;
  resolvidaEm: string | null;
  produto: string | null;
  unidade: string | null;
  casaDecimais: number;
  origem: string;
  proximasSituacoes: string[];
  exigirJustificativa: boolean;
  historico: { id: number; situacaoAnterior: string | null; situacaoNova: string | null; observacao: string | null; usuario: string | null; criadoEm: string }[];
};

export function DivergenciasClient({
  linhas,
  podeTratar,
  podeResolver,
  podeAnexar,
}: {
  linhas: DivergenciaLinha[];
  podeTratar: boolean;
  podeResolver: boolean;
  podeAnexar: boolean;
}) {
  const router = useRouter();
  const [idAberta, setIdAberta] = React.useState<number | null>(null);
  const [detalhe, setDetalhe] = React.useState<Detalhe | null>(null);
  const [carregando, setCarregando] = React.useState(false);
  const [situacao, setSituacao] = React.useState("");
  const [justificativa, setJustificativa] = React.useState("");
  const [correcao, setCorrecao] = React.useState("");
  const [obs, setObs] = React.useState("");
  const [salvando, setSalvando] = React.useState(false);

  async function abrir(id: number) {
    setIdAberta(id);
    setDetalhe(null);
    setCarregando(true);
    try {
      const res = await fetch(`/api/divergencias/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível carregar a divergência.");
        setIdAberta(null);
        return;
      }
      const d = json.divergencia as Detalhe;
      setDetalhe(d);
      setSituacao(d.proximasSituacoes[0] ?? "");
      setJustificativa(d.justificativa ?? "");
      setCorrecao(d.correcao ?? "");
      setObs("");
    } catch {
      toast.error("Falha de conexão.");
      setIdAberta(null);
    } finally {
      setCarregando(false);
    }
  }

  async function salvar() {
    if (!detalhe) return;
    setSalvando(true);
    try {
      const res = await fetch(`/api/divergencias/${detalhe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ situacao, justificativa: justificativa || null, correcao: correcao || null, observacao: obs || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível atualizar a divergência.");
        return;
      }
      toast.success("Divergência atualizada.");
      setIdAberta(null);
      setDetalhe(null);
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  const podeEditar = podeTratar || podeResolver;

  return (
    <>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Número</th>
                <th className="px-3 py-2 text-left font-semibold">Tipo</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-left font-semibold">Data ref.</th>
                <th className="px-3 py-2 text-left font-semibold">Origem</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-left font-semibold">Responsável</th>
                <th className="px-3 py-2 text-right font-semibold" />
              </tr>
            </thead>
            <tbody>
              {linhas.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState icon={<CircleAlert />} title="Nenhuma divergência encontrada" description="Ajuste os filtros ou registre uma nova conferência de caixa/estoque." />
                  </td>
                </tr>
              ) : (
                linhas.map((l) => (
                  <tr key={l.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono text-[11px]">{l.numero}</td>
                    <td className="px-3 py-2">
                      <Badge variant={l.tipo === "financeira" ? "info" : "outline"} className="gap-1">
                        {l.tipo === "financeira" ? <Wallet className="size-3" /> : <Boxes className="size-3" />}
                        {l.tipo === "financeira" ? "Financeira" : "Estoque"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{l.empresa}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(l.dataRef)}</td>
                    <td className="px-3 py-2">{l.produto ?? l.origem}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular ${Number(l.valor) < 0 ? "text-danger" : "text-warning"}`}>
                      {l.tipo === "financeira" ? formatMoney(l.valor) : `${Number(l.valor) > 0 ? "+" : ""}${formatQuantity(l.valor, l.casas)} ${l.unidade ?? ""}`}
                    </td>
                    <td className="px-3 py-2"><StatusBadge value={l.situacao} /></td>
                    <td className="px-3 py-2">{l.responsavel ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="outline" size="sm" onClick={() => abrir(l.id)}>
                        {podeEditar ? "Tratar" : "Detalhes"}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={idAberta !== null} onOpenChange={(open) => { if (!open) { setIdAberta(null); setDetalhe(null); } }}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CircleAlert className="size-4 text-warning" /> Divergência {detalhe?.numero ?? ""}
            </DialogTitle>
            <DialogDescription>
              {detalhe ? `${detalhe.empresaCodigo} · ${detalhe.empresaNome} — referência ${formatDateBR(detalhe.dataRef)}` : "Carregando..."}
            </DialogDescription>
          </DialogHeader>

          {carregando ? (
            <div className="flex items-center justify-center py-10"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
          ) : detalhe ? (
            <div className="space-y-4">
              <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                <div><span className="text-muted-foreground">Tipo: </span>{detalhe.tipo === "financeira" ? "Financeira" : "Estoque"}</div>
                <div><span className="text-muted-foreground">Origem: </span>{detalhe.origem}</div>
                <div>
                  <span className="text-muted-foreground">Diferença: </span>
                  <span className={Number(detalhe.valorDiferenca) < 0 ? "font-semibold text-danger" : "font-semibold text-warning"}>
                    {detalhe.tipo === "financeira" ? formatMoney(detalhe.valorDiferenca) : `${formatQuantity(detalhe.valorDiferenca, detalhe.casaDecimais)} ${detalhe.unidade ?? ""}`}
                  </span>
                </div>
                <div><span className="text-muted-foreground">Produto: </span>{detalhe.produto ?? "—"}</div>
                <div><span className="text-muted-foreground">Aberta em: </span>{formatDateTimeBR(detalhe.abertaEm)}</div>
                <div><span className="text-muted-foreground">Situação atual: </span><StatusBadge value={detalhe.situacao} /></div>
              </div>

              <p className="rounded-lg border border-border p-3 text-[11px] leading-relaxed text-muted-foreground">
                {detalhe.descricao ?? "Sem descrição registrada."}
              </p>

              {detalhe.justificativa ? (
                <div className="rounded-lg border border-border p-3 text-[11px]">
                  <p className="mb-1 font-semibold text-foreground">Justificativa registrada</p>
                  <p className="text-muted-foreground">{detalhe.justificativa}</p>
                </div>
              ) : null}
              {detalhe.correcao ? (
                <div className="rounded-lg border border-border p-3 text-[11px]">
                  <p className="mb-1 font-semibold text-foreground">Correção aplicada</p>
                  <p className="text-muted-foreground">{detalhe.correcao}</p>
                </div>
              ) : null}

              <div>
                <p className="mb-1.5 text-[11px] font-semibold">Histórico</p>
                <ul className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {detalhe.historico.length === 0 ? (
                    <li className="text-[11px] text-muted-foreground">Sem histórico registrado.</li>
                  ) : (
                    detalhe.historico.map((h) => (
                      <li key={h.id} className="rounded border border-border/70 px-2 py-1.5 text-[10px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {h.situacaoAnterior ? `${SITUACAO_DIVERGENCIA_LABEL[h.situacaoAnterior] ?? h.situacaoAnterior} → ` : ""}
                            {h.situacaoNova ? SITUACAO_DIVERGENCIA_LABEL[h.situacaoNova] ?? h.situacaoNova : "—"}
                          </span>
                          <span className="text-muted-foreground">{formatDateTimeBR(h.criadoEm)}</span>
                        </div>
                        {h.observacao ? <p className="mt-0.5 text-muted-foreground">{h.observacao}</p> : null}
                        <p className="text-muted-foreground">por {h.usuario ?? "Sistema"}</p>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <Evidencias key={detalhe.id} id={detalhe.id} podeAnexar={podeAnexar} />

              {detalhe.proximasSituacoes.length > 0 ? (
                <div className="space-y-3 border-t border-border pt-3">
                  <Field label="Nova situação" required>
                    <Select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
                      {detalhe.proximasSituacoes.map((s) => (
                        <option key={s} value={s}>{SITUACAO_DIVERGENCIA_LABEL[s] ?? s}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Justificativa" required={detalhe.exigirJustificativa || situacao === "resolvida" || situacao === "encerrada"}>
                    <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={2} placeholder="Explique a análise da divergência..." />
                  </Field>
                  <Field label="Correção aplicada" required={situacao === "resolvida" || situacao === "encerrada"}>
                    <Textarea value={correcao} onChange={(e) => setCorrecao(e.target.value)} rows={2} placeholder="Descreva a correção adotada..." />
                  </Field>
                  <Field label="Observação no histórico">
                    <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Opcional" />
                  </Field>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => { setIdAberta(null); setDetalhe(null); }}>Cancelar</Button>
                    <Button onClick={salvar} disabled={salvando}>
                      {salvando ? <Loader2 className="animate-spin" /> : <Save />} Salvar alteração
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
