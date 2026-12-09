"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Loader2,
  Save,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { addDaysISO, formatDateBR, todayISO, weekdayLabel } from "@/lib/dates";
import { formatMoney, formatMoneySigned, parseMoneyInput } from "@/lib/format";
import { calcularCaixa } from "@/lib/calc";
import { ORIGENS_INFO, RESULTADO_LABEL } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/controls";

const CAMPOS = [
  { key: "saldoInicial", label: "Início" },
  { key: "vendas", label: "Vendas" },
  { key: "recebimentos", label: "Recebimentos" },
  { key: "repasses", label: "Repasses" },
  { key: "despesas", label: "Despesas" },
  { key: "declarado", label: "Declara" },
] as const;

type CampoKey = (typeof CAMPOS)[number]["key"];

type RegistroInicial = {
  id: number;
  saldoInicial: string | null;
  vendas: string | null;
  recebimentos: string | null;
  repasses: string | null;
  despesas: string | null;
  saldoFinal: string | null;
  declarado: string | null;
  diferenca: string | null;
  resultado: string;
  situacaoOperacional: string;
  origemInfo: string | null;
  observacoes: string | null;
  versao: number;
  fechamentoId: number | null;
};

type LinhaInicial = {
  empresaId: number;
  codigo: string;
  nomeFantasia: string;
  ativo: boolean;
  registro: RegistroInicial | null;
};

type Linha = {
  empresaId: number;
  codigo: string;
  nomeFantasia: string;
  ativo: boolean;
  registroId: number | null;
  versao: number;
  saldoInicial: string;
  vendas: string;
  recebimentos: string;
  repasses: string;
  despesas: string;
  declarado: string;
  situacaoOperacional: string;
  origemInfo: string;
  observacoes: string;
  dirty: boolean;
  salvando: boolean;
  erro: string | null;
};

function paraInput(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const n = Number(valor);
  if (Number.isFinite(n)) return n.toFixed(2).replace(".", ",");
  return String(valor);
}

function criarLinhas(iniciais: LinhaInicial[], draft: Record<string, Record<string, unknown>> | null): Linha[] {
  return iniciais.map((item) => {
    const reg = item.registro;
    const dr = draft?.[String(item.empresaId)];
    const linha: Linha = {
      empresaId: item.empresaId,
      codigo: item.codigo,
      nomeFantasia: item.nomeFantasia,
      ativo: item.ativo,
      registroId: reg?.id ?? null,
      versao: reg?.versao ?? 0,
      saldoInicial: paraInput(reg?.saldoInicial),
      vendas: paraInput(reg?.vendas),
      recebimentos: paraInput(reg?.recebimentos),
      repasses: paraInput(reg?.repasses ?? null),
      despesas: paraInput(reg?.despesas),
      declarado: paraInput(reg?.declarado),
      situacaoOperacional: reg?.situacaoOperacional ?? "nao_iniciado",
      origemInfo: reg?.origemInfo ?? "",
      observacoes: reg?.observacoes ?? "",
      dirty: false,
      salvando: false,
      erro: null,
    };
    if (dr) {
      for (const campo of CAMPOS) {
        if (typeof dr[campo.key] === "string") (linha[campo.key] as string) = dr[campo.key] as string;
      }
      if (typeof dr.situacaoOperacional === "string") linha.situacaoOperacional = dr.situacaoOperacional;
      if (typeof dr.origemInfo === "string") linha.origemInfo = dr.origemInfo;
      if (typeof dr.observacoes === "string") linha.observacoes = dr.observacoes;
      linha.dirty = true;
    }
    return linha;
  });
}

