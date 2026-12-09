"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2, Plus, RefreshCw, Wallet, Boxes } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateBR, isoWeekday, weekdayLabel } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type CalendarioDia = {
  data: string;
  operacional: boolean;
  excecoes: { tipo: string; descricao: string | null; empresaId: number | null }[];
  caixa: boolean | null;
  estoque: boolean | null;
};

const DIAS_CABECALHO = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const TIPO_LABEL: Record<string, string> = {
  feriado: "Feriado",
  sem_expediente: "Sem expediente",
  suspensao: "Suspensão",
  extraordinaria: "Dia extraordinário",
};

export function CalendarioClient({
  dias,
  diasAntes,
  empresas,
  empresaId,
  mes,
  calendarioId,
  podeGerenciar,
  podeGerenciarGlobal,
}: {
  dias: CalendarioDia[];
  diasAntes: number;
  empresas: { id: number; codigo: string; nomeFantasia: string }[];
  empresaId: number;
  mes: string;
  calendarioId: number | null;
  podeGerenciar: boolean;
  podeGerenciarGlobal: boolean;
}) {
  const router = useRouter();
  const [gerando, setGerando] = React.useState(false);
  const [diaAberto, setDiaAberto] = React.useState<CalendarioDia | null>(null);
  const [tipo, setTipo] = React.useState("feriado");
  const [escopoGlobal, setEscopoGlobal] = React.useState(false);
  const [descricao, setDescricao] = React.useState("");
  const [salvando, setSalvando] = React.useState(false);

  const de = dias[0]?.data ?? `${mes}-01`;
  const ate = dias[dias.length - 1]?.data ?? `${mes}-01`;

  async function gerar() {
    setGerando(true);
    try {
      const res = await fetch("/api/calendario/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ de, ate, empresaIds: [empresaId] }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível gerar as conferências.");
        return;
      }
      toast.success(`${json.geradas} criada(s), ${json.suspensas} suspensa(s) e ${json.reativadas} reativada(s).`);
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setGerando(false);
    }
  }

  async function salvarExcecao(event: React.FormEvent) {
    event.preventDefault();
    if (!diaAberto || !calendarioId) return;
    setSalvando(true);
    try {
      const res = await fetch("/api/calendario/excecoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendarioId,
          empresaId: escopoGlobal ? null : empresaId,
          data: diaAberto.data,
          tipo,
          descricao: descricao || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível registrar a exceção.");
        return;
      }
      toast.success("Exceção registrada. Gere novamente as conferências para aplicar ao período.");
      setDiaAberto(null);
      setDescricao("");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  function mudarEmpresa(id: number) {
    router.push(`/calendario?empresa=${id}&mes=${mes}`);
  }

  return (
    <div className="space-y-3">
      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[10px] font-medium text-muted-foreground">Empresa</label>
          <select
            value={empresaId}
            onChange={(e) => mudarEmpresa(Number(e.target.value))}
            className="h-8 min-w-56 rounded-lg border border-border bg-input px-2 text-xs"
          >
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>{e.codigo} · {e.nomeFantasia}</option>
            ))}
          </select>
          <Badge variant="outline">{formatDateBR(de)} a {formatDateBR(ate)}</Badge>
        </div>
        {podeGerenciar && empresaId > 0 ? (
          <Button size="sm" onClick={gerar} disabled={gerando}>
            {gerando ? <Loader2 className="animate-spin" /> : <RefreshCw />} Gerar conferências do mês
          </Button>
        ) : null}
      </Card>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-7 border-b border-border bg-muted/60 text-center text-[10px] uppercase tracking-wide text-muted-foreground">
          {DIAS_CABECALHO.map((d) => <div key={d} className="px-1 py-2 font-semibold">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: diasAntes }).map((_, i) => (
            <div key={`vazio-${i}`} className="min-h-24 border-b border-r border-border/60 bg-muted/20" />
          ))}
          {dias.map((dia) => {
            const excecao = dia.excecoes[0];
            const fimSemana = isoWeekday(dia.data) === 7;
            return (
              <button
                key={dia.data}
                type="button"
                onClick={() => { setDiaAberto(dia); setTipo("feriado"); setDescricao(""); setEscopoGlobal(false); }}
                className={cn(
                  "min-h-24 border-b border-r border-border/60 p-1.5 text-left align-top transition-colors hover:bg-accent/60",
                  !dia.operacional && "bg-muted/40",
                  dia.operacional && "bg-success-soft/20",
                  excecao?.tipo === "extraordinaria" && "bg-info-soft/40",
                  excecao && excecao.tipo !== "extraordinaria" && "bg-warning-soft/40",
                )}
              >
                <div className="flex items-start justify-between">
                  <span className={cn("text-xs font-semibold tabular", !dia.operacional && "text-muted-foreground", fimSemana && "text-muted-foreground")}>
                    {Number(dia.data.slice(8, 10))}
                  </span>
                  {excecao ? <Badge variant={excecao.tipo === "extraordinaria" ? "info" : "warning"} className="px-1 py-0 text-[9px]">{TIPO_LABEL[excecao.tipo] ?? excecao.tipo}</Badge> : null}
                </div>
                {dia.operacional ? (
                  <div className="mt-1 flex flex-col gap-0.5 text-[9px]">
                    <span className={cn("flex items-center gap-1", dia.caixa === null ? "text-muted-foreground" : dia.caixa ? "text-success" : "text-warning")}>
                      <Wallet className="size-2.5" /> {dia.caixa === null ? "sem conferência" : dia.caixa ? "caixa ok" : "caixa pendente"}
                    </span>
                    <span className={cn("flex items-center gap-1", dia.estoque === null ? "text-muted-foreground" : dia.estoque ? "text-success" : "text-warning")}>
                      <Boxes className="size-2.5" /> {dia.estoque === null ? "sem conferência" : dia.estoque ? "estoque ok" : "estoque pendente"}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-[9px] text-muted-foreground">Não operacional</p>
                )}
                {excecao?.descricao ? <p className="mt-0.5 line-clamp-2 text-[9px] text-muted-foreground">{excecao.descricao}</p> : null}
              </button>
            );
          })}
        </div>
      </Card>

      <Dialog open={diaAberto !== null} onOpenChange={(open) => !open && setDiaAberto(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{diaAberto ? `${formatDateBR(diaAberto.data)} · ${weekdayLabel(diaAberto.data)}` : ""}</DialogTitle>
            <DialogDescription>
              {diaAberto?.operacional ? "Dia operacional previsto." : "Dia não operacional para esta empresa."}
            </DialogDescription>
          </DialogHeader>

          {diaAberto ? (
            <div className="space-y-3">
              {diaAberto.excecoes.length > 0 ? (
                <div className="space-y-1.5">
                  {diaAberto.excecoes.map((ex, i) => (
                    <div key={i} className="rounded-lg border border-border p-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={ex.tipo === "extraordinaria" ? "info" : "warning"}>{TIPO_LABEL[ex.tipo] ?? ex.tipo}</Badge>
                        <span className="text-[10px] text-muted-foreground">{ex.empresaId ? "Empresa específica" : "Todas as empresas"}</span>
                      </div>
                      {ex.descricao ? <p className="mt-1 text-muted-foreground">{ex.descricao}</p> : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">Nenhuma exceção registrada para este dia.</p>
              )}

              {podeGerenciar && calendarioId ? (
                <form onSubmit={salvarExcecao} className="space-y-2 border-t border-border pt-3">
                  <p className="text-[11px] font-semibold">Registrar exceção</p>
                  <Field label="Tipo" required>
                    <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                      <option value="feriado">Feriado</option>
                      <option value="sem_expediente">Sem expediente</option>
                      <option value="suspensao">Suspensão</option>
                      <option value="extraordinaria">Dia extraordinário (operar)</option>
                    </Select>
                  </Field>
                  <Field label="Abrangência">
                    <Select value={escopoGlobal ? "todas" : "empresa"} onChange={(e) => setEscopoGlobal(e.target.value === "todas")}>
                      <option value="empresa">Somente esta empresa</option>
                      {podeGerenciarGlobal && <option value="todas">Todas as empresas do calendário</option>}
                    </Select>
                  </Field>
                  <Field label="Descrição">
                    <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={2} maxLength={500} placeholder="Motivo ou observação da exceção..." />
                  </Field>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setDiaAberto(null)}>Fechar</Button>
                    <Button type="submit" disabled={salvando}>
                      {salvando ? <Loader2 className="animate-spin" /> : <Plus />} Registrar exceção
                    </Button>
                  </DialogFooter>
                </form>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Card className="flex items-center gap-2 p-3 text-[11px] text-muted-foreground">
        <CalendarPlus className="size-4 text-primary" />
        Exceções são preservadas para histórico: para desfazer uma suspensão, registre um dia extraordinário na mesma data.
      </Card>
    </div>
  );
}
