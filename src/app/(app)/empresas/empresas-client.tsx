"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Power,
  Search,
  Store,
  Wallet,
  Boxes,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateBR } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/empty-state";

export type EmpresaLista = {
  id: number;
  codigo: string;
  nomeFantasia: string;
  razaoSocial: string | null;
  cnpj: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  cidade: string | null;
  estado: string | null;
  responsavelNome: string | null;
  responsavelContato: string | null;
  dataInicio: string | null;
  observacoes: string | null;
  modulos: { caixa: boolean; estoque: boolean };
  calendarioId: number | null;
  empresaPaiId: number | null;
  ativo: boolean;
  caixaCount: number;
  estoqueCount: number;
  abertas: number;
};

type FormState = {
  codigo: string;
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string;
  telefone: string;
  email: string;
  endereco: string;
  cidade: string;
  estado: string;
  responsavelNome: string;
  responsavelContato: string;
  dataInicio: string;
  observacoes: string;
  caixa: boolean;
  estoque: boolean;
  calendarioId: string;
  empresaPaiId: string;
};

function formVazio(): FormState {
  return {
    codigo: "",
    nomeFantasia: "",
    razaoSocial: "",
    cnpj: "",
    telefone: "",
    email: "",
    endereco: "",
    cidade: "",
    estado: "",
    responsavelNome: "",
    responsavelContato: "",
    dataInicio: "",
    observacoes: "",
    caixa: true,
    estoque: true,
    calendarioId: "",
    empresaPaiId: "",
  };
}

function formDeEmpresa(empresa: EmpresaLista): FormState {
  return {
    codigo: empresa.codigo,
    nomeFantasia: empresa.nomeFantasia,
    razaoSocial: empresa.razaoSocial ?? "",
    cnpj: empresa.cnpj ?? "",
    telefone: empresa.telefone ?? "",
    email: empresa.email ?? "",
    endereco: empresa.endereco ?? "",
    cidade: empresa.cidade ?? "",
    estado: empresa.estado ?? "",
    responsavelNome: empresa.responsavelNome ?? "",
    responsavelContato: empresa.responsavelContato ?? "",
    dataInicio: empresa.dataInicio ?? "",
    observacoes: empresa.observacoes ?? "",
    caixa: empresa.modulos.caixa,
    estoque: empresa.modulos.estoque,
    calendarioId: empresa.calendarioId ? String(empresa.calendarioId) : "",
    empresaPaiId: empresa.empresaPaiId ? String(empresa.empresaPaiId) : "",
  };
}

