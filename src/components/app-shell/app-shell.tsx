"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { NavGroup } from "@/lib/constants";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { TooltipProvider } from "@/components/ui/tooltip";

export function AppShell({
  nav,
  user,
  empresas,
  empresaSelecionadaId,
  unread,
  sistemaNome,
  initialTheme,
  demo,
  children,
}: {
  nav: NavGroup[];
  user: { nome: string; email: string; perfis: string[] };
  empresas: { id: number; codigo: string; nomeFantasia: string; ativo: boolean }[];
  empresaSelecionadaId: number | null;
  unread: number;
  sistemaNome: string;
  initialTheme: "light" | "dark";
  demo: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    const saved = window.localStorage.getItem("g360_sidebar_collapsed");
    if (saved === "1") setCollapsed(true);
    function onMenu() {
      setMobileOpen(true);
    }
    window.addEventListener("g360:menu", onMenu);
    return () => window.removeEventListener("g360:menu", onMenu);
  }, []);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem("g360_sidebar_collapsed", next ? "1" : "0");
      return next;
    });
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex min-h-screen bg-background">
        <Sidebar
          nav={nav}
          systemName={sistemaNome}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          demo={demo}
          rodape={
            collapsed ? null : (
              <p className="px-2.5 text-[9px] leading-relaxed text-slate-500">
                Gestão360 v1.0
                <br />
                America/Sao_Paulo
              </p>
            )
          }
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            user={user}
            empresas={empresas}
            empresaSelecionadaId={empresaSelecionadaId}
            unread={unread}
            nav={nav}
            sistemaNome={sistemaNome}
            initialTheme={initialTheme}
          />
          <main id="conteudo" className="mx-auto w-full max-w-[1680px] flex-1 px-3 py-4 sm:px-5 sm:py-6 xl:px-8">
            {children}
          </main>
          <footer className="mx-auto flex w-full max-w-[1680px] flex-col gap-1 border-t border-border px-4 py-3 text-[10px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <span>
              © {new Date().getFullYear()} Gestão360 — Gestão Operacional Multiempresas
            </span>
            <span>
              Dados protegidos · Auditoria ativa · Fuso horário America/Sao_Paulo
            </span>
          </footer>
        </div>
      </div>
    </TooltipProvider>
  );
}
