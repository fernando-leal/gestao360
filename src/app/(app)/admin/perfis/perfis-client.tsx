"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Lock, Pencil, Plus, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/controls";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";

export type PerfilLinha = {
  id: number;
  nome: string;
  descricao: string | null;
  sistema: boolean;
  chaves: string[];
  usuarios: number;
};

type Permissao = { chave: string; modulo: string; acao: string; descricao: string };

export function PerfisClient({
  perfis,
  catalogo,
  permissoesUsuario,
  isAdmin,
  podeGerenciar,
}: {
  perfis: PerfilLinha[];
  catalogo: Permissao[];
  permissoesUsuario: string[];
  isAdmin: boolean;
  podeGerenciar: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = React.useState(false);
  const [editando, setEditando] = React.useState<PerfilLinha | null>(null);
  const [nome, setNome] = React.useState("");
  const [descricao, setDescricao] = React.useState("");
  const [selecionadas, setSelecionadas] = React.useState<string[]>([]);
  const [busca, setBusca] = React.useState("");
  const [salvando, setSalvando] = React.useState(false);
  const [excluindo, setExcluindo] = React.useState<PerfilLinha | null>(null);
  const podeEditar = podeGerenciar && editando?.nome !== "Administrador";

  const modulos = React.useMemo(() => {
    const mapa = new Map<string, Permissao[]>();
    for (const p of catalogo) {
      const lista = mapa.get(p.modulo) ?? [];
      lista.push(p);
      mapa.set(p.modulo, lista);
    }
    return [...mapa.entries()];
  }, [catalogo]);

  function abrirNovo() {
    setEditando(null);
    setNome("");
    setDescricao("");
    setSelecionadas([]);
    setBusca("");
    setAberto(true);
  }

  function abrirEdicao(p: PerfilLinha) {
    setEditando(p);
    setNome(p.nome);
    setDescricao(p.descricao ?? "");
    setSelecionadas([...p.chaves]);
    setBusca("");
    setAberto(true);
  }

  function toggle(chave: string) {
    setSelecionadas((s) => (s.includes(chave) ? s.filter((c) => c !== chave) : [...s, chave]));
  }

  function toggleModulo(lista: Permissao[], marcar: boolean) {
    const chaves = lista.filter((p) => !bloqueada(p.chave)).map((p) => p.chave);
    setSelecionadas((s) => (marcar ? [...new Set([...s, ...chaves])] : s.filter((c) => !chaves.includes(c))));
  }

  function bloqueada(chave: string) {
    return !isAdmin && !permissoesUsuario.includes(chave);
  }

  async function salvar(event: React.FormEvent) {
    event.preventDefault();
    if (!nome.trim()) {
      toast.error("Informe o nome do perfil.");
      return;
    }
    setSalvando(true);
    try {
      const res = await fetch(editando ? `/api/perfis/${editando.id}` : "/api/perfis", {
        method: editando ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, descricao: descricao || null, permissaoChaves: selecionadas }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível salvar o perfil.");
        return;
      }
      toast.success(editando ? "Perfil atualizado." : "Perfil criado.");
      setAberto(false);
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!excluindo) return;
    setSalvando(true);
    try {
      const res = await fetch(`/api/perfis/${excluindo.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível excluir o perfil.");
        return;
      }
      toast.success("Perfil excluído.");
      setExcluindo(null);
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  const filtradas = busca.trim()
    ? catalogo.filter((p) => `${p.modulo} ${p.acao} ${p.descricao} ${p.chave}`.toLowerCase().includes(busca.trim().toLowerCase()))
    : catalogo;

  return (
    <>
      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] text-muted-foreground">Perfis padrão do sistema não podem ser excluídos. Perfis com usuários vinculados também não podem ser removidos.</p>
        {podeGerenciar ? <Button size="sm" onClick={abrirNovo}><Plus /> Novo perfil</Button> : <Badge variant="secondary">Somente leitura</Badge>}
      </Card>

      {perfis.length === 0 ? (
        <Card><EmptyState icon={<ShieldCheck />} title="Nenhum perfil cadastrado" description="Crie um perfil para agrupar permissões." /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {perfis.map((p) => (
            <Card key={p.id} className="flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    {p.sistema ? <Lock className="size-3.5 text-muted-foreground" /> : <ShieldCheck className="size-3.5 text-primary" />}
                    {p.nome}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{p.descricao ?? "Sem descrição."}</p>
                </div>
                <Badge variant={p.sistema ? "outline" : "info"}>{p.sistema ? "Padrão" : "Personalizado"}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="gap-1"><Users className="size-2.5" /> {p.usuarios} usuário(s)</Badge>
                <Badge variant="secondary">{p.chaves.length} permissão(ões)</Badge>
              </div>
              <div className="mt-auto flex items-center justify-end gap-1 pt-1">
                {podeGerenciar && p.nome !== "Administrador" ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => abrirEdicao(p)}><Pencil /> Editar</Button>
                    {!p.sistema ? (
                      <Button variant="ghost" size="sm" onClick={() => setExcluindo(p)}><Trash2 /> Excluir</Button>
                    ) : null}
                  </>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => abrirEdicao(p)}>Ver permissões</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> {editando ? `Perfil: ${editando.nome}` : "Novo perfil"}</DialogTitle>
            <DialogDescription>
              {editando?.nome === "Administrador" ? "Perfil protegido com acesso a todas as permissões." : editando?.sistema ? "Perfil padrão: o nome não pode ser alterado." : "Permissões concedidas por este perfil."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome do perfil" required>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} disabled={editando?.sistema || !podeEditar} maxLength={80} required />
              </Field>
              <Field label="Descrição">
                <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} disabled={!podeEditar} rows={2} maxLength={500} placeholder="Objetivo do perfil..." />
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold">{selecionadas.length} permissão(ões) selecionada(s)</p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Filtrar permissões..." className="h-8 w-56 pl-7 text-xs" />
              </div>
            </div>

            <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg border border-border p-3">
              {modulos.map(([modulo, lista]) => {
                const visiveis = lista.filter((p) => filtradas.includes(p));
                if (visiveis.length === 0) return null;
                const marcadas = visiveis.filter((p) => selecionadas.includes(p.chave)).length;
                return (
                  <div key={modulo}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold">{modulo} <span className="text-muted-foreground">({marcadas}/{visiveis.length})</span></p>
                      {podeEditar && <div className="flex gap-1">
                        <button type="button" className="rounded px-1.5 py-0.5 text-[10px] text-primary hover:bg-accent" onClick={() => toggleModulo(visiveis, true)}>Marcar todas</button>
                        <button type="button" className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent" onClick={() => toggleModulo(visiveis, false)}>Limpar</button>
                      </div>}
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {visiveis.map((p) => {
                        const bloq = bloqueada(p.chave);
                        return (
                          <label key={p.chave} className={cn("flex items-start gap-2 rounded p-1.5 text-[11px]", bloq ? "opacity-50" : "hover:bg-muted/50", selecionadas.includes(p.chave) && "bg-primary/5")}>
                            <Checkbox
                              checked={selecionadas.includes(p.chave)}
                              disabled={bloq || !podeEditar}
                              onCheckedChange={() => toggle(p.chave)}
                              className="mt-0.5"
                            />
                            <span>
                              <span className="font-medium">{p.acao}</span>
                              <span className="ml-1 font-mono text-[9px] text-muted-foreground">{p.chave}</span>
                              <span className="block text-[10px] text-muted-foreground">{p.descricao}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {filtradas.length === 0 ? <p className="py-6 text-center text-[11px] text-muted-foreground">Nenhuma permissão encontrada para o filtro.</p> : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAberto(false)} disabled={salvando}>Cancelar</Button>
              {podeEditar ? (
                <Button type="submit" disabled={salvando}>
                  {salvando ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Salvar perfil
                </Button>
              ) : null}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={excluindo !== null} onOpenChange={(open) => { if (!open) setExcluindo(null); }}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Trash2 className="size-4 text-danger" /> Excluir perfil</DialogTitle>
            <DialogDescription>
              O perfil <strong>{excluindo?.nome}</strong> será excluído permanentemente. Esta ação não afeta usuários sem perfil vinculado a este perfil.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExcluindo(null)} disabled={salvando}>Cancelar</Button>
            <Button variant="danger" onClick={excluir} disabled={salvando}>
              {salvando ? <Loader2 className="animate-spin" /> : <Trash2 />} Excluir perfil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
