"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Loader2, Lock, RotateCcw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateBR, endOfMonthISO, startOfMonthISO, todayISO } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";

export type FechamentoLista = {
  id: number;
  empresaId: number | null;
  empresaNome: string | null;
  empresaCodigo: string | null;
  modulo: string;
  tipo: string;
  dataInicio: string;
  dataFim: string;
  status: string;
  justificativa: string | null;
  fechadoEm: string | null;
  reabertoEm: string | null;
  responsavel: string | null;
};

const MODULO_LABEL: Record<string, string> = { caixa: "Caixa", estoque: "Estoque", geral: "Geral" };

export function FechamentosClient({
  fechamentos,
  empresas,
  podeFechar,
  podeReabrir,
}: {
  fechamentos: FechamentoLista[];
  empresas: { id: number; codigo: string; nomeFantasia: string }[];
  podeFechar: boolean;
  podeReabrir: boolean;
}) {
  const router = useRouter();
  const hoje = todayISO();
  const [aberto, setAberto] = React.useState(false);
  const [reabrir, setReabrir] = React.useState<FechamentoLista | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [justificativaReabrir, setJustificativaReabrir] = React.useState("");
  const [form, setForm] = React.useState({
    modulo: "geral",
    tipo: "mensal",
    empresaId: "",
    dataInicio: startOfMonthISO(hoje),
    dataFim: endOfMonthISO(hoje),
    justificativa: "",
  });

  const [filtroStatus, setFiltroStatus] = React.useState("todos");
  const filtrados = fechamentos.filter((f) => filtroStatus === "todos" || f.status === filtroStatus);

  async function criar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const res = await fetch("/api/fechamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modulo: form.modulo,
          tipo: form.tipo,
          empresaId: form.empresaId ? Number(form.empresaId) : null,
          dataInicio: form.dataInicio,
          dataFim: form.dataFim,
          justificativa: form.justificativa || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível fechar o período.");
        return;
      }
      toast.success(`Período fechado para ${data.empresas} empresa(s).`);
      setAberto(false);
      router.refresh();
    } catch {
      setErro("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarReabertura() {
    if (!reabrir) return;
    setErro(null);
    setSalvando(true);
    try {
      const res = await fetch(`/api/fechamentos/${reabrir.id}/reabrir`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ justificativa: justificativaReabrir }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.erro ?? "Não foi possível reabrir.");
        return;
      }
      toast.success("Fechamento reaberto com justificativa registrada.");
      setReabrir(null);
      setJustificativaReabrir("");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="h-8 w-40 text-xs">
            <option value="todos">Todos os status</option>
            <option value="fechado">Fechados</option>
            <option value="reaberto">Reabertos</option>
          </Select>
          <span className="text-[11px] text-muted-foreground">{filtrados.length} fechamento(s)</span>
        </div>
        {podeFechar ? (
          <Button size="sm" onClick={() => { setErro(null); setAberto(true); }}>
            <Lock /> Novo fechamento
          </Button>
        ) : (
          <Badge variant="secondary" className="gap-1"><ShieldAlert className="size-3" /> Sem permissão para fechar</Badge>
        )}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Período</th>
                <th className="px-3 py-2 text-left font-semibold">Empresa</th>
                <th className="px-3 py-2 text-left font-semibold">Módulo</th>
                <th className="px-3 py-2 text-left font-semibold">Tipo</th>
                <th className="px-3 py-2 text-left font-semibold">Status</th>
                <th className="px-3 py-2 text-left font-semibold">Responsável</th>
                <th className="px-3 py-2 text-left font-semibold">Datas</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState icon={<CalendarCheck2 />} title="Nenhum fechamento registrado" description="Crie um fechamento para bloquear alterações em um período já conferido." />
                  </td>
                </tr>
              ) : (
                filtrados.map((f) => (
                  <tr key={f.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateBR(f.dataInicio)} — {formatDateBR(f.dataFim)}</td>
                    <td className="px-3 py-2">{f.empresaId ? `${f.empresaCodigo} · ${f.empresaNome}` : "Todas as empresas"}</td>
                    <td className="px-3 py-2">{MODULO_LABEL[f.modulo] ?? f.modulo}</td>
                    <td className="px-3 py-2 capitalize">{f.tipo}</td>
                    <td className="px-3 py-2"><StatusBadge value={f.status} /></td>
                    <td className="px-3 py-2">{f.responsavel ?? "—"}</td>
                    <td className="px-3 py-2 text-[10px] text-muted-foreground">
                      {f.fechadoEm ? `Fechado ${formatDateBR(f.fechadoEm)}` : ""}
                      {f.reabertoEm ? ` · Reaberto ${formatDateBR(f.reabertoEm)}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {f.status === "fechado" && podeReabrir ? (
                        <Button variant="outline" size="sm" onClick={() => { setReabrir(f); setJustificativaReabrir(""); }}>
                          <RotateCcw /> Reabrir
                        </Button>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">{f.status === "reaberto" ? "Reaberto" : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fechar período</DialogTitle>
            <DialogDescription>
              O fechamento bloqueia alterações no período. Conferências pendentes e divergências abertas impedem o fechamento conforme a configuração vigente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={criar} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Módulo" required>
                <Select value={form.modulo} onChange={(e) => setForm({ ...form, modulo: e.target.value })}>
                  <option value="geral">Geral (caixa e estoque)</option>
                  <option value="caixa">Livro caixa</option>
                  <option value="estoque">Estoque</option>
                </Select>
              </Field>
              <Field label="Tipo" required>
                <Select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  <option value="mensal">Mensal</option>
                  <option value="diario">Diário</option>
                </Select>
              </Field>
              <Field label="Empresa">
                <Select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })}>
                  <option value="">Todas as empresas autorizadas</option>
                  {empresas.map((e) => <option key={e.id} value={String(e.id)}>{e.codigo} · {e.nomeFantasia}</option>)}
                </Select>
              </Field>
              <Field label="Início do período" required>
                <Input type="date" value={form.dataInicio} onChange={(e) => setForm({ ...form, dataInicio: e.target.value })} required />
              </Field>
              <Field label="Fim do período" required>
                <Input type="date" value={form.dataFim} onChange={(e) => setForm({ ...form, dataFim: e.target.value })} required />
              </Field>
            </div>
            <Field label="Justificativa / observação">
              <Textarea value={form.justificativa} onChange={(e) => setForm({ ...form, justificativa: e.target.value })} rows={2} placeholder="Opcional no fechamento; obrigatória na reabertura." />
            </Field>
            {erro ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{erro}</div> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAberto(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>
                {salvando ? <Loader2 className="animate-spin" /> : <Lock />}
                Confirmar fechamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={reabrir !== null} onOpenChange={(open) => !open && setReabrir(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Reabrir fechamento</DialogTitle>
            <DialogDescription>
              {reabrir ? `${reabrir.empresaId ? `${reabrir.empresaCodigo} · ${reabrir.empresaNome}` : "Todas as empresas"} — ${formatDateBR(reabrir.dataInicio)} a ${formatDateBR(reabrir.dataFim)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <Field label="Justificativa da reabertura" required>
            <Textarea value={justificativaReabrir} onChange={(e) => setJustificativaReabrir(e.target.value)} rows={3} placeholder="Descreva o motivo e a autorização..." />
          </Field>
          <div className={cn("rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-[11px] text-warning")}>
            A reabertura libera a edição do período e será registrada na auditoria com sua justificativa.
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReabrir(null)}>Cancelar</Button>
            <Button onClick={confirmarReabertura} disabled={salvando || justificativaReabrir.trim().length < 5}>
              {salvando ? <Loader2 className="animate-spin" /> : <RotateCcw />} Reabrir período
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