export function EmpresasClient({
  empresas,
  calendarios,
  podeCriar,
  podeEditar,
  podeInativar,
}: {
  empresas: EmpresaLista[];
  calendarios: { id: number; nome: string }[];
  podeCriar: boolean;
  podeEditar: boolean;
  podeInativar: boolean;
}) {
  const router = useRouter();
  const [busca, setBusca] = React.useState("");
  const [status, setStatus] = React.useState("todas");
  const [modo, setModo] = React.useState<"criar" | "editar" | null>(null);
  const [editando, setEditando] = React.useState<EmpresaLista | null>(null);
  const [form, setForm] = React.useState<FormState>(formVazio);
  const [erro, setErro] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const [alterandoStatus, setAlterandoStatus] = React.useState<number | null>(null);

  const matrizes = empresas.filter((e) => !e.empresaPaiId);

  const filtradas = React.useMemo(() => {
    return empresas.filter((empresa) => {
      if (status === "ativas" && !empresa.ativo) return false;
      if (status === "inativas" && empresa.ativo) return false;
      if (busca.trim()) {
        const termo = busca.trim().toLowerCase();
        const alvo = `${empresa.codigo} ${empresa.nomeFantasia} ${empresa.cidade ?? ""} ${empresa.responsavelNome ?? ""}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });
  }, [empresas, busca, status]);

  function abrirCriar() {
    setModo("criar");
    setEditando(null);
    setForm(formVazio());
    setErro(null);
  }

  function abrirEditar(empresa: EmpresaLista) {
    setModo("editar");
    setEditando(empresa);
    setForm(formDeEmpresa(empresa));
    setErro(null);
  }

  function atualizar<K extends keyof FormState>(chave: K, valor: FormState[K]) {
    setForm((prev) => ({ ...prev, [chave]: valor }));
  }

  async function salvar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    if (!form.caixa && !form.estoque) {
      setErro("Habilite ao menos um módulo (livro caixa ou estoque).");
      return;
    }
    setSalvando(true);
    try {
      const payload = {
        codigo: form.codigo,
        nomeFantasia: form.nomeFantasia,
        razaoSocial: form.razaoSocial || null,
        cnpj: form.cnpj || null,
        telefone: form.telefone || null,
        email: form.email || null,
        endereco: form.endereco || null,
        cidade: form.cidade || null,
        estado: form.estado || null,
        responsavelNome: form.responsavelNome || null,
        responsavelContato: form.responsavelContato || null,
        dataInicio: form.dataInicio || null,
        observacoes: form.observacoes || null,
        modulos: { caixa: form.caixa, estoque: form.estoque },
        calendarioId: form.calendarioId ? Number(form.calendarioId) : null,
        empresaPaiId: form.empresaPaiId ? Number(form.empresaPaiId) : null,
      };
      const res = await fetch(modo === "criar" ? "/api/empresas" : `/api/empresas/${editando!.id}`, {
        method: modo === "criar" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível salvar a empresa.");
        return;
      }
      toast.success(modo === "criar" ? "Empresa cadastrada com sucesso." : "Empresa atualizada.");
      setModo(null);
      router.refresh();
    } catch {
      setErro("Falha de conexão ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatus(empresa: EmpresaLista) {
    if (!podeInativar) return;
    setAlterandoStatus(empresa.id);
    try {
      const res = await fetch(`/api/empresas/${empresa.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !empresa.ativo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.erro ?? "Não foi possível alterar o status.");
        return;
      }
      toast.success(empresa.ativo ? "Empresa inativada." : "Empresa reativada.");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setAlterandoStatus(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar por código, nome, cidade..." className="h-8 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-36 text-xs">
            <option value="todas">Todas</option>
            <option value="ativas">Ativas</option>
            <option value="inativas">Inativas</option>
          </Select>
          <span className="text-[11px] text-muted-foreground">{filtradas.length} de {empresas.length} empresa(s)</span>
        </div>
        {podeCriar ? (
          <Button size="sm" onClick={abrirCriar}>
            <Plus /> Nova empresa
          </Button>
        ) : null}
      </div>

      {filtradas.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 />}
            title="Nenhuma empresa encontrada"
            description="Ajuste os filtros ou cadastre uma nova empresa ou loja."
            action={podeCriar ? <Button size="sm" onClick={abrirCriar}><Plus /> Cadastrar empresa</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtradas.map((empresa) => {
            const mae = empresa.empresaPaiId ? empresas.find((e) => e.id === empresa.empresaPaiId) : null;
            return (
              <Card key={empresa.id} className={cn("flex flex-col gap-3 p-4", !empresa.ativo && "opacity-75")}>
                <div className="flex items-start gap-3">
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold", empresa.empresaPaiId ? "bg-info-soft text-info" : "bg-sidebar text-white")}>
                    {empresa.empresaPaiId ? <Store className="size-4" /> : empresa.codigo.slice(0, 3)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Link href={`/empresas/${empresa.id}`} className="truncate text-sm font-semibold text-foreground hover:text-primary">
                        {empresa.nomeFantasia}
                      </Link>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Código {empresa.codigo} {mae ? `· Loja de ${mae.nomeFantasia}` : empresa.empresaPaiId ? "" : "· Matriz"}
                    </p>
                    {empresa.cidade ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                        <MapPin className="size-2.5" /> {empresa.cidade}{empresa.estado ? `/${empresa.estado}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant={empresa.ativo ? "success" : "secondary"}>{empresa.ativo ? "Ativa" : "Inativa"}</Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {empresa.modulos.caixa ? <Badge variant="outline" className="gap-1"><Wallet className="size-3" /> Caixa</Badge> : null}
                  {empresa.modulos.estoque ? <Badge variant="outline" className="gap-1"><Boxes className="size-3" /> Estoque</Badge> : null}
                  {empresa.abertas > 0 ? <Badge variant="warning">{empresa.abertas} divergência(s)</Badge> : null}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-2 text-[10px]">
                  <div>
                    <p className="text-muted-foreground">Lançamentos caixa</p>
                    <p className="text-sm font-semibold tabular">{empresa.caixaCount}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Conferências estoque</p>
                    <p className="text-sm font-semibold tabular">{empresa.estoqueCount}</p>
                  </div>
                </div>

                {empresa.responsavelNome ? (
                  <p className="text-[10px] text-muted-foreground">Responsável: <span className="text-foreground">{empresa.responsavelNome}</span>{empresa.dataInicio ? ` · desde ${formatDateBR(empresa.dataInicio)}` : ""}</p>
                ) : null}

                <div className="mt-auto flex items-center justify-between border-t border-border pt-2">
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/empresas/${empresa.id}`}>Abrir</Link>
                  </Button>
                  <div className="flex items-center gap-1">
                    {podeEditar ? (
                      <Button variant="ghost" size="iconSm" onClick={() => abrirEditar(empresa)} title="Editar empresa">
                        <Pencil />
                      </Button>
                    ) : null}
                    {podeInativar ? (
                      <Button
                        variant="ghost"
                        size="iconSm"
                        onClick={() => alternarStatus(empresa)}
                        disabled={alterandoStatus === empresa.id}
                        title={empresa.ativo ? "Inativar empresa" : "Reativar empresa"}
                        className={empresa.ativo ? "text-danger" : "text-success"}
                      >
                        {alterandoStatus === empresa.id ? <Loader2 className="animate-spin" /> : <Power />}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={modo !== null} onOpenChange={(open) => !open && setModo(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{modo === "criar" ? "Nova empresa" : "Editar empresa"}</DialogTitle>
            <DialogDescription>
              {modo === "criar"
                ? "Cadastre uma matriz ou loja. O código é único e não precisa ser sequencial."
                : "Atualize as informações cadastrais. Alterações são registradas em auditoria."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Código" required>
                <Input value={form.codigo} onChange={(e) => atualizar("codigo", e.target.value)} placeholder="Ex.: 1, 12, LOJA-CENTRO" required maxLength={20} />
              </Field>
              <Field label="Nome fantasia" required>
                <Input value={form.nomeFantasia} onChange={(e) => atualizar("nomeFantasia", e.target.value)} placeholder="Ex.: Loja Centro" required maxLength={120} />
              </Field>
              <Field label="Razão social">
                <Input value={form.razaoSocial} onChange={(e) => atualizar("razaoSocial", e.target.value)} maxLength={160} />
              </Field>
              <Field label="CNPJ">
                <Input value={form.cnpj} onChange={(e) => atualizar("cnpj", e.target.value)} placeholder="00.000.000/0000-00" maxLength={20} />
              </Field>
              <Field label="Telefone">
                <Input value={form.telefone} onChange={(e) => atualizar("telefone", e.target.value)} maxLength={30} />
              </Field>
              <Field label="E-mail">
                <Input type="email" value={form.email} onChange={(e) => atualizar("email", e.target.value)} maxLength={160} />
              </Field>
              <Field label="Cidade">
                <Input value={form.cidade} onChange={(e) => atualizar("cidade", e.target.value)} maxLength={80} />
              </Field>
              <Field label="UF">
                <Input value={form.estado} onChange={(e) => atualizar("estado", e.target.value.toUpperCase())} maxLength={2} placeholder="SP" />
              </Field>
              <Field label="Responsável">
                <Input value={form.responsavelNome} onChange={(e) => atualizar("responsavelNome", e.target.value)} maxLength={120} />
              </Field>
              <Field label="Contato do responsável">
                <Input value={form.responsavelContato} onChange={(e) => atualizar("responsavelContato", e.target.value)} maxLength={60} />
              </Field>
              <Field label="Início da operação">
                <Input type="date" value={form.dataInicio} onChange={(e) => atualizar("dataInicio", e.target.value)} />
              </Field>
              <Field label="Empresa matriz">
                <Select value={form.empresaPaiId} onChange={(e) => atualizar("empresaPaiId", e.target.value)}>
                  <option value="">Esta empresa é matriz</option>
                  {matrizes.filter((m) => m.id !== editando?.id).map((m) => (
                    <option key={m.id} value={String(m.id)}>{m.codigo} · {m.nomeFantasia}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Calendário operacional">
                <Select value={form.calendarioId} onChange={(e) => atualizar("calendarioId", e.target.value)}>
                  <option value="">Usar calendário padrão</option>
                  {calendarios.map((c) => (
                    <option key={c.id} value={String(c.id)}>{c.nome}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Endereço">
              <Input value={form.endereco} onChange={(e) => atualizar("endereco", e.target.value)} maxLength={200} />
            </Field>

            <Field label="Módulos habilitados" hint="Empresas sem estoque podem operar apenas o livro caixa.">
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={form.caixa} onCheckedChange={(v) => atualizar("caixa", v)} /> Livro caixa
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={form.estoque} onCheckedChange={(v) => atualizar("estoque", v)} /> Estoque
                </label>
              </div>
            </Field>

            <Field label="Observações">
              <Textarea value={form.observacoes} onChange={(e) => atualizar("observacoes", e.target.value)} placeholder="Informações complementares..." maxLength={2000} />
            </Field>

            {erro ? <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{erro}</div> : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModo(null)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>
                {salvando ? <Loader2 className="animate-spin" /> : <Check />}
                {modo === "criar" ? "Cadastrar empresa" : "Salvar alterações"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
