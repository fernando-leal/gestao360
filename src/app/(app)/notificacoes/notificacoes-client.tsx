"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateTimeBR } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

export type NotificacaoItem = {
  id: number;
  titulo: string;
  mensagem: string;
  tipo: string;
  link: string | null;
  lidaEm: string | null;
  criadoEm: string;
  empresaNome: string | null;
};

export function NotificacoesClient({ itens }: { itens: NotificacaoItem[] }) {
  const router = useRouter();
  const [filtro, setFiltro] = React.useState<"todas" | "nao_lidas" | "lidas">("todas");
  const [processando, setProcessando] = React.useState<number | "todas" | null>(null);

  const filtradas = itens.filter((n) => (filtro === "todas" ? true : filtro === "nao_lidas" ? !n.lidaEm : !!n.lidaEm));
  const naoLidas = itens.filter((n) => !n.lidaEm).length;

  async function marcar(ids: number[] | "todas") {
    setProcessando(ids === "todas" ? "todas" : ids[0] ?? null);
    try {
      const res = await fetch("/api/notificacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ids === "todas" ? { todas: true } : { ids }),
      });
      if (!res.ok) {
        toast.error("Não foi possível atualizar as notificações.");
        return;
      }
      toast.success(ids === "todas" ? "Todas as notificações foram marcadas como lidas." : "Notificação marcada como lida.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setProcessando(null);
    }
  }

  return (
    <div className="space-y-3">
      <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex items-center gap-2">
          {(["todas", "nao_lidas", "lidas"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFiltro(f)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
                filtro === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f === "todas" ? "Todas" : f === "nao_lidas" ? `Não lidas (${naoLidas})` : "Lidas"}
            </button>
          ))}
        </div>
        {naoLidas > 0 ? (
          <Button size="sm" variant="outline" onClick={() => marcar("todas")} disabled={processando !== null}>
            {processando === "todas" ? <Loader2 className="animate-spin" /> : <CheckCheck />} Marcar todas como lidas
          </Button>
        ) : null}
      </Card>

      {filtradas.length === 0 ? (
        <Card>
          <EmptyState icon={<Bell />} title="Nenhuma notificação" description="Você está em dia. Novas ocorrências de caixa, estoque, divergências e fechamentos aparecerão aqui." />
        </Card>
      ) : (
        <div className="space-y-2">
          {filtradas.map((n) => (
            <Card key={n.id} className={cn("flex items-start gap-3 p-3", !n.lidaEm && "border-primary/30 bg-primary/5")}>
              <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", !n.lidaEm ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                <Bell className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-semibold">{n.titulo}</p>
                  <Badge variant="outline" className="text-[9px]">{n.tipo}</Badge>
                  {n.empresaNome ? <Badge variant="secondary" className="text-[9px]">{n.empresaNome}</Badge> : null}
                  {!n.lidaEm ? <span className="size-1.5 rounded-full bg-primary" aria-label="Não lida" /> : null}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{n.mensagem}</p>
                <div className="mt-1 flex items-center gap-3 text-[10px] text-muted-foreground">
                  <span>{formatDateTimeBR(n.criadoEm)}</span>
                  {n.link ? <Link href={n.link} className="font-medium text-primary hover:underline">Abrir ocorrência</Link> : null}
                </div>
              </div>
              {!n.lidaEm ? (
                <Button variant="ghost" size="iconSm" onClick={() => marcar([n.id])} disabled={processando !== null} title="Marcar como lida">
                  {processando === n.id ? <Loader2 className="animate-spin" /> : <Check />}
                </Button>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
