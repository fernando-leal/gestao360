import { z } from "zod";

export const opcoesCaixa = {
  saldo_inicial: "Saldo inicial",
  vendas: "Vendas",
  recebimentos: "Recebimentos",
  repasses: "Repasses",
  despesas: "Despesas",
  declarado: "Valor declarado",
} as const;

export const chavesBooleanas = {
  "caixa.ausentes_como_zero": "Tratar movimentos opcionais ausentes como zero no cálculo",
  "estoque.permitir_sistema_negativo": "Permitir saldo de sistema negativo no estoque",
  "divergencias.fluxo_completo": "Habilitar etapas de análise e espera de retorno",
  "divergencias.exigir_justificativa": "Exigir justificativa no tratamento de divergências",
  "fechamento.permitir_pendencias": "Permitir fechamento com pendências",
  "fechamento.permitir_divergencias_abertas": "Permitir fechamento com divergências abertas",
  "importacao.detectar_nomes_sequenciais": "Sinalizar nomes sequenciais de produtos na importação",
} as const;

export const configuracoesSchema = z.object({
  "sistema.nome": z.string().trim().min(1).max(80),
  "caixa.campos_obrigatorios": z.array(z.enum(["saldo_inicial", "vendas", "recebimentos", "repasses", "despesas", "declarado"]))
    .max(6).transform((campos) => [...new Set(campos)]),
  "caixa.ausentes_como_zero": z.boolean(),
  "estoque.permitir_sistema_negativo": z.boolean(),
  "divergencias.fluxo_completo": z.boolean(),
  "divergencias.exigir_justificativa": z.boolean(),
  "fechamento.permitir_pendencias": z.boolean(),
  "fechamento.permitir_divergencias_abertas": z.boolean(),
  "importacao.detectar_nomes_sequenciais": z.boolean(),
  "seguranca.sessao_horas": z.number().int().min(1).max(72),
  "seguranca.max_tentativas": z.number().int().min(1).max(20),
});
