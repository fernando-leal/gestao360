"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";

export function AcoesConferencia({
  data,
  empresaId,
  empresaNome,
  situacao,
  resultado,
  podeAprovar,
  podeReabrir,
}: {
  data: string;
  empresaId: number;
  empresaNome: string;
  situacao: string;
  resultado: string;
  podeAprovar: boolean;
  podeReabrir: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = React.useState(false);
  const [acao, setAcao] = React.useState<"aprovar" | "reabrir">("aprovar");
  const [justificativa, setJustificativa] = React.useState("");
  const [salvando, setSalvando] = React.useState(false);

  if (!podeAprovar && !podeReabrir) return null;
  const fechado = situacao === "fechado";
  const aprovado = situacao === "concluido";

  function abrir(novaAcao: "aprovar" | "reabrir") {
    setAcao(novaAcao);
    setJustificativa("");
    setAberto(true);
  }

  async function confirmar() {
    setSalvando(true);
    try {
      const res = await fetch("/api/caixa/conferencia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, empresaId, acao, justificativa: justificativa || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível concluir a ação.");
        return;
      }
      toast.success(acao === "aprovar" ? "Conferência aprovada." : "Conferência reaberta.");
      setAberto(false);
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      {fechado ? (
        <span className="text-[10px] text-muted-foreground">Período fechado</span>
      ) : aprovado ? (
        podeReabrir && <Button variant="ghost" size="sm" onClick={() => abrir("reabrir")}>
          <RotateCcw /> Reabrir
        </Button>
      ) : (
        podeAprovar && <Button variant="outline" size="sm" onClick={() => abrir("aprovar")} disabled={resultado === "pendente"}>
          <Check /> Aprovar
        </Button>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{acao === "aprovar" ? "Aprovar conferência" : "Reabrir conferência"}</DialogTitle>
            <DialogDescription>
              {empresaNome} · {data.split("-").reverse().join("/")}
              {acao === "reabrir" ? " — informe a justificativa da reabertura." : " — confirme a revisão dos valores calculados."}
            </DialogDescription>
          </DialogHeader>
          <Field label={acao === "reabrir" ? "Justificativa" : "Observação (opcional)"} required={acao === "reabrir"}>
            <Textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder={acao === "reabrir" ? "Descreva o motivo da reabertura..." : "Informações complementares..."}
              rows={3}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button
              onClick={confirmar}
              disabled={salvando || (acao === "reabrir" && justificativa.trim().length < 5)}
            >
              {salvando ? <Loader2 className="animate-spin" /> : acao === "aprovar" ? <Check /> : <RotateCcw />}
              {acao === "aprovar" ? "Confirmar aprovação" : "Reabrir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
