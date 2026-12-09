"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateTimeBR } from "@/lib/dates";
import type { NavGroup } from "@/lib/constants";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { CommandPalette } from "./command-palette";

type EmpresaOpcao = { id: number; codigo: string; nomeFantasia: string; ativo: boolean };

type Notificacao = {
  id: number;
  tipo: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  lidaEm: string | null;
  criadoEm: string;
};

function iniciais(nome: string) {
  return nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function encontrarTrilha(pathname: string, nav: NavGroup[]) {
  for (const grupo of nav) {
    for (const item of grupo.itens) {
      if (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) {
        return { categoria: grupo.categoria, titulo: item.label };
      }
      if (item.children) {
        const filho = item.children.find((c) => pathname === c.href || pathname.startsWith(`${c.href}/`));
        if (filho) return { categoria: grupo.categoria, titulo: filho.label };
      }
    }
  }
  return { categoria: "", titulo: "" };
}

export function Topbar({
  user,
  empresas,
  empresaSelecionadaId,
  unread,
  nav,
  sistemaNome,
  initialTheme,
}: {
  user: { nome: string; email: string; perfis: string[] };
  empresas: EmpresaOpcao[];
  empresaSelecionadaId: number | null;
  unread: number;
  nav: NavGroup[];
  sistemaNome: string;
  initialTheme: "light" | "dark";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [tema, setTema] = React.useState<"light" | "dark">(initialTheme);
  const [naoLidas, setNaoLidas] = React.useState(unread);
  const [notificacoes, setNotificacoes] = React.useState<Notificacao[]>([]);
  const [carregandoNotif, setCarregandoNotif] = React.useState(false);
  const trilha = encontrarTrilha(pathname, nav);
  const empresaSelecionada = empresas.find((e) => e.id === empresaSelecionadaId);

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    setNaoLidas(unread);
  }, [unread]);

  async function selecionarEmpresa(valor: string) {
    document.cookie = `g360_empresa=${valor}; path=/; max-age=31536000; samesite=lax`;
    toast.success(valor === "all" ? "Visualização consolidada ativada." : "Empresa selecionada.");
    router.refresh();
  }

  function alternarTema() {
    const novo = tema === "dark" ? "light" : "dark";
    setTema(novo);
    document.documentElement.classList.toggle("dark", novo === "dark");
    document.cookie = `g360_tema=${novo}; path=/; max-age=31536000; samesite=lax`;
    fetch("/api/preferencias/tema", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tema: novo }),
    }).catch(() => undefined);
  }

  async function carregarNotificacoes() {
    setCarregandoNotif(true);
    try {
      const res = await fetch("/api/notificacoes?limit=8");
      if (!res.ok) return;
      const data = await res.json();
      setNotificacoes(data.itens ?? []);
      setNaoLidas(data.naoLidas ?? 0);
    } finally {
      setCarregandoNotif(false);
    }
  }

  async function marcarTodas() {
    await fetch("/api/notificacoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ todas: true }),
    });
    setNaoLidas(0);
    setNotificacoes((prev) => prev.map((n) => ({ ...n, lidaEm: n.lidaEm ?? new Date().toISOString() })));
    router.refresh();
  }

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-5">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("g360:menu"))}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Abrir menu"
        >
          <Menu className="size-5" />
        </button>

        <div className="hidden min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground md:flex">
          <span className="font-medium">{sistemaNome}</span>
          {trilha.categoria ? (
            <>
              <span className="text-border">/</span>
              <span>{trilha.categoria}</span>
            </>
          ) : null}
          {trilha.titulo ? (
            <>
              <span className="text-border">/</span>
              <span className="truncate font-medium text-foreground">{trilha.titulo}</span>
            </>
          ) : null}
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-8 w-56 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-left text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/50 xl:flex"
          >
            <Search className="size-3.5" />
            <span className="flex-1">Pesquisar...</span>
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[9px]">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground xl:hidden"
            aria-label="Pesquisar"
          >
            <Search className="size-4" />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex h-8 max-w-[210px] items-center gap-1.5 rounded-lg border border-border bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40"
              >
                <Building2 className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="hidden truncate sm:inline">
                  {empresaSelecionada ? `${empresaSelecionada.codigo} · ${empresaSelecionada.nomeFantasia}` : "Todas as empresas"}
                </span>
                <span className="sm:hidden">{empresaSelecionada ? empresaSelecionada.codigo : "Todas"}</span>
                <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel>Empresa em contexto</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => selecionarEmpresa("all")} className={cn(!empresaSelecionadaId && "bg-accent")}>
                <span className="flex size-6 items-center justify-center rounded bg-muted">
                  <Building2 className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium">Todas as empresas autorizadas</span>
                  <span className="block text-[10px] text-muted-foreground">Visão consolidada</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="max-h-64 overflow-y-auto">
                {empresas.map((empresa) => (
                  <DropdownMenuItem
                    key={empresa.id}
                    onSelect={() => selecionarEmpresa(String(empresa.id))}
                    className={cn(empresaSelecionadaId === empresa.id && "bg-accent", !empresa.ativo && "opacity-60")}
                  >
                    <span className="flex size-6 items-center justify-center rounded bg-muted text-[10px] font-semibold">{empresa.codigo}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{empresa.nomeFantasia}</span>
                      <span className="block text-[10px] text-muted-foreground">
                        Código {empresa.codigo} {empresa.ativo ? "" : "· inativa"}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <button onClick={alternarTema} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Alternar tema">
                {tema === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{tema === "dark" ? "Tema claro" : "Tema escuro"}</TooltipContent>
          </Tooltip>

          <DropdownMenu onOpenChange={(open) => { if (open) carregarNotificacoes(); }}>
            <DropdownMenuTrigger asChild>
              <button type="button" className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Notificações">
                <Bell className="size-4" />
                {naoLidas > 0 ? (
                  <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold leading-4 text-white">
                    {naoLidas > 99 ? "99+" : naoLidas}
                  </span>
                ) : null}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[360px] max-w-[calc(100vw-1.5rem)] p-0">
              <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold">Notificações</p>
                  <p className="text-[10px] text-muted-foreground">{naoLidas} não lida(s)</p>
                </div>
                <button onClick={marcarTodas} className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-accent">
                  <CheckCheck className="size-3" /> Marcar todas
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-1">
                {carregandoNotif ? (
                  <p className="px-3 py-6 text-center text-xs text-muted-foreground">Carregando...</p>
                ) : notificacoes.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-muted-foreground">Nenhuma notificação recente.</p>
                ) : (
                  notificacoes.map((n) => (
                    <Link
                      key={n.id}
                      href={n.link ?? "/notificacoes"}
                      className={cn("block rounded-md px-2.5 py-2 hover:bg-muted", !n.lidaEm && "bg-accent/50")}
                    >
                      <div className="flex items-start gap-2">
                        <span className={cn("mt-1 size-1.5 shrink-0 rounded-full", n.lidaEm ? "bg-transparent" : "bg-primary")} />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-foreground">{n.titulo}</p>
                          <p className="line-clamp-2 text-[10px] leading-snug text-muted-foreground">{n.mensagem}</p>
                          <p className="mt-0.5 text-[9px] text-muted-foreground/80">{formatDateTimeBR(n.criadoEm)}</p>
                        </div>
                      </div>
                    </Link>
                  ))
                )}
              </div>
              <Link href="/notificacoes" className="block border-t border-border px-3 py-2 text-center text-[10px] font-medium text-primary hover:bg-muted">
                Ver central de notificações
              </Link>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex items-center gap-2 rounded-lg p-0.5 pl-1 hover:bg-muted" aria-label="Menu da conta">
                <span className="flex size-8 items-center justify-center rounded-full bg-sidebar text-[11px] font-semibold text-white">{iniciais(user.nome)}</span>
                <ChevronDown className="mr-1 hidden size-3 text-muted-foreground sm:block" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <div className="px-2.5 py-2">
                <p className="truncate text-xs font-semibold text-foreground">{user.nome}</p>
                <p className="truncate text-[10px] text-muted-foreground">{user.email}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {user.perfis.map((p) => (
                    <span key={p} className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/minha-conta"><UserRound className="size-3.5" /> Minha conta</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/minha-conta?aba=seguranca"><ShieldCheck className="size-3.5" /> Segurança e sessões</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/admin/configuracoes"><Settings className="size-3.5" /> Configurações</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={sair} className="text-danger focus:text-danger">
                <LogOut className="size-3.5" /> Encerrar sessão
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nav={nav} />
    </>
  );
}