export function CaixaWorkspace({
  data,
  rows,
  draft,
  podeLancar,
  podeEditar,
  podeDetalhes,
  empresaContexto,
  obrigatorios,
  ausentesComoZero,
  situacaoInicial,
}: {
  data: string;
  rows: LinhaInicial[];
  draft: Record<string, Record<string, unknown>> | null;
  podeLancar: boolean;
  podeEditar: boolean;
  podeDetalhes: boolean;
  empresaContexto: number | null;
  obrigatorios: string[];
  ausentesComoZero: boolean;
  situacaoInicial?: string;
}) {
  const router = useRouter();
  const [linhas, setLinhas] = React.useState<Linha[]>(() => criarLinhas(rows, draft));
  const [busca, setBusca] = React.useState("");
  const [filtroSituacao, setFiltroSituacao] = React.useState(situacaoInicial && RESULTADO_LABEL[situacaoInicial] ? situacaoInicial : "todos");
  const [empresaFiltro, setEmpresaFiltro] = React.useState<string>(empresaContexto ? String(empresaContexto) : "todas");
  const [somenteAlterados, setSomenteAlterados] = React.useState(false);
  const [detalheId, setDetalheId] = React.useState<number | null>(null);
  const [draftStatus, setDraftStatus] = React.useState<string | null>(draft ? "Rascunho recuperado" : null);

  const calculos = React.useMemo(() => {
    const mapa = new Map<number, ReturnType<typeof calcularCaixa>>();
    for (const linha of linhas) {
      mapa.set(
        linha.empresaId,
        calcularCaixa(
          {
            saldoInicial: parseMoneyInput(linha.saldoInicial),
            vendas: parseMoneyInput(linha.vendas),
            recebimentos: parseMoneyInput(linha.recebimentos),
            repasses: parseMoneyInput(linha.repasses),
            despesas: parseMoneyInput(linha.despesas),
            declarado: parseMoneyInput(linha.declarado),
          },
          { camposObrigatorios: obrigatorios, ausentesComoZero },
        ),
      );
    }
    return mapa;
  }, [linhas, obrigatorios, ausentesComoZero]);

  const filtradas = React.useMemo(() => {
    return linhas.filter((linha) => {
      if (empresaFiltro !== "todas" && String(linha.empresaId) !== empresaFiltro) return false;
      if (somenteAlterados && !linha.dirty) return false;
      const calc = calculos.get(linha.empresaId);
      if (filtroSituacao !== "todos" && calc?.resultado !== filtroSituacao) return false;
      if (busca.trim()) {
        const termo = busca.trim().toLowerCase();
        if (!`${linha.codigo} ${linha.nomeFantasia}`.toLowerCase().includes(termo)) return false;
      }
      return true;
    });
  }, [linhas, busca, filtroSituacao, empresaFiltro, somenteAlterados, calculos]);

  const totais = React.useMemo(() => {
    let vendas = 0;
    let recebimentos = 0;
    let repasses = 0;
    let despesas = 0;
    let faltas = 0;
    let sobras = 0;
    let qtdFaltas = 0;
    let qtdSobras = 0;
    let pendentes = 0;
    let completos = 0;
    for (const linha of filtradas) {
      const calc = calculos.get(linha.empresaId);
      vendas += Number(parseMoneyInput(linha.vendas) ?? 0);
      recebimentos += Number(parseMoneyInput(linha.recebimentos) ?? 0);
      repasses += Number(parseMoneyInput(linha.repasses) ?? 0);
      despesas += Number(parseMoneyInput(linha.despesas) ?? 0);
      if (calc?.resultado === "falta") {
        qtdFaltas++;
        faltas += Math.abs(Number(calc.diferenca ?? 0));
      } else if (calc?.resultado === "sobra") {
        qtdSobras++;
        sobras += Number(calc.diferenca ?? 0);
      } else if (calc?.resultado === "sem_divergencia") {
        completos++;
      } else {
        pendentes++;
      }
    }
    return { vendas, recebimentos, repasses, despesas, faltas, sobras, qtdFaltas, qtdSobras, pendentes, completos, total: filtradas.length };
  }, [filtradas, calculos]);

  const alterados = linhas.filter((l) => l.dirty).length;
  const salvandoAlgum = linhas.some((l) => l.salvando);
  const taxaLimpeza = totais.total === 0 ? 0 : (totais.completos / totais.total) * 100;
  const podeGravar = podeLancar || podeEditar;

  function linhaEditavel(linha: Linha) {
    return !linha.salvando && !["concluido", "fechado"].includes(linha.situacaoOperacional) &&
      (linha.registroId ? podeEditar : podeLancar);
  }

  function atualizarLinha(empresaId: number, mudanca: Partial<Linha>) {
    setLinhas((prev) =>
      prev.map((l) => (l.empresaId === empresaId && linhaEditavel(l) ? { ...l, ...mudanca, dirty: mudanca.dirty ?? true, erro: null } : l)),
    );
  }

  function mudarData(nova: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nova)) return;
    router.push(`/caixa/lancamento?data=${nova}`);
  }

  async function salvar(ids: number[]) {
    const selecionadas = linhas.filter((l) => ids.includes(l.empresaId) && linhaEditavel(l));
    if (!selecionadas.length) return;
    const emEdicao = new Set(selecionadas.map((l) => l.empresaId));
    setLinhas((prev) => prev.map((l) => (emEdicao.has(l.empresaId) ? { ...l, salvando: true, erro: null } : l)));
    try {
      const resposta = await fetch("/api/caixa/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data,
          itens: selecionadas.map((l) => ({
            empresaId: l.empresaId,
            saldoInicial: l.saldoInicial,
            vendas: l.vendas,
            recebimentos: l.recebimentos,
            repasses: l.repasses,
            despesas: l.despesas,
            declarado: l.declarado,
            origemInfo: l.origemInfo || null,
            observacoes: l.observacoes || null,
            versao: l.registroId ? l.versao : null,
          })),
        }),
      });
      const json = await resposta.json();
      if (!resposta.ok) {
        toast.error(json.erro ?? "Falha ao salvar lançamentos.");
        setLinhas((prev) => prev.map((l) => (ids.includes(l.empresaId) ? { ...l, salvando: false } : l)));
        return;
      }
      const porEmpresa = new Map<number, any>(json.resultados.map((r: any) => [r.empresaId, r]));
      setLinhas((prev) =>
        prev.map((l) => {
          const resultado = porEmpresa.get(l.empresaId);
          if (!resultado) return l;
          if (!resultado.ok) {
            return {
              ...l,
              salvando: false,
              erro: resultado.erro ?? "Erro ao salvar.",
            };
          }
          const r = resultado.registro;
          return {
            ...l,
            registroId: r.id,
            versao: r.versao,
            saldoInicial: paraInput(r.saldoInicial),
            vendas: paraInput(r.vendas),
            recebimentos: paraInput(r.recebimentos),
            repasses: paraInput(r.repasses),
            despesas: paraInput(r.despesas),
            declarado: paraInput(r.declarado),
            situacaoOperacional: r.situacaoOperacional,
            origemInfo: r.origemInfo ?? "",
            observacoes: r.observacoes ?? "",
            dirty: false,
            salvando: false,
            erro: null,
          };
        }),
      );
      if (json.falhas > 0) {
        const primeiro = json.resultados.find((r: any) => !r.ok);
        toast.error(`${json.falhas} lançamento(s) não foram salvos.`, { description: primeiro?.erro });
      } else {
        toast.success(`${json.sucesso} lançamento(s) salvo(s) com sucesso.`);
        if (linhas.every((l) => !l.dirty || emEdicao.has(l.empresaId))) {
          await fetch(`/api/caixa/rascunho?data=${data}`, { method: "DELETE" }).catch(() => undefined);
          setDraftStatus(null);
        }
      }
    } catch {
      toast.error("Falha de conexão ao salvar os lançamentos.");
      setLinhas((prev) => prev.map((l) => (ids.includes(l.empresaId) ? { ...l, salvando: false } : l)));
    }
  }

  async function salvarTodos() {
    const ids = linhas.filter((l) => l.dirty).map((l) => l.empresaId);
    if (ids.length === 0) {
      toast.info("Nenhuma alteração pendente de salvamento.");
      return;
    }
    await salvar(ids);
  }

  function preencherZeros() {
    const alvo = filtradas.map((l) => l.empresaId);
    setLinhas((prev) =>
      prev.map((l) => {
        if (!alvo.includes(l.empresaId) || !linhaEditavel(l)) return l;
        const campos: Partial<Linha> = {};
        for (const campo of ["vendas", "recebimentos", "repasses", "despesas"] as CampoKey[]) {
          if ((l[campo] as string).trim() === "") campos[campo] = "0,00";
        }
        return Object.keys(campos).length ? { ...l, ...campos, dirty: true } : l;
      }),
    );
    toast.success("Campos de movimentação vazios foram preenchidos com zero.");
  }

  // Rascunho automático
  React.useEffect(() => {
    if (!podeGravar) return;
    if (!linhas.some((l) => l.dirty)) return;
    const timer = setTimeout(async () => {
      try {
        const dados = Object.fromEntries(
          linhas.map((l) => [
            String(l.empresaId),
            {
              saldoInicial: l.saldoInicial,
              vendas: l.vendas,
              recebimentos: l.recebimentos,
              repasses: l.repasses,
              despesas: l.despesas,
              declarado: l.declarado,
              situacaoOperacional: l.situacaoOperacional,
              origemInfo: l.origemInfo,
              observacoes: l.observacoes,
            },
          ]),
        );
        const res = await fetch("/api/caixa/rascunho", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data, dados }),
        });
        if (res.ok) {
          const json = await res.json();
          setDraftStatus(`Rascunho salvo ${new Date(json.atualizadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`);
        }
      } catch {
        setDraftStatus("Falha ao salvar rascunho");
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [linhas, data, podeGravar]);

  function focarCelula(linhaIndex: number, campo: string) {
    const el = document.querySelector<HTMLInputElement>(`[data-cell="${linhaIndex}-${campo}"]`);
    el?.focus();
    el?.select();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>, linhaIndex: number, campo: CampoKey) {
    if (event.key === "Enter") {
      event.preventDefault();
      const proximo = event.shiftKey ? linhaIndex - 1 : linhaIndex + 1;
      if (proximo >= 0 && proximo < filtradas.length) focarCelula(proximo, campo);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (linhaIndex + 1 < filtradas.length) focarCelula(linhaIndex + 1, campo);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (linhaIndex - 1 >= 0) focarCelula(linhaIndex - 1, campo);
    }
  }

  function onPaste(event: React.ClipboardEvent<HTMLInputElement>, linhaIndex: number, campoIndex: number) {
    const texto = event.clipboardData.getData("text/plain");
    if (!texto.includes("\t") && !texto.includes("\n")) return;
    event.preventDefault();
    const linhasColadas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
    const matriz = linhasColadas.map((l) => l.split("\t"));
    if (matriz.length * matriz[0].length > 500) {
      toast.error("Colagem grande demais. Limite de 500 células por vez.");
      return;
    }
    for (const linha of matriz) {
      for (const valor of linha) {
        if (valor.trim() !== "" && parseMoneyInput(valor) === null) {
          toast.error(`Valor inválido na colagem: "${valor}". Nenhuma célula foi alterada.`);
          return;
        }
      }
    }
    setLinhas((prev) => {
      const copia = [...prev];
      const ids = filtradas.map((l) => l.empresaId);
      for (let i = 0; i < matriz.length; i++) {
        const linhaAlvoIndex = linhaIndex + i;
        if (linhaAlvoIndex >= ids.length) break;
        const empresaId = ids[linhaAlvoIndex];
        const idx = copia.findIndex((l) => l.empresaId === empresaId);
         if (idx < 0 || !linhaEditavel(copia[idx])) continue;
        for (let j = 0; j < matriz[i].length; j++) {
          const campo = CAMPOS[campoIndex + j];
          if (!campo) break;
          const valor = matriz[i][j].trim();
          copia[idx] = { ...copia[idx], [campo.key]: valor, dirty: true, erro: null };
        }
      }
      return copia;
    });
    toast.success("Valores colados nas células selecionadas.");
  }

  const linhaDetalhe = linhas.find((l) => l.empresaId === detalheId) ?? null;

  return (
    <div className="space-y-4">
      <Card className="p-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="iconSm" onClick={() => mudarData(addDaysISO(data, -1))} title="Dia anterior">
              <ChevronLeft />
            </Button>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={data}
                onChange={(e) => e.target.value && mudarData(e.target.value)}
                className="h-8 rounded-lg border border-border bg-input px-2 text-xs tabular focus:border-primary focus:outline-none"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">{formatDateBR(data)}</p>
                <p className="text-[10px] capitalize text-muted-foreground">{weekdayLabel(data)}</p>
              </div>
            </div>
            <Button variant="outline" size="iconSm" onClick={() => mudarData(addDaysISO(data, 1))} title="Próximo dia">
              <ChevronRight />
            </Button>
            {data !== todayISO() ? (
              <Button variant="ghost" size="sm" onClick={() => mudarData(todayISO())}>
                Hoje
              </Button>
            ) : (
              <Badge variant="info">Hoje</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Pesquisar empresa..."
                className="h-8 w-44 text-xs"
              />
            </div>
            <Select value={empresaFiltro} onChange={(e) => setEmpresaFiltro(e.target.value)} className="h-8 w-48 text-xs">
              <option value="todas">Todas as empresas</option>
              {linhas.map((l) => (
                <option key={l.empresaId} value={String(l.empresaId)}>
                  {l.codigo} · {l.nomeFantasia}
                </option>
              ))}
            </Select>
            <Select value={filtroSituacao} onChange={(e) => setFiltroSituacao(e.target.value)} className="h-8 w-40 text-xs">
              <option value="todos">Todas as situações</option>
              <option value="pendente">Pendentes</option>
              <option value="sem_divergencia">Sem divergência</option>
              <option value="falta">Faltas</option>
              <option value="sobra">Sobras</option>
            </Select>
            <label className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2 text-[11px] text-muted-foreground">
              <Switch checked={somenteAlterados} onCheckedChange={setSomenteAlterados} />
              Não salvos
            </label>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-muted-foreground">Conferências completas</p>
            <Wallet className="size-3.5 text-muted-foreground" />
          </div>
          <p className="mt-1 text-lg font-semibold tabular">
            {totais.completos}
            <span className="text-xs font-normal text-muted-foreground"> / {totais.total}</span>
          </p>
          <Progress value={taxaLimpeza} tone={taxaLimpeza === 100 ? "success" : "default"} className="mt-2" />
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Vendas preenchidas</p>
          <p className="mt-1 text-lg font-semibold tabular">{formatMoney(totais.vendas)}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">Recebimentos {formatMoney(totais.recebimentos)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Faltas de caixa</p>
          <p className="mt-1 text-lg font-semibold tabular text-danger">{formatMoney(totais.faltas)}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">{totais.qtdFaltas} empresa(s) com falta · não compensa sobras</p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Sobras de caixa</p>
          <p className="mt-1 text-lg font-semibold tabular text-warning">{formatMoney(totais.sobras)}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">{totais.qtdSobras} empresa(s) com sobra · {totais.pendentes} pendente(s)</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <SlidersHorizontal className="size-3.5" />
            {filtradas.length} de {linhas.length} empresa(s) exibidas
            {alterados > 0 ? (
              <span className="rounded bg-warning-soft px-1.5 py-0.5 font-medium text-warning">{alterados} não salvo(s)</span>
            ) : null}
            {draftStatus ? <span className="text-[10px] text-muted-foreground">· {draftStatus}</span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={preencherZeros} disabled={!podeGravar}>
              <Eraser /> Preencher zeros
            </Button>
            <Button size="sm" onClick={salvarTodos} disabled={!podeGravar || alterados === 0 || salvandoAlgum}>
              {salvandoAlgum ? <Loader2 className="animate-spin" /> : <Save />}
              Salvar todos ({alterados})
            </Button>
          </div>
        </div>

        <div className="hidden overflow-auto md:block" style={{ maxHeight: "calc(100vh - 390px)" }}>
          <table className="w-full min-w-[1280px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
              <tr>
                <th className="sticky left-0 z-20 min-w-[210px] border-b border-border bg-muted/95 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Empresa
                </th>
                {CAMPOS.map((campo) => (
                  <th key={campo.key} className="min-w-[96px] border-b border-border px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {campo.label}
                  </th>
                ))}
                <th className="min-w-[104px] border-b border-border px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Final sistema</th>
                <th className="min-w-[110px] border-b border-border px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Falta ou sobra</th>
                <th className="min-w-[150px] border-b border-border px-2 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Situação</th>
                <th className="min-w-[110px] border-b border-border px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    Nenhuma empresa encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filtradas.map((linha, linhaIndex) => {
                  const calc = calculos.get(linha.empresaId)!;
                  return (
                    <tr key={linha.empresaId} className="group border-b border-border/60 last:border-0 hover:bg-muted/20">
                      <td className="sticky left-0 z-[5] bg-card px-3 py-1.5 group-hover:bg-muted/20">
                        <div className="flex items-center gap-2">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded bg-muted text-[9px] font-bold text-muted-foreground">{linha.codigo}</span>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-medium text-foreground">{linha.nomeFantasia}</p>
                            <p className="flex items-center gap-1 text-[9px] text-muted-foreground">
                              {linha.registroId ? `v${linha.versao}` : "Sem lançamento"}
                              {linha.origemInfo ? ` · ${ORIGENS_INFO.find((o) => o.value === linha.origemInfo)?.label ?? linha.origemInfo}` : ""}
                            </p>
                          </div>
                          {linha.dirty ? <span className="ml-auto size-1.5 shrink-0 rounded-full bg-warning" title="Alteração não salva" /> : null}
                        </div>
                      </td>
                      {CAMPOS.map((campo, campoIndex) => {
                        const valorTexto = linha[campo.key] as string;
                        const invalido = valorTexto.trim() !== "" && parseMoneyInput(valorTexto) === null;
                        return (
                          <td key={campo.key} className="px-1 py-1">
                            <input
                              data-cell={`${linhaIndex}-${campo.key}`}
                              inputMode="decimal"
                              value={valorTexto}
                              onChange={(e) => atualizarLinha(linha.empresaId, { [campo.key]: e.target.value })}
                              onKeyDown={(e) => onKeyDown(e, linhaIndex, campo.key)}
                              onPaste={(e) => onPaste(e, linhaIndex, campoIndex)}
                              onBlur={() => {
                                const parsed = parseMoneyInput(valorTexto);
                                if (parsed !== null) atualizarLinha(linha.empresaId, { [campo.key]: paraInput(parsed), dirty: linha.dirty } as Partial<Linha>);
                              }}
                              disabled={!linhaEditavel(linha)}
                              placeholder="—"
                              aria-label={`${campo.label} de ${linha.nomeFantasia}`}
                              className={cn(
                                "h-7 w-full rounded border border-transparent bg-transparent px-1.5 text-right text-[11px] tabular outline-none transition-colors hover:border-border focus:border-primary focus:bg-card",
                                invalido && "border-danger/60 bg-danger-soft text-danger",
                              )}
                            />
                          </td>
                        );
                      })}
                      <td className="px-2 py-1 text-right text-[11px] font-semibold tabular text-foreground">
                        {formatMoney(calc.saldoFinal)}
                      </td>
                      <td className="px-2 py-1 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                          <StatusBadge value={calc.resultado} />
                          {calc.diferenca !== null ? (
                            <span className={cn("text-[10px] tabular", Number(calc.diferenca) < 0 ? "text-danger" : Number(calc.diferenca) > 0 ? "text-warning" : "text-muted-foreground")}>
                              {formatMoneySigned(calc.diferenca)}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-1 py-1">
                         <StatusBadge value={linha.situacaoOperacional} />
                      </td>
                      <td className="px-2 py-1">
                        <div className="flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="iconSm"
                            onClick={() => salvar([linha.empresaId])}
                            disabled={!linhaEditavel(linha) || !linha.dirty}
                            title="Salvar empresa"
                          >
                            {linha.salvando ? <Loader2 className="animate-spin" /> : <Check className={linha.dirty ? "text-success" : ""} />}
                          </Button>
                          <Button variant="ghost" size="iconSm" onClick={() => setDetalheId(linha.empresaId)} title="Detalhes, origem e observações">
                            <ArrowLeftRight />
                          </Button>
                          <Link href={`/caixa/historico?empresa=${linha.empresaId}`} className="rounded p-1.5 text-muted-foreground hover:bg-muted" title="Histórico">
                            <Wallet className="size-3.5" />
                          </Link>
                        </div>
                        {linha.erro ? (
                          <p className="mt-1 flex items-center justify-end gap-1 text-[9px] font-medium text-danger">
                            <AlertTriangle className="size-2.5" /> {linha.erro}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="sticky bottom-0 bg-muted/95 backdrop-blur">
              <tr className="border-t border-border text-[10px] font-semibold text-foreground">
                <td className="sticky left-0 bg-muted/95 px-3 py-2">Totais ({filtradas.length})</td>
                <td className="px-2 py-2" />
                <td className="px-2 py-2 text-right tabular">{formatMoney(totais.vendas)}</td>
                <td className="px-2 py-2 text-right tabular">{formatMoney(totais.recebimentos)}</td>
                <td className="px-2 py-2 text-right tabular">{formatMoney(totais.repasses)}</td>
                <td className="px-2 py-2 text-right tabular">{formatMoney(totais.despesas)}</td>
                <td className="px-2 py-2" />
                <td className="px-2 py-2 text-right">
                  <span className="text-danger">{formatMoney(totais.faltas)}</span>
                  <span className="text-muted-foreground"> / </span>
                  <span className="text-warning">{formatMoney(totais.sobras)}</span>
                </td>
                <td className="px-2 py-2" colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile */}
        <div className="space-y-2 p-2 md:hidden">
          {filtradas.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-muted-foreground">Nenhuma empresa encontrada.</p>
          ) : (
            filtradas.map((linha) => {
              const calc = calculos.get(linha.empresaId)!;
              return (
                <div key={linha.empresaId} className="rounded-lg border border-border p-3">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold">{linha.codigo} · {linha.nomeFantasia}</p>
                      <p className="text-[10px] text-muted-foreground">{linha.registroId ? `Versão ${linha.versao}` : "Sem lançamento"}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge value={calc.resultado} />
                      <span className={cn("text-[10px] font-medium tabular", Number(calc.diferenca ?? 0) < 0 ? "text-danger" : Number(calc.diferenca ?? 0) > 0 ? "text-warning" : "text-muted-foreground")}>
                        {formatMoneySigned(calc.diferenca)}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {CAMPOS.map((campo) => (
                      <div key={campo.key}>
                        <Label className="text-[10px]">{campo.label}</Label>
                        <Input
                          inputMode="decimal"
                          value={linha[campo.key] as string}
                          onChange={(e) => atualizarLinha(linha.empresaId, { [campo.key]: e.target.value })}
                          disabled={!linhaEditavel(linha)}
                          placeholder="—"
                          className="h-8 text-right text-xs tabular"
                        />
                      </div>
                    ))}
                    <div>
                      <Label className="text-[10px]">Final sistema</Label>
                      <div className="flex h-8 items-center justify-end rounded-lg bg-muted px-2 text-xs font-semibold tabular">{formatMoney(calc.saldoFinal)}</div>
                    </div>
                    <div>
                      <Label className="text-[10px]">Situação</Label>
                      <StatusBadge value={linha.situacaoOperacional} />
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end gap-1">
                    <Button variant="outline" size="sm" onClick={() => setDetalheId(linha.empresaId)}>Detalhes</Button>
                    <Button size="sm" onClick={() => salvar([linha.empresaId])} disabled={!linhaEditavel(linha) || !linha.dirty}>
                      {linha.salvando ? <Loader2 className="animate-spin" /> : <Save />} Salvar
                    </Button>
                  </div>
                  {linha.erro ? <p className="mt-1 text-[10px] text-danger">{linha.erro}</p> : null}
                </div>
              );
            })
          )}
        </div>
      </Card>

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Badge variant={alterados > 0 ? "warning" : "success"}>{alterados > 0 ? `${alterados} alteração(ões) não salva(s)` : "Tudo salvo"}</Badge>
          {draftStatus ? <span>{draftStatus}</span> : null}
          <span className="hidden sm:inline">· Enter/Setas navegam · Cole valores do Excel diretamente nas células</span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={preencherZeros} disabled={!podeGravar}>
            <Eraser /> Zeros
          </Button>
          <Button size="sm" onClick={salvarTodos} disabled={!podeGravar || alterados === 0 || salvandoAlgum}>
            {salvandoAlgum ? <Loader2 className="animate-spin" /> : <Save />} Salvar todos
          </Button>
        </div>
      </div>

      <Dialog open={detalheId !== null} onOpenChange={(open) => !open && setDetalheId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Detalhes do lançamento</DialogTitle>
            <DialogDescription>
              {linhaDetalhe ? `${linhaDetalhe.codigo} · ${linhaDetalhe.nomeFantasia} — ${formatDateBR(data)}` : ""}
            </DialogDescription>
          </DialogHeader>
          {linhaDetalhe ? (
            <div className="space-y-4">
              <div className="grid gap-2 rounded-lg bg-muted/50 p-3 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-[10px] text-muted-foreground">Final sistema</p>
                  <p className="font-semibold tabular">{formatMoney(calculos.get(linhaDetalhe.empresaId)?.saldoFinal)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Diferença</p>
                  <p className="font-semibold tabular">{formatMoneySigned(calculos.get(linhaDetalhe.empresaId)?.diferenca)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Resultado</p>
                  <StatusBadge value={calculos.get(linhaDetalhe.empresaId)?.resultado} />
                </div>
              </div>
              <div>
                <Label>Origem das informações</Label>
                <Select
                  value={linhaDetalhe.origemInfo}
                  onChange={(e) => atualizarLinha(linhaDetalhe.empresaId, { origemInfo: e.target.value })}
                  disabled={!podeDetalhes}
                >
                  <option value="">Não informada</option>
                  {ORIGENS_INFO.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Observações</Label>
                <Textarea
                  value={linhaDetalhe.observacoes}
                  onChange={(e) => atualizarLinha(linhaDetalhe.empresaId, { observacoes: e.target.value })}
                  placeholder="Justificativas, ocorrências ou informações complementares..."
                  disabled={!podeDetalhes}
                />
              </div>
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                Anexos e evidências são vinculados após o lançamento ser salvo, por meio do histórico do registro.
                A origem e as observações são registradas na auditoria.
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetalheId(null)}>Fechar</Button>
            <Button
              onClick={async () => {
                if (!linhaDetalhe) return;
                await salvar([linhaDetalhe.empresaId]);
                setDetalheId(null);
              }}
              disabled={!podeDetalhes}
            >
              <Save /> Salvar detalhes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
