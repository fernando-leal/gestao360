import type { ResultadoCaixa, SituacaoEstoque, ClassificacaoEstoque } from "@/db/schema";

export type CaixaNumerico = {
  saldoInicial: string | null;
  vendas: string | null;
  recebimentos: string | null;
  repasses: string | null;
  despesas: string | null;
  declarado: string | null;
};

export type CalculoCaixa = {
  saldoFinal: string | null;
  diferenca: string | null;
  resultado: ResultadoCaixa;
  camposAusentes: string[];
};

function num(value: string | null): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function money(n: number): string {
  return n.toFixed(2);
}

export const CAMPOS_CAIXA = [
  { key: "saldo_inicial", label: "Saldo inicial", field: "saldoInicial" },
  { key: "vendas", label: "Vendas", field: "vendas" },
  { key: "recebimentos", label: "Recebimentos", field: "recebimentos" },
  { key: "repasses", label: "Repasses", field: "repasses" },
  { key: "despesas", label: "Despesas", field: "despesas" },
  { key: "declarado", label: "Valor declarado", field: "declarado" },
] as const;

export function calcularCaixa(
  input: CaixaNumerico,
  opts: { camposObrigatorios: string[]; ausentesComoZero: boolean },
): CalculoCaixa {
  const ausentes: string[] = [];
  for (const campo of opts.camposObrigatorios) {
    const meta = CAMPOS_CAIXA.find((c) => c.key === campo);
    if (meta && input[meta.field] === null) ausentes.push(meta.label);
  }

  const inicial = num(input.saldoInicial);
  const vendas = num(input.vendas);
  const recebimentos = num(input.recebimentos) ?? (opts.ausentesComoZero ? 0 : null);
  const repasses = num(input.repasses) ?? (opts.ausentesComoZero ? 0 : null);
  const despesas = num(input.despesas) ?? (opts.ausentesComoZero ? 0 : null);
  const declarado = num(input.declarado);

  let saldoFinal: string | null = null;
  if (inicial !== null && vendas !== null && recebimentos !== null && repasses !== null && despesas !== null) {
    saldoFinal = money(inicial + vendas + recebimentos - repasses - despesas);
  }

  let diferenca: string | null = null;
  let resultado: ResultadoCaixa = "pendente";
  if (saldoFinal !== null && declarado !== null) {
    diferenca = money(declarado - Number(saldoFinal));
    if (Number(diferenca) === 0) resultado = "sem_divergencia";
    else if (Number(diferenca) < 0) resultado = "falta";
    else resultado = "sobra";
  }

  // Campos obrigatórios ausentes sempre tornam o resultado pendente.
  if (ausentes.length > 0) {
    resultado = "pendente";
    if (saldoFinal === null) diferenca = null;
  }

  return { saldoFinal, diferenca, resultado, camposAusentes: ausentes };
}

export type EstoqueNumerico = {
  estoqueFisico: string | null;
  estoqueSistema: string | null;
};

export function calcularEstoque(
  input: EstoqueNumerico,
  opts: { permitirSistemaNegativo: boolean; casas: number },
): {
  diferenca: string | null;
  situacao: SituacaoEstoque;
  classificacao: ClassificacaoEstoque;
  erro?: string;
} {
  const fisico = num(input.estoqueFisico);
  const sistema = num(input.estoqueSistema);

  if (fisico !== null && fisico < 0) {
    return {
      diferenca: null,
      situacao: "pendente",
      classificacao: "pendente",
      erro: "Estoque físico não pode ser negativo.",
    };
  }
  if (sistema !== null && sistema < 0 && !opts.permitirSistemaNegativo) {
    return {
      diferenca: null,
      situacao: "pendente",
      classificacao: "pendente",
      erro: "Estoque do sistema negativo não permitido pela configuração atual.",
    };
  }
  if ([input.estoqueFisico, input.estoqueSistema].some((valor) => {
    const fracao = valor?.split(".")[1]?.replace(/0+$/, "") ?? "";
    return fracao.length > opts.casas;
  })) {
    return {
      diferenca: null, situacao: "pendente", classificacao: "pendente",
      erro: `Use até ${opts.casas} casa(s) decimal(is) para este produto.`,
    };
  }
  if (fisico === null || sistema === null) {
    return { diferenca: null, situacao: "pendente", classificacao: "pendente" };
  }
  const diff = fisico - sistema;
  const diferenca = diff.toFixed(opts.casas);
  if (diff === 0) return { diferenca, situacao: "ok", classificacao: "sem_divergencia" };
  if (diff < 0) return { diferenca, situacao: "divergente", classificacao: "falta" };
  return { diferenca, situacao: "divergente", classificacao: "sobra" };
}

export function derivarSituacaoOperacional(resultado: ResultadoCaixa, temAlgumValor: boolean) {
  if (resultado === "pendente") return temAlgumValor ? "em_preenchimento" : "nao_iniciado";
  return "aguardando_conferencia";
}
