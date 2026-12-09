"use client";

import { calcularEstoque } from "@/lib/calc";
import { parseQuantityInput } from "@/lib/format";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardPaste, Loader2, Save, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

type RegistroEstoque = {
  id: number;
  versao: number;
  estoqueFisico: string | null;
  estoqueSistema: string | null;
  diferenca: string | null;
  situacao: string;
  classificacao: string;
  observacoes: string | null;
  atualizadoEm: string;
};

export type ProdutoGrid = {
  produtoId: number;
  codigoInterno: string;
  nome: string;
  unidade: string;
  casasDecimais: number;
  registro: RegistroEstoque | null;
};

export type EmpresaGrid = {
  empresaId: number;
  codigo: string;
  nomeFantasia: string;
  ativo: boolean;
  produtos: ProdutoGrid[];
};

type ValorItem = {
  fisico: string;
  sistema: string;
  obs: string;
  versao: number | null;
  sujo: boolean;
  salvando: boolean;
  erro: string | null;
};

function paraInput(valor: string | null): string {
  return valor === null ? "" : valor.replace(".", ",");
}

function calcular(fisicoTexto: string, sistemaTexto: string, casas: number, permitirSistemaNegativo: boolean) {
  const fisico = parseQuantityInput(fisicoTexto, 3);
  const sistema = parseQuantityInput(sistemaTexto, 3);
  const invalido = (fisicoTexto.trim() !== "" && fisico === null) || (sistemaTexto.trim() !== "" && sistema === null);
  if (invalido) return { diferenca: null, situacao: "pendente", erro: "Valor inválido." };
  return calcularEstoque({ estoqueFisico: fisico, estoqueSistema: sistema }, { casas, permitirSistemaNegativo });
}

