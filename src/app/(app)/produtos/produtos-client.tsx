"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, Check, Copy, Loader2, Package, Pencil, Plus, Power, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { UNIDADES } from "@/lib/constants";
import { formatQuantity } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";

export type ProdutoLista = {
  id: number;
  codigoInterno: string;
  codigoExterno: string | null;
  nome: string;
  descricao: string | null;
  categoria: string | null;
  unidade: string;
  casasDecimais: number;
  ativo: boolean;
  empresas: number[];
  conferencias: number;
};

type FormState = {
  codigoInterno: string;
  codigoExterno: string;
  nome: string;
  descricao: string;
  categoria: string;
  unidade: string;
  casasDecimais: string;
  observacoes: string;
  empresas: number[];
};

function formVazio(): FormState {
  return { codigoInterno: "", codigoExterno: "", nome: "", descricao: "", categoria: "", unidade: "UN", casasDecimais: "0", observacoes: "", empresas: [] };
}

export function ProdutosClient({
  produtos,
  empresas,
  podeCriar,
  podeEditar,
  podeInativar,
  buscaInicial,
}: {
  produtos: ProdutoLista[];
  empresas: { id: number; codigo: string; nomeFantasia: string }[];
  podeCriar: boolean;
  podeEditar: boolean;
  podeInativar: boolean;
  buscaInicial: string;
}) {
  const router = useRouter();
  const [busca, setBusca] = React.useState(buscaInicial);
  const [status, setStatus] = React.useState("todos");
  const [modo, setModo] = React.useState<"criar" | "editar" | null>(null);
  const [editando, setEditando] = React.useState<ProdutoLista | null>(null);
  const [form, setForm] = React.useState<FormState>(formVazio);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [processando, setProcessando] = React.useState<number | null>(null);

  const filtrados = React.useMemo(
    () =>
      produtos.filter((p) => {
        if (status === "ativos" && !p.ativo) return false;
        if (status === "inativos" && p.ativo) return false;
        if (busca.trim()) {
          const termo = busca.trim().toLowerCase();
          if (!`${p.codigoInterno} ${p.nome} ${p.categoria ?? ""}`.toLowerCase().includes(termo)) return false;
        }
        return true;
      }),
    [produtos, busca, status],
  );

  function abrirCriar() {
    setModo("criar");
    setEditando(null);
    setForm({ ...formVazio(), empresas: empresas.map((e) => e.id) });
    setErro(null);
  }

  function abrirEditar(produto: ProdutoLista) {
    setModo("editar");
    setEditando(produto);
    setForm({
      codigoInterno: produto.codigoInterno,
      codigoExterno: produto.codigoExterno ?? "",
      nome: produto.nome,
      descricao: produto.descricao ?? "",
      categoria: produto.categoria ?? "",
      unidade: produto.unidade,
      casasDecimais: String(produto.casasDecimais),
      observacoes: "",
      empresas: produto.empresas,
    });
    setErro(null);
  }

  function alternarEmpresa(id: number) {
    setForm((prev) => ({
      ...prev,
      empresas: prev.empresas.includes(id) ? prev.empresas.filter((e) => e !== id) : [...prev.empresas, id],
    }));
  }

  async function salvar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const payload = {
        codigoInterno: form.codigoInterno,
        codigoExterno: form.codigoExterno || null,
        nome: form.nome,
        descricao: form.descricao || null,
        categoria: form.categoria || null,
        unidade: form.unidade,
        casasDecimais: Number(form.casasDecimais),
        observacoes: form.observacoes || null,
      };
      const res = await fetch(modo === "criar" ? "/api/produtos" : `/api/produtos/${editando!.id}`, {
        method: modo === "criar" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível salvar o produto.");
        return;
      }
      const produtoId: number = data.produto.id;
      const vinc = await fetch(`/api/produtos/${produtoId}/vincular`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaIds: form.empresas }),
      });
      if (!vinc.ok) {
        const vd = await vinc.json().catch(() => ({}));
        toast.warning(`Produto salvo, mas as empresas não foram vinculadas: ${vd.erro ?? "erro"}`);
      } else {
        toast.success(modo === "criar" ? "Produto cadastrado." : "Produto atualizado.");
      }
      setModo(null);
      router.refresh();
    } catch {
      setErro("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatus(produto: ProdutoLista) {
    setProcessando(produto.id);
    try {
      const res = await fetch(`/api/produtos/${produto.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !produto.ativo }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.erro ?? "Não foi possível alterar o status.");
        return;
      }
      toast.success(produto.ativo ? "Produto inativado." : "Produto reativado.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setProcessando(null);
    }
  }

  async function replicarTodas(produto: ProdutoLista) {
    setProcessando(produto.id);
    try {
      const res = await fetch(`/api/produtos/${produto.id}/vincular`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaIds: empresas.map((e) => e.id) }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.erro ?? "Não foi possível replicar.");
        return;
      }
      toast.success("Produto replicado para todas as empresas autorizadas.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setProcessando(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar por código, nome ou categoria..." className="h-8 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-32 text-xs">
            <option value="todos">Todos</option>
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
          </Select>
          <span className="text-[11px] text-muted-foreground">{filtrados.length} de {produtos.length} produto(s)</span>
        </div>
        {podeCriar ? <Button size="sm" onClick={abrirCriar}><Plus /> Novo produto</Button> : null}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Produto</th>
                <th className="px-3 py-2 text-left font-semibold">Código</th>
                <th className="px-3 py-2 text-left font-semibold">Categoria</th>
                <th className="px-3 py-2 text-center font-semibold">Unidade</th>
                <th className="px-3 py-2 text-center font-semibold">Casas</th>
                <th className="px-3 py-2 text-center font-semibold">Empresas</th>
                <th className="px-3 py-2 text-right font-semibold">Conferências</th>
                <th className="px-3 py-2 text-left font-semibold">Status</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState icon={<Package />} title="Nenhum produto encontrado" description="Cadastre produtos ou ajuste os filtros." action={podeCriar ? <Button size="sm" onClick={abrirCriar}><Plus /> Cadastrar produto</Button> : undefined} />
                  </td>
                </tr>
              ) : (
                filtrados.map((produto) => (
                  <tr key={produto.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <Link href={`/produtos/${produto.id}`} className="font-medium hover:text-primary">{produto.nome}</Link>
                      {produto.descricao ? <p className="truncate text-[10px] text-muted-foreground">{produto.descricao}</p> : null}
                    </td>
                    <td className="px-3 py-2 tabular">{produto.codigoInterno}{produto.codigoExterno ? <span className="text-muted-foreground"> / {produto.codigoExterno}</span> : null}</td>
                    <td className="px-3 py-2">{produto.categoria ?? "—"}</td>
                    <td className="px-3 py-2 text-center"><Badge variant="outline">{produto.unidade}</Badge></td>
                    <td className="px-3 py-2 text-center tabular">{produto.casasDecimais}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge variant={produto.empresas.length > 0 ? "info" : "warning"} className="gap-1">
                        <Boxes className="size-3" /> {produto.empresas.length}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{formatQuantity(produto.conferencias, 0)}</td>
                    <td className="px-3 py-2"><Badge variant={produto.ativo ? "success" : "secondary"}>{produto.ativo ? "Ativo" : "Inativo"}</Badge></td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        {podeEditar ? (
                          <>
                            <Button variant="ghost" size="iconSm" onClick={() => abrirEditar(produto)} title="Editar"><Pencil /></Button>
                            <Button variant="ghost" size="iconSm" onClick={() => replicarTodas(produto)} disabled={processando === produto.id} title="Replicar para todas as empresas"><Copy /></Button>
                          </>
                        ) : null}
                        {podeInativar ? (
                          <Button variant="ghost" size="iconSm" onClick={() => alternarStatus(produto)} disabled={processando === produto.id} title={produto.ativo ? "Inativar" : "Reativar"} className={produto.ativo ? "text-danger" : "text-success"}>
                            {processando === produto.id ? <Loader2 className="animate-spin" /> : <Power />}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={modo !== null} onOpenChange={(open) => !open && setModo(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{modo === "criar" ? "Novo produto" : "Editar produto"}</DialogTitle>
            <DialogDescription>Defina a unidade e as casas decimais para que os cálculos de estoque respeitem a medida correta.</DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Código interno" required><Input value={form.codigoInterno} onChange={(e) => setForm({ ...form, codigoInterno: e.target.value })} required maxLength={40} /></Field>
              <Field label="Código externo"><Input value={form.codigoExterno} onChange={(e) => setForm({ ...form, codigoExterno: e.target.value })} maxLength={60} /></Field>
              <Field label="Nome" required className="sm:col-span-2"><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required maxLength={160} /></Field>
              <Field label="Categoria"><Input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} maxLength={80} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Unidade" required>
                  <Select value={form.unidade} onChange={(e) => setForm({ ...form, unidade: e.target.value })}>
                    {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                  </Select>
                </Field>
                <Field label="Casas decimais" required>
                  <Select value={form.casasDecimais} onChange={(e) => setForm({ ...form, casasDecimais: e.target.value })}>
                    {[0, 1, 2, 3].map((c) => <option key={c} value={String(c)}>{c}</option>)}
                  </Select>
                </Field>
              </div>
            </div>
            <Field label="Descrição"><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} maxLength={500} /></Field>
            <Field label="Observações"><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} maxLength={1000} /></Field>

            <Field label="Empresas em que o produto é controlado" hint="Somente empresas marcadas aparecerão nas conferências de estoque.">
              <div className="grid max-h-44 gap-1.5 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2">
                {empresas.map((empresa) => (
                  <label key={empresa.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-[11px] hover:bg-muted">
                    <Checkbox checked={form.empresas.includes(empresa.id)} onCheckedChange={() => alternarEmpresa(empresa.id)} />
                    <span className="truncate">{empresa.codigo} · {empresa.nomeFantasia}</span>
                  </label>
                ))}
              </div>
            </Field>

            {erro ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{erro}</div> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModo(null)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>{salvando ? <Loader2 className="animate-spin" /> : <Check />} {modo === "criar" ? "Cadastrar" : "Salvar"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
