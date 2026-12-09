"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  UserCog,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDateTimeBR } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/empty-state";

export type UsuarioLinha = {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  ativo: boolean;
  todasEmpresas: boolean;
  temSenha: boolean;
  convitePendente: boolean;
  ultimoAcessoEm: string | null;
  criadoEm: string;
  perfis: { id: number; nome: string }[];
  empresas: { id: number; codigo: string; nome: string }[];
};

export type PerfilOpcao = { id: number; nome: string; descricao: string | null };
export type EmpresaOpcao = { id: number; codigo: string; nomeFantasia: string; ativo: boolean };

type Formulario = {
  nome: string;
  email: string;
  telefone: string;
  ativo: boolean;
  todasEmpresas: boolean;
  perfilIds: number[];
  empresaIds: number[];
};

const FORM_VAZIO: Formulario = {
  nome: "",
  email: "",
  telefone: "",
  ativo: true,
  todasEmpresas: false,
  perfilIds: [],
  empresaIds: [],
};

export function UsuariosClient({
  linhas,
  perfis,
  empresas,
  usuarioAtualId,
  podeGerenciar,
}: {
  linhas: UsuarioLinha[];
  perfis: PerfilOpcao[];
  empresas: EmpresaOpcao[];
  usuarioAtualId: number;
  podeGerenciar: boolean;
}) {
  const router = useRouter();
  const [editando, setEditando] = React.useState<UsuarioLinha | null>(null);
  const [criando, setCriando] = React.useState(false);
  const [form, setForm] = React.useState<Formulario>(FORM_VAZIO);
  const [salvando, setSalvando] = React.useState(false);
  const [processando, setProcessando] = React.useState<number | null>(null);
  const [senhaUsuario, setSenhaUsuario] = React.useState<UsuarioLinha | null>(null);
  const [senha, setSenha] = React.useState("");
  const [linkGerado, setLinkGerado] = React.useState<{ titulo: string; link: string } | null>(null);
  const [filtro, setFiltro] = React.useState("");
  const [statusFiltro, setStatusFiltro] = React.useState<"todos" | "ativos" | "inativos">("todos");

  const aberto = criando || editando !== null;

  function abrirNovo() {
    setForm(FORM_VAZIO);
    setCriando(true);
    setEditando(null);
  }

  function abrirEdicao(u: UsuarioLinha) {
    setForm({
      nome: u.nome,
      email: u.email,
      telefone: u.telefone ?? "",
      ativo: u.ativo,
      todasEmpresas: u.todasEmpresas,
      perfilIds: u.perfis.map((p) => p.id),
      empresaIds: u.empresas.map((e) => e.id),
    });
    setCriando(false);
    setEditando(u);
  }

  function fechar() {
    setCriando(false);
    setEditando(null);
  }

  function togglePerfil(id: number) {
    setForm((f) => ({ ...f, perfilIds: f.perfilIds.includes(id) ? f.perfilIds.filter((x) => x !== id) : [...f.perfilIds, id] }));
  }
  function toggleEmpresa(id: number) {
    setForm((f) => ({ ...f, empresaIds: f.empresaIds.includes(id) ? f.empresaIds.filter((x) => x !== id) : [...f.empresaIds, id] }));
  }

  async function salvar(event: React.FormEvent) {
    event.preventDefault();
    if (!form.nome.trim() || !form.email.trim()) {
      toast.error("Informe nome e e-mail.");
      return;
    }
    setSalvando(true);
    try {
      const url = editando ? `/api/usuarios/${editando.id}` : "/api/usuarios";
      const method = editando ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: form.nome,
          email: form.email,
          telefone: form.telefone || null,
          ativo: form.ativo,
          todasEmpresas: form.todasEmpresas,
          perfilIds: form.perfilIds,
          empresaIds: form.empresaIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível salvar o usuário.");
        return;
      }
      toast.success(editando ? "Usuário atualizado." : "Usuário criado.");
      if (!editando && json.linkConvite) {
        setLinkGerado({ titulo: "Convite de ativação", link: json.linkConvite });
      } else if (!editando && json.conviteEnviado) {
        toast.success("Convite enviado por e-mail.");
      }
      fechar();
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  async function acao(u: UsuarioLinha, tipo: "reenviar_convite" | "gerar_link_redefinicao") {
    setProcessando(u.id);
    try {
      const res = await fetch(`/api/usuarios/${u.id}/acoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: tipo }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível concluir a ação.");
        return;
      }
      if (json.linkConvite || json.link) {
        setLinkGerado({
          titulo: tipo === "reenviar_convite" ? "Convite de ativação" : "Link de redefinição de senha",
          link: json.linkConvite ?? json.link,
        });
      } else if (json.conviteEnviado || json.enviado) {
        toast.success("E-mail enviado.");
      } else {
        toast.success("Ação concluída. Verifique as configurações de e-mail do sistema.");
      }
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setProcessando(null);
    }
  }

  async function definirSenha() {
    if (!senhaUsuario) return;
    if (senha.length < 8) {
      toast.error("A senha deve ter ao menos 8 caracteres.");
      return;
    }
    setSalvando(true);
    try {
      const res = await fetch(`/api/usuarios/${senhaUsuario.id}/acoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "definir_senha", senha }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível definir a senha.");
        return;
      }
      toast.success("Senha temporária definida. As sessões do usuário foram encerradas.");
      setSenhaUsuario(null);
      setSenha("");
      router.refresh();
    } catch {
      toast.error("Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  }

  const filtradas = linhas.filter((l) => {
    if (statusFiltro === "ativos" && !l.ativo) return false;
    if (statusFiltro === "inativos" && l.ativo) return false;
    const termo = filtro.trim().toLowerCase();
    if (!termo) return true;
    return l.nome.toLowerCase().includes(termo) || l.email.toLowerCase().includes(termo) || l.perfis.some((p) => p.nome.toLowerCase().includes(termo));
  });

  return (
    <>
      <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar por nome, e-mail ou perfil..." className="h-8 w-64 text-xs" />
          <div className="flex gap-1">
            {(["todos", "ativos", "inativos"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFiltro(s)}
                className={cn("rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors", statusFiltro === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        {podeGerenciar ? (
          <Button size="sm" onClick={abrirNovo}><UserPlus /> Novo usuário</Button>
        ) : (
          <Badge variant="secondary">Somente leitura</Badge>
        )}
      </Card>

      {filtradas.length === 0 ? (
        <Card>
          <EmptyState icon={<UserCog />} title="Nenhum usuário encontrado" description="Ajuste a busca ou cadastre um novo usuário." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-xs">
              <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Usuário</th>
                  <th className="px-3 py-2 text-left font-semibold">Perfis</th>
                  <th className="px-3 py-2 text-left font-semibold">Empresas</th>
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="px-3 py-2 text-left font-semibold">Último acesso</th>
                  <th className="px-3 py-2 text-right font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((u) => (
                  <tr key={u.id} className="border-t border-border/60 hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                          {u.nome.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium">{u.nome} {u.id === usuarioAtualId ? <span className="text-[10px] font-normal text-muted-foreground">(você)</span> : null}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{u.email}{u.telefone ? ` · ${u.telefone}` : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {u.perfis.length === 0 ? <span className="text-muted-foreground">—</span> : u.perfis.map((p) => <Badge key={p.id} variant="outline" className="text-[9px]"><ShieldCheck className="size-2.5" /> {p.nome}</Badge>)}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {u.todasEmpresas ? (
                        <Badge variant="info" className="text-[9px]"><Building2 className="size-2.5" /> Todas</Badge>
                      ) : u.empresas.length === 0 ? (
                        <span className="text-muted-foreground">Nenhuma</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {u.empresas.slice(0, 3).map((e) => <Badge key={e.id} variant="secondary" className="text-[9px]">{e.codigo}</Badge>)}
                          {u.empresas.length > 3 ? <Badge variant="secondary" className="text-[9px]">+{u.empresas.length - 3}</Badge> : null}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={u.ativo ? "success" : "secondary"}>{u.ativo ? "Ativo" : "Inativo"}</Badge>
                        {!u.temSenha && u.convitePendente ? <Badge variant="warning" className="text-[9px]">Convite pendente</Badge> : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap tabular text-[11px] text-muted-foreground">{u.ultimoAcessoEm ? formatDateTimeBR(u.ultimoAcessoEm) : "Nunca acessou"}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end">
                        {podeGerenciar ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="iconSm" title="Ações">
                                {processando === u.id ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              <DropdownMenuLabel>{u.nome}</DropdownMenuLabel>
                              <DropdownMenuItem onSelect={() => abrirEdicao(u)}><Pencil /> Editar usuário</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => acao(u, "reenviar_convite")}><Send /> Reenviar convite</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => acao(u, "gerar_link_redefinicao")}><Mail /> Enviar link de redefinição</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => { setSenhaUsuario(u); setSenha(""); }}><KeyRound /> Definir senha temporária</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => abrirEdicao(u)}>Ver detalhes</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={aberto} onOpenChange={(open) => { if (!open) fechar(); }}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editando ? <Pencil className="size-4 text-primary" /> : <UserPlus className="size-4 text-primary" />}
              {editando ? `Editar ${editando.nome}` : "Novo usuário"}
            </DialogTitle>
            <DialogDescription>
              {editando ? "Atualize dados, perfis e empresas vinculadas." : "O usuário receberá um convite por e-mail para definir a própria senha."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome completo" required>
                <Input value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} maxLength={120} required />
              </Field>
              <Field label="E-mail" required>
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} maxLength={160} required />
              </Field>
              <Field label="Telefone">
                <Input value={form.telefone} onChange={(e) => setForm((f) => ({ ...f, telefone: e.target.value }))} maxLength={40} />
              </Field>
              <div className="flex flex-col justify-end gap-3 pb-1">
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={form.ativo} onCheckedChange={(v: boolean) => setForm((f) => ({ ...f, ativo: v }))} />
                  Usuário ativo
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={form.todasEmpresas} onCheckedChange={(v: boolean) => setForm((f) => ({ ...f, todasEmpresas: v }))} />
                  Acesso a todas as empresas
                </label>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold">Perfis de acesso</p>
              <div className="grid max-h-44 gap-1.5 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2">
                {perfis.map((p) => (
                  <label key={p.id} className="flex items-start gap-2 rounded p-1.5 text-[11px] hover:bg-muted/50">
                    <Checkbox checked={form.perfilIds.includes(p.id)} onCheckedChange={() => togglePerfil(p.id)} className="mt-0.5" />
                    <span>
                      <span className="font-medium">{p.nome}</span>
                      {p.descricao ? <span className="block text-[10px] text-muted-foreground">{p.descricao}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">Sem perfil selecionado, o usuário não recebe permissões operacionais.</p>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold">Empresas vinculadas</p>
              {form.todasEmpresas ? (
                <p className="rounded-lg border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">Este usuário terá acesso a todas as empresas ativas do sistema.</p>
              ) : (
                <div className="grid max-h-44 gap-1.5 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2">
                  {empresas.filter((e) => e.ativo).map((e) => (
                    <label key={e.id} className="flex items-center gap-2 rounded p-1.5 text-[11px] hover:bg-muted/50">
                      <Checkbox checked={form.empresaIds.includes(e.id)} onCheckedChange={() => toggleEmpresa(e.id)} />
                      <span className="truncate">{e.codigo} · {e.nomeFantasia}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={fechar} disabled={salvando}>Cancelar</Button>
              {podeGerenciar && <Button type="submit" disabled={salvando}>
                {salvando ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {editando ? "Salvar alterações" : "Criar usuário"}
              </Button>}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={senhaUsuario !== null} onOpenChange={(open) => { if (!open) { setSenhaUsuario(null); setSenha(""); } }}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><KeyRound className="size-4 text-warning" /> Senha temporária</DialogTitle>
            <DialogDescription>
              Defina uma senha temporária para {senhaUsuario?.nome}. Todas as sessões ativas do usuário serão encerradas.
            </DialogDescription>
          </DialogHeader>
          <Field label="Senha temporária" required hint="Mínimo de 8 caracteres. Oriente o usuário a alterá-la no primeiro acesso.">
            <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setSenhaUsuario(null); setSenha(""); }} disabled={salvando}>Cancelar</Button>
            <Button onClick={definirSenha} disabled={salvando || senha.length < 8}>
              {salvando ? <Loader2 className="animate-spin" /> : <KeyRound />} Definir senha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={linkGerado !== null} onOpenChange={(open) => { if (!open) setLinkGerado(null); }}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Mail className="size-4 text-primary" /> {linkGerado?.titulo}</DialogTitle>
            <DialogDescription>
              O e-mail foi disparado quando o SMTP está configurado. Abaixo está o link direto (exibido apenas fora do ambiente de produção).
            </DialogDescription>
          </DialogHeader>
          <div className="break-all rounded-lg border border-border bg-muted/30 p-2 text-[11px] font-mono">{linkGerado?.link}</div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkGerado(null)}>Fechar</Button>
            <Button
              onClick={async () => {
                if (!linkGerado) return;
                try {
                  await navigator.clipboard.writeText(linkGerado.link);
                  toast.success("Link copiado.");
                } catch {
                  toast.error("Não foi possível copiar o link.");
                }
              }}
            >
              Copiar link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