function formatDiff(valor: string | null, casas: number): string {
  if (valor === null) return "—";
  return Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function EstoqueWorkspace({
  data,
  empresas,
  usuarioId,
  podeLancar,
  podeEditar,
  permitirSistemaNegativo,
  empresaInicial,
}: {
  data: string;
  empresas: EmpresaGrid[];
  usuarioId: number;
  podeLancar: boolean;
  podeEditar: boolean;
  permitirSistemaNegativo: boolean;
  empresaInicial: number | null;
}) {
  const router = useRouter();
  const comProdutos = empresas.filter((e) => e.produtos.length > 0);
  const inicial = empresaInicial && empresas.some((e) => e.empresaId === empresaInicial && e.produtos.length > 0)
    ? empresaInicial
    : comProdutos[0]?.empresaId ?? empresas[0]?.empresaId ?? 0;
  const [empresaId, setEmpresaId] = React.useState(inicial);
  const empresa = empresas.find((e) => e.empresaId === empresaId) ?? null;

  const [valores, setValores] = React.useState<Record<number, ValorItem>>({});
  const [salvandoTudo, setSalvandoTudo] = React.useState(false);
  const [rascunhoEm, setRascunhoEm] = React.useState<string | null>(null);

  const podeSalvar = podeLancar || podeEditar;
  const chaveRascunho = `g360:estoque:${usuarioId}:${empresaId}:${data}`;
  const editavel = (v: ValorItem) => !salvandoTudo && !v.salvando && (v.versao === null ? podeLancar : podeEditar);

  const estadoInicial = React.useCallback((): Record<number, ValorItem> => {
    const base: Record<number, ValorItem> = {};
    for (const produto of empresa?.produtos ?? []) {
      base[produto.produtoId] = {
        fisico: paraInput(produto.registro?.estoqueFisico ?? null),
        sistema: paraInput(produto.registro?.estoqueSistema ?? null),
        obs: produto.registro?.observacoes ?? "",
        versao: produto.registro?.versao ?? null,
        sujo: false,
        salvando: false,
        erro: null,
      };
    }
    return base;
  }, [empresa]);

  React.useEffect(() => {
    const base = estadoInicial();
    setRascunhoEm(null);
    try {
      const bruto = podeSalvar ? window.localStorage.getItem(chaveRascunho) : null;
      if (bruto) {
        const rascunho = JSON.parse(bruto) as { valores?: Record<string, ValorItem>; em?: string };
        for (const [chave, item] of Object.entries(rascunho.valores ?? {})) {
          const id = Number(chave);
          const atual = base[id];
          if (atual && item && item.versao === atual.versao && (item.fisico !== atual.fisico || item.sistema !== atual.sistema || item.obs !== atual.obs)) {
            base[id] = { ...atual, fisico: item.fisico ?? "", sistema: item.sistema ?? "", obs: item.obs ?? "", sujo: true };
          }
        }
        if (rascunho.em) setRascunhoEm(rascunho.em);
      }
    } catch {
      // rascunho corrompido é ignorado
    }
    setValores(base);
  }, [chaveRascunho, estadoInicial, podeSalvar]);

  const sujos = React.useMemo(
    () => Object.entries(valores).filter(([, v]) => v.sujo),
    [valores],
  );

  React.useEffect(() => {
    if (sujos.length === 0) return;
    const timer = window.setTimeout(() => {
      const dados = Object.fromEntries(sujos.map(([id, v]) => [id, { fisico: v.fisico, sistema: v.sistema, obs: v.obs, versao: v.versao }]));
      const em = new Date().toISOString();
      window.localStorage.setItem(chaveRascunho, JSON.stringify({ valores: dados, em }));
      setRascunhoEm(em);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [sujos, chaveRascunho]);

  const resumo = React.useMemo(() => {
    let preenchidos = 0;
    let ok = 0;
    let divergentes = 0;
    let pendentes = 0;
    let faltas = 0;
    let sobras = 0;
    let sujosCount = 0;
    for (const produto of empresa?.produtos ?? []) {
      const v = valores[produto.produtoId];
      if (!v) continue;
      if (v.sujo) sujosCount++;
      const c = calcular(v.fisico, v.sistema, produto.casasDecimais, permitirSistemaNegativo);
      if (c.diferenca !== null) preenchidos++;
      if (c.erro) pendentes++;
      else if (c.situacao === "ok") ok++;
      else if (c.situacao === "divergente") {
        divergentes++;
        if (Number(c.diferenca) < 0) faltas++;
        else sobras++;
      } else pendentes++;
    }
    return { preenchidos, ok, divergentes, pendentes, faltas, sobras, sujosCount };
  }, [empresa, valores, permitirSistemaNegativo]);

  function atualizar(produtoId: number, campo: "fisico" | "sistema" | "obs", texto: string) {
    setValores((prev) => {
      const atual = prev[produtoId];
      if (!atual || !editavel(atual)) return prev;
      return { ...prev, [produtoId]: { ...atual, [campo]: texto, sujo: true, erro: null } };
    });
  }

  function preencherZeros() {
    setValores((prev) => {
      const novo = { ...prev };
      for (const produto of empresa?.produtos ?? []) {
        const v = novo[produto.produtoId];
        if (!v || !editavel(v)) continue;
        const fisico = v.fisico.trim() === "" ? "0" : v.fisico;
        const sistema = v.sistema.trim() === "" ? "0" : v.sistema;
        if (fisico !== v.fisico || sistema !== v.sistema) {
          novo[produto.produtoId] = { ...v, fisico, sistema, sujo: true };
        }
      }
      return novo;
    });
  }

  async function salvarProduto(produto: ProdutoGrid) {
    const valor = valores[produto.produtoId];
    if (!valor || !empresa || !editavel(valor)) return;
    setValores((prev) => ({ ...prev, [produto.produtoId]: { ...valor, salvando: true, erro: null } }));
    try {
      const res = await fetch("/api/estoque", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empresaId: empresa.empresaId,
          produtoId: produto.produtoId,
          data,
          estoqueFisico: valor.fisico,
          estoqueSistema: valor.sistema,
          observacoes: valor.obs || null,
          versao: valor.versao ?? undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setValores((prev) => ({ ...prev, [produto.produtoId]: { ...valor, salvando: false, erro: json.erro ?? "Erro ao salvar." } }));
        toast.error(json.erro ?? "Não foi possível salvar o produto.");
        return;
      }
      setValores((prev) => ({
        ...prev,
        [produto.produtoId]: { ...valor, salvando: false, sujo: false, versao: json.registro?.versao ?? valor.versao, erro: null },
      }));
      toast.success(`${produto.nome} salvo.`);
    } catch {
      setValores((prev) => ({ ...prev, [produto.produtoId]: { ...valor, salvando: false, erro: "Falha de conexão." } }));
    }
  }

  async function salvarTudo() {
    const selecionados = sujos.filter(([, v]) => editavel(v));
    if (!empresa || selecionados.length === 0) return;
    setSalvandoTudo(true);
    try {
      const itens = selecionados.map(([id, v]) => ({
        produtoId: Number(id),
        estoqueFisico: v.fisico,
        estoqueSistema: v.sistema,
        observacoes: v.obs || null,
        versao: v.versao,
      }));
      const res = await fetch("/api/estoque/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaId: empresa.empresaId, data, itens }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.erro ?? "Não foi possível salvar o lote.");
        return;
      }
      const resultados = (json.resultados ?? []) as { produtoId: number; ok: boolean; erro?: string; registro?: RegistroEstoque }[];
      setValores((prev) => {
        const novo = { ...prev };
        for (const r of resultados) {
          const atual = novo[r.produtoId];
          if (!atual) continue;
          if (r.ok) {
            novo[r.produtoId] = { ...atual, sujo: false, salvando: false, erro: null, versao: r.registro?.versao ?? atual.versao };
          } else {
            novo[r.produtoId] = { ...atual, salvando: false, erro: r.erro ?? "Erro." };
          }
        }
        return novo;
      });
      if (resultados.every((r) => r.ok) && selecionados.length === sujos.length) {
        window.localStorage.removeItem(chaveRascunho);
        setRascunhoEm(null);
      }
      if (json.falhas > 0) {
        toast.warning(`${json.salvos} item(ns) salvo(s), ${json.falhas} com falha.`);
      } else {
        toast.success(`${json.salvos} item(ns) salvos com sucesso.`);
      }
    } catch {
      toast.error("Falha de conexão ao salvar o lote.");
    } finally {
      setSalvandoTudo(false);
    }
  }

  function descartarRascunho() {
    window.localStorage.removeItem(chaveRascunho);
    setRascunhoEm(null);
    setValores(estadoInicial());
    toast.success("Alterações locais descartadas.");
  }

  function aoColar(event: React.ClipboardEvent<HTMLInputElement>) {
    const alvo = event.currentTarget;
    const linhaInicial = Number(alvo.dataset.row);
    const coluna = Number(alvo.dataset.col);
    const texto = event.clipboardData.getData("text/plain");
    if (!texto.includes("\n") && !texto.includes("\t")) return;
    event.preventDefault();
    const linhas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
    const produtos = empresa?.produtos ?? [];
    setValores((prev) => {
      const novo = { ...prev };
      linhas.forEach((linha, indice) => {
        const produto = produtos[linhaInicial + indice];
        if (!produto) return;
        const colunas = linha.includes("\t") ? linha.split("\t") : [linha];
        const atual = novo[produto.produtoId];
        if (!atual || !editavel(atual)) return;
        let fisico = atual.fisico;
        let sistema = atual.sistema;
        if (coluna === 0) {
          fisico = String(colunas[0] ?? atual.fisico).trim();
          if (colunas.length > 1) sistema = String(colunas[1]).trim();
        } else {
          sistema = String(colunas[0] ?? atual.sistema).trim();
        }
        novo[produto.produtoId] = { ...atual, fisico, sistema, sujo: true, erro: null };
      });
      return novo;
    });
    toast.success(`${linhas.length} linha(s) colada(s).`);
  }

  function navegar(event: React.KeyboardEvent<HTMLInputElement>) {
    const alvo = event.currentTarget;
    const linha = Number(alvo.dataset.row);
    const coluna = Number(alvo.dataset.col);
    let destino: { r: number; c: number } | null = null;
    if (event.key === "Enter" || event.key === "ArrowDown") destino = { r: linha + 1, c: coluna };
    else if (event.key === "ArrowUp") destino = { r: linha - 1, c: coluna };
    else if (event.key === "ArrowRight" && alvo.selectionStart === alvo.value.length) destino = { r: linha, c: coluna + 1 };
    else if (event.key === "ArrowLeft" && alvo.selectionStart === 0) destino = { r: linha, c: coluna - 1 };
    if (!destino) return;
    if (destino.c < 0 || destino.c > 1) return;
    const proximo = document.querySelector<HTMLInputElement>(`input[data-grid="estoque"][data-row="${destino.r}"][data-col="${destino.c}"]`);
    if (proximo) {
      event.preventDefault();
      proximo.focus();
      proximo.select();
    }
  }

  if (empresas.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Nenhuma empresa com módulo de estoque"
          description="Habilite o módulo de estoque em Empresas ou vincule produtos às empresas autorizadas."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">Empresa</label>
            <select
              value={empresaId}
              onChange={(e) => setEmpresaId(Number(e.target.value))}
              className="h-8 min-w-56 rounded-lg border border-border bg-input px-2 text-xs"
            >
              {empresas.map((e) => (
                <option key={e.empresaId} value={e.empresaId}>
                  {e.codigo} · {e.nomeFantasia} ({e.produtos.length})
                </option>
              ))}
            </select>
          </div>
          <Badge variant="outline" className="mb-1">{empresa?.produtos.length ?? 0} produto(s) vinculado(s)</Badge>
          {!empresa?.ativo ? <Badge variant="secondary" className="mb-1">Empresa inativa</Badge> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rascunhoEm ? (
            <span className="text-[10px] text-muted-foreground">
              Rascunho salvo {new Date(rascunhoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          ) : null}
          {sujos.length > 0 ? (
            <>
              <Badge variant="warning">{sujos.length} não salvo(s)</Badge>
              <Button variant="ghost" size="sm" onClick={descartarRascunho}>
                <Undo2 /> Descartar
              </Button>
            </>
          ) : null}
          {podeSalvar ? (
            <>
              <Button variant="outline" size="sm" onClick={preencherZeros} title="Preenche campos vazios com zero">
                <Sparkles /> Preencher zeros
              </Button>
              <Button size="sm" onClick={salvarTudo} disabled={sujos.length === 0 || salvandoTudo}>
                {salvandoTudo ? <Loader2 className="animate-spin" /> : <Save />} Salvar tudo
              </Button>
            </>
          ) : null}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <ResumoCard label="Preenchidos" valor={`${resumo.preenchidos}/${empresa?.produtos.length ?? 0}`} />
        <ResumoCard label="OK" valor={resumo.ok} tone="success" />
        <ResumoCard label="Divergentes" valor={resumo.divergentes} tone="danger" />
        <ResumoCard label="Faltas" valor={resumo.faltas} tone="danger" />
        <ResumoCard label="Sobras" valor={resumo.sobras} tone="warning" />
        <ResumoCard label="Pendentes" valor={resumo.pendentes} tone="secondary" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-[10px] text-muted-foreground">
          <ClipboardPaste className="size-3.5" />
          Cole duas colunas do Excel (físico e sistema) em qualquer célula. Use Tab, Enter e setas para navegar.
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs">
            <thead className="bg-muted/60 text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Produto</th>
                <th className="px-3 py-2 text-center font-semibold">Un.</th>
                <th className="px-3 py-2 text-right font-semibold">Estoque físico</th>
                <th className="px-3 py-2 text-right font-semibold">Estoque sistema</th>
                <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                <th className="px-3 py-2 text-left font-semibold">Situação</th>
                <th className="px-3 py-2 text-left font-semibold">Observações</th>
                <th className="px-3 py-2 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {(empresa?.produtos.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState title="Nenhum produto vinculado" description="Vincule produtos a esta empresa em Produtos para iniciar a conferência." />
                  </td>
                </tr>
              ) : (
                empresa!.produtos.map((produto, indice) => {
                  const valor = valores[produto.produtoId];
                  if (!valor) return null;
                  const calc = calcular(valor.fisico, valor.sistema, produto.casasDecimais, permitirSistemaNegativo);
                  const casas = produto.casasDecimais;
                  return (
                    <tr key={produto.produtoId} className={cn("border-t border-border/60", valor.sujo && "bg-warning-soft/40")}>
                      <td className="px-3 py-1.5">
                        <p className="font-medium">{produto.nome}</p>
                        <p className="text-[10px] text-muted-foreground">{produto.codigoInterno}</p>
                      </td>
                      <td className="px-3 py-1.5 text-center"><Badge variant="outline">{produto.unidade}</Badge></td>
                      <td className="px-2 py-1.5">
                        <input
                          data-grid="estoque"
                          data-row={indice}
                          data-col={0}
                           inputMode="decimal"
                           disabled={!editavel(valor)}
                           aria-label={`Estoque físico de ${produto.nome}`}
                          value={valor.fisico}
                          onChange={(e) => atualizar(produto.produtoId, "fisico", e.target.value)}
                          onPaste={aoColar}
                          onKeyDown={navegar}
                          className={cn(
                            "h-8 w-full min-w-24 rounded border bg-input px-2 text-right text-xs tabular outline-none focus:ring-2 focus:ring-primary/30",
                            calc.erro ? "border-danger text-danger" : "border-border",
                          )}
                          placeholder="0"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          data-grid="estoque"
                          data-row={indice}
                          data-col={1}
                           inputMode="decimal"
                           disabled={!editavel(valor)}
                           aria-label={`Estoque no sistema de ${produto.nome}`}
                          value={valor.sistema}
                          onChange={(e) => atualizar(produto.produtoId, "sistema", e.target.value)}
                          onPaste={aoColar}
                          onKeyDown={navegar}
                          className={cn(
                            "h-8 w-full min-w-24 rounded border bg-input px-2 text-right text-xs tabular outline-none focus:ring-2 focus:ring-primary/30",
                            calc.erro ? "border-danger text-danger" : "border-border",
                          )}
                          placeholder="0"
                        />
                      </td>
                      <td className={cn("px-3 py-1.5 text-right font-medium tabular", calc.diferenca !== null && Number(calc.diferenca) < 0 ? "text-danger" : calc.diferenca !== null && Number(calc.diferenca) > 0 ? "text-warning" : "")}>
                        {formatDiff(calc.diferenca, casas)}
                      </td>
                      <td className="px-3 py-1.5">
                        {calc.erro ? (
                          <Badge variant="warning">{calc.erro}</Badge>
                        ) : (
                          <StatusBadge value={calc.situacao} />
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                         <input
                           disabled={!editavel(valor)}
                           aria-label={`Observações de ${produto.nome}`}
                          value={valor.obs}
                          onChange={(e) => atualizar(produto.produtoId, "obs", e.target.value)}
                          className="h-8 w-full min-w-32 rounded border border-border bg-input px-2 text-xs outline-none focus:ring-2 focus:ring-primary/30"
                          placeholder="Opcional"
                          maxLength={500}
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {valor.erro ? <p className="mb-1 max-w-40 text-[10px] text-danger">{valor.erro}</p> : null}
                         {editavel(valor) ? (
                          <Button
                            variant={valor.sujo ? "default" : "ghost"}
                            size="iconSm"
                            onClick={() => salvarProduto(produto)}
                            disabled={valor.salvando || !valor.sujo}
                            title="Salvar item"
                          >
                            {valor.salvando ? <Loader2 className="animate-spin" /> : valor.sujo ? <Save /> : <Check />}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
          <span>
            Diferença = estoque físico − estoque sistema. Zero é uma conferência válida (OK). Estoque físico negativo é bloqueado.
          </span>
          <span>{sujos.length > 0 ? `${sujos.length} alteração(ões) não salva(s)` : "Tudo salvo"}</span>
        </div>
      </Card>
    </div>
  );
}

function ResumoCard({ label, valor, tone }: { label: string; valor: string | number; tone?: "success" | "danger" | "warning" | "secondary" }) {
  const cores = {
    success: "text-success",
    danger: "text-danger",
    warning: "text-warning",
    secondary: "text-muted-foreground",
  } as const;
  return (
    <Card className="p-2.5">
      <p className="text-[10px] font-medium text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-base font-semibold tabular", tone ? cores[tone] : "")}>{valor}</p>
    </Card>
  );
}
