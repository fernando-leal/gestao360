"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Package, Search, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/lib/constants";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Resultado = {
  grupo: "Empresas" | "Produtos" | "Registros" | "Páginas";
  itens: { titulo: string; descricao?: string; href: string }[];
};

const GRUPO_ICONE = {
  Empresas: Building2,
  Produtos: Package,
  Registros: Wallet,
  Páginas: Search,
};

export function CommandPalette({
  open,
  onOpenChange,
  nav,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nav: NavGroup[];
}) {
  const router = useRouter();
  const [busca, setBusca] = React.useState("");
  const [resultados, setResultados] = React.useState<Resultado[]>([]);
  const [carregando, setCarregando] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setBusca("");
      setResultados([]);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const term = busca.trim();
    if (term.length < 2) {
      setResultados([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCarregando(true);
      try {
        const res = await fetch(`/api/busca?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          setResultados(data.grupos ?? []);
        }
      } catch {
        /* abortado */
      } finally {
        setCarregando(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [busca, open]);

  const atalhos = React.useMemo(
    () =>
      nav.flatMap((g) =>
        g.itens.flatMap((item) =>
          item.children
            ? item.children.map((c) => ({ titulo: c.label, href: c.href, categoria: g.categoria }))
            : item.href
              ? [{ titulo: item.label, href: item.href, categoria: g.categoria }]
              : [],
        ),
      ).slice(0, 8),
    [nav],
  );

  function navegar(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="gap-0 p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Pesquisa global</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar empresas, produtos, lançamentos e páginas..."
            className="h-12 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            autoFocus
          />
          {carregando ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">ESC</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {busca.trim().length < 2 ? (
            <div>
              <p className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Acesso rápido</p>
              <div className="grid gap-0.5 sm:grid-cols-2">
                {atalhos.map((item) => (
                  <button
                    key={item.href}
                    onClick={() => navegar(item.href)}
                    className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-xs transition-colors hover:bg-muted"
                  >
                    <span className="flex size-6 items-center justify-center rounded bg-muted text-muted-foreground">
                      <Search className="size-3" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground">{item.titulo}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">{item.categoria}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : resultados.length === 0 && !carregando ? (
            <div className="px-3 py-10 text-center text-xs text-muted-foreground">
              Nenhum resultado para <strong className="text-foreground">{busca}</strong>.
            </div>
          ) : (
            resultados.map((grupo) => {
              const Icone = GRUPO_ICONE[grupo.grupo] ?? Search;
              return (
                <div key={grupo.grupo} className="mb-2">
                  <p className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{grupo.grupo}</p>
                  <div className="space-y-0.5">
                    {grupo.itens.map((item) => (
                      <button
                        key={`${grupo.grupo}-${item.href}-${item.titulo}`}
                        onClick={() => navegar(item.href)}
                        className={cn("flex w-full items-center gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted")}
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                          <Icone className="size-3" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-foreground">{item.titulo}</span>
                          {item.descricao ? <span className="block truncate text-[10px] text-muted-foreground">{item.descricao}</span> : null}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div className="border-t border-border px-4 py-2 text-[10px] text-muted-foreground">
          Pesquisa respeita as empresas e permissões do seu perfil. Resultados limitados aos módulos autorizados.
        </div>
      </DialogContent>
    </Dialog>
  );
}
