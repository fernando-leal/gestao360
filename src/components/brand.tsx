import Link from "next/link";
import { ShieldCheck, Wallet, Boxes, TriangleAlert, ChartNoAxesCombined } from "lucide-react";

export function Logo({ compact = false, dark = false }: { compact?: boolean; dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-[15px] font-extrabold tracking-tight text-white shadow-sm">
        G
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full border-2 border-primary bg-white" />
      </div>
      {!compact ? (
        <div className="min-w-0 leading-tight">
          <p className={dark ? "text-sm font-bold tracking-tight text-white" : "text-sm font-bold tracking-tight text-foreground"}>
            Gestão<span className="text-primary">360</span>
          </p>
          <p className={dark ? "truncate text-[10px] font-medium text-slate-400" : "truncate text-[10px] font-medium text-muted-foreground"}>
            Operacional Multiempresas
          </p>
        </div>
      ) : null}
    </div>
  );
}

const PILARES = [
  { icon: Wallet, titulo: "Livro caixa", descricao: "Lançamento diário em massa, cálculos automáticos e faltas ou sobras separadas." },
  { icon: Boxes, titulo: "Conferência de estoque", descricao: "Físico x sistema por empresa e produto, com rastreabilidade completa." },
  { icon: TriangleAlert, titulo: "Divergências e pendências", descricao: "Central única de acompanhamento, com fluxo configurável e histórico." },
  { icon: ChartNoAxesCombined, titulo: "Inteligência gerencial", descricao: "Indicadores consolidados, relatórios e exportações por período." },
];

export function AuthBrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-sidebar lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-10 xl:p-14">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div className="relative z-10">
        <Logo dark />
        <h1 className="mt-12 max-w-md text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
          A operação das suas empresas em um só lugar.
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
          Substitua as planilhas por conferências diárias organizadas, com validação de cálculos, acompanhamento de
          pendências e visão gerencial consolidada.
        </p>
      </div>
      <div className="relative z-10 mt-10 grid gap-4">
        {PILARES.map((item) => (
          <div key={item.titulo} className="flex gap-3">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300">
              <item.icon className="size-4" />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-slate-100">{item.titulo}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{item.descricao}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="relative z-10 mt-10 border-t border-white/10 pt-5">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="size-3.5 text-emerald-400" />
          Acesso protegido, permissões por empresa e trilha de auditoria.
        </div>
        <p className="mt-2 text-[10px] text-slate-500">
          Dados tratados conforme a LGPD. Sessões com expiração e tokens de uso único.
        </p>
      </div>
    </div>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen">
        <AuthBrandPanel />
        <div className="flex min-h-screen w-full flex-col lg:w-[54%]">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 lg:hidden">
            <Logo />
            <Link href="/login" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Acesso seguro
            </Link>
          </div>
          <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
            <div className="w-full max-w-[400px]">{children}</div>
          </div>
          <div className="px-5 pb-5 text-center text-[10px] text-muted-foreground sm:px-8">
            Gestão360 · Ambiente protegido · America/Sao_Paulo
          </div>
        </div>
      </div>
    </div>
  );
}
