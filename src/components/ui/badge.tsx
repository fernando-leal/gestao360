import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/10 text-primary",
        secondary: "border-border bg-muted text-muted-foreground",
        success: "border-success/20 bg-success-soft text-success",
        danger: "border-danger/20 bg-danger-soft text-danger",
        warning: "border-warning/20 bg-warning-soft text-warning",
        info: "border-primary/20 bg-info-soft text-info",
        outline: "border-border bg-transparent text-foreground",
        navy: "border-transparent bg-sidebar text-white",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export type BadgeTone = "success" | "danger" | "warning" | "info" | "secondary" | "default" | "navy";

const MAPA: Record<string, { label: string; tone: BadgeTone }> = {
  sem_divergencia: { label: "Sem divergência", tone: "success" },
  falta: { label: "Falta", tone: "danger" },
  sobra: { label: "Sobra", tone: "warning" },
  pendente: { label: "Pendente", tone: "secondary" },
  ok: { label: "OK", tone: "success" },
  divergente: { label: "Divergente", tone: "danger" },
  nao_iniciado: { label: "Não iniciado", tone: "secondary" },
  em_preenchimento: { label: "Em preenchimento", tone: "info" },
  aguardando_conferencia: { label: "Aguardando conferência", tone: "warning" },
  em_analise: { label: "Em análise", tone: "info" },
  concluido: { label: "Concluído", tone: "success" },
  fechado: { label: "Fechado", tone: "navy" },
  reaberto: { label: "Reaberto", tone: "info" },
  identificada: { label: "Identificada", tone: "warning" },
  aguardando_analise: { label: "Aguardando análise", tone: "warning" },
  aguardando_retorno: { label: "Aguardando retorno", tone: "info" },
  em_tratamento: { label: "Em tratamento", tone: "info" },
  justificada: { label: "Justificada", tone: "default" },
  resolvida: { label: "Resolvida", tone: "success" },
  encerrada: { label: "Encerrada", tone: "secondary" },
  ativo: { label: "Ativa", tone: "success" },
  inativo: { label: "Inativa", tone: "secondary" },
  feriado: { label: "Feriado", tone: "danger" },
  sem_expediente: { label: "Sem expediente", tone: "secondary" },
  extraordinaria: { label: "Extraordinária", tone: "info" },
  suspensao: { label: "Suspensão", tone: "warning" },
  concluida: { label: "Concluída", tone: "success" },
  prevista: { label: "Prevista", tone: "secondary" },
  rascunho: { label: "Rascunho", tone: "secondary" },
  validado: { label: "Validado", tone: "info" },
  concluido_import: { label: "Concluído", tone: "success" },
  falhou: { label: "Falhou", tone: "danger" },
  revertido: { label: "Revertido", tone: "warning" },
  admin: { label: "Administrador", tone: "default" },
};

export function StatusBadge({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  const meta = MAPA[value];
  const label = meta?.label ?? value;
  const tone = meta?.tone ?? "secondary";
  return (
    <Badge
      variant={tone}
      className={cn("capitalize-first", className)}
      title={label}
    >
      {label}
    </Badge>
  );
}
