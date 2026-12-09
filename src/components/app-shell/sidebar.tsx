"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup, NavItem } from "@/lib/constants";
import { ICONES } from "./icons";
import { Logo } from "@/components/brand";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

function itemPermitidoAtivo(pathname: string, item: NavItem) {
  if (item.href) return pathname === item.href || pathname.startsWith(`${item.href}/`);
  return item.children?.some((c) => pathname === c.href || pathname.startsWith(`${c.href}/`)) ?? false;
}

export function Sidebar({
  nav,
  systemName,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapsed,
  demo,
  rodape,
}: {
  nav: NavGroup[];
  systemName: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  demo: boolean;
  rodape?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [abertos, setAbertos] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setAbertos((prev) => {
      const next = { ...prev };
      for (const grupo of nav) {
        for (const item of grupo.itens) {
          if (item.children && itemPermitidoAtivo(pathname, item)) next[item.label] = true;
        }
      }
      return next;
    });
  }, [pathname, nav]);

  return (
    <TooltipProvider delayDuration={100}>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[1px] lg:hidden" onClick={onCloseMobile} aria-hidden />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0",
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full",
          collapsed ? "lg:w-[76px]" : "lg:w-[264px]",
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center border-b border-sidebar-border px-4", collapsed && "lg:justify-center lg:px-2")}>
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2" onClick={onCloseMobile}>
            {collapsed ? <Logo compact /> : <Logo dark />}
            {!collapsed ? <span className="sr-only">{systemName}</span> : null}
          </Link>
          <button
            onClick={onCloseMobile}
            className="ml-auto rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 py-4" aria-label="Menu principal">
          {nav.map((grupo) => (
            <div key={grupo.categoria} className="mb-5 last:mb-2">
              {!collapsed ? (
                <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{grupo.categoria}</p>
              ) : (
                <div className="mx-2 mb-2 h-px bg-sidebar-border" />
              )}
              <ul className="space-y-0.5">
                {grupo.itens.map((item) => {
                  const Icone = ICONES[item.icon] ?? ICONES.LayoutDashboard;
                  const ativo = itemPermitidoAtivo(pathname, item);
                  const temFilhos = !!item.children?.length;
                  const aberto = abertos[item.label] ?? false;
                  const link = (
                    <div
                      className={cn(
                        "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors",
                        ativo
                          ? "bg-sidebar-active text-white"
                          : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
                        collapsed && "lg:justify-center lg:px-0",
                      )}
                    >
                      {ativo ? <span className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-primary" /> : null}
                      <Icone className={cn("size-4 shrink-0", ativo ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300")} />
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      {!collapsed && temFilhos ? (
                        <ChevronDown className={cn("ml-auto size-3.5 text-slate-500 transition-transform", aberto && "rotate-180")} />
                      ) : null}
                      {!collapsed && item.label === "Notificações" ? null : null}
                    </div>
                  );

                  if (temFilhos) {
                    const primeiro = item.children![0]?.href ?? "/dashboard";
                    return (
                      <li key={item.label}>
                        {collapsed ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Link href={primeiro} onClick={onCloseMobile} aria-label={item.label}>
                                {link}
                              </Link>
                            </TooltipTrigger>
                            <TooltipContent side="right">{item.label}</TooltipContent>
                          </Tooltip>
                        ) : (
                          <button
                            type="button"
                            className="w-full text-left"
                            onClick={() => setAbertos((prev) => ({ ...prev, [item.label]: !aberto }))}
                            aria-expanded={aberto}
                          >
                            {link}
                          </button>
                        )}
                        {!collapsed && aberto ? (
                          <ul className="ml-[19px] mt-1 space-y-0.5 border-l border-sidebar-border pl-2.5">
                            {item.children!.map((filho) => {
                              const filhoAtivo = pathname === filho.href || pathname.startsWith(`${filho.href}/`);
                              return (
                                <li key={filho.href}>
                                  <Link
                                    href={filho.href}
                                    onClick={onCloseMobile}
                                    className={cn(
                                      "flex h-8 items-center rounded-md px-2 text-[12px] transition-colors",
                                      filhoAtivo ? "bg-white/5 font-medium text-blue-300" : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
                                    )}
                                  >
                                    {filho.label}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </li>
                    );
                  }

                  return (
                    <li key={item.label}>
                      {collapsed ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Link href={item.href!} onClick={onCloseMobile} aria-label={item.label}>
                              {link}
                            </Link>
                          </TooltipTrigger>
                          <TooltipContent side="right">{item.label}</TooltipContent>
                        </Tooltip>
                      ) : (
                        <Link href={item.href!} onClick={onCloseMobile}>
                          {link}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-sidebar-border p-3">
          {demo && !collapsed ? (
            <div className="mb-2 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-1.5 text-[10px] font-medium text-amber-300">
              Ambiente de demonstração
            </div>
          ) : null}
          {rodape}
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="mt-1 hidden w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-200 lg:flex"
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? <PanelLeftOpen className="mx-auto size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed ? <span>Recolher menu</span> : null}
          </button>
        </div>
      </aside>
    </TooltipProvider>
  );
}
