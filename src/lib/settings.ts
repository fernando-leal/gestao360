import { cache } from "react";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type SettingsMap = {
  "sistema.nome": string;
  "sistema.logo": string | null;
  "caixa.campos_obrigatorios": string[];
  "caixa.ausentes_como_zero": boolean;
  "caixa.saldo_inicial_origem": "manual" | "sugestao" | "importacao" | "integracao";
  "caixa.permitir_sugestao_saldo": boolean;
  "estoque.permitir_sistema_negativo": boolean;
  "estoque.campos_obrigatorios": string[];
  "divergencias.fluxo_completo": boolean;
  "divergencias.exigir_justificativa": boolean;
  "fechamento.permitir_pendencias": boolean;
  "fechamento.permitir_divergencias_abertas": boolean;
  "fechamento.exigir_justificativa_reabertura": boolean;
  "notificacoes.email_ativo": boolean;
  "notificacoes.horario": string;
  "notificacoes.frequencia": "imediata" | "diaria" | "semanal";
  "seguranca.sessao_horas": number;
  "seguranca.max_tentativas": number;
  "anexos.tamanho_max_mb": number;
  "anexos.tipos_permitidos": string[];
  "importacao.detectar_nomes_sequenciais": boolean;
  "calendario.dias_operacionais": number[];
};

export const SETTINGS_DEFAULTS: SettingsMap = {
  "sistema.nome": "Gestão360",
  "sistema.logo": null,
  "caixa.campos_obrigatorios": ["saldo_inicial", "vendas", "declarado"],
  "caixa.ausentes_como_zero": true,
  "caixa.saldo_inicial_origem": "manual",
  "caixa.permitir_sugestao_saldo": false,
  "estoque.permitir_sistema_negativo": false,
  "estoque.campos_obrigatorios": ["estoque_fisico", "estoque_sistema"],
  "divergencias.fluxo_completo": true,
  "divergencias.exigir_justificativa": true,
  "fechamento.permitir_pendencias": false,
  "fechamento.permitir_divergencias_abertas": false,
  "fechamento.exigir_justificativa_reabertura": true,
  "notificacoes.email_ativo": false,
  "notificacoes.horario": "08:00",
  "notificacoes.frequencia": "diaria",
  "seguranca.sessao_horas": 12,
  "seguranca.max_tentativas": 5,
  "anexos.tamanho_max_mb": 10,
  "anexos.tipos_permitidos": [
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/csv",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
  ],
  "importacao.detectar_nomes_sequenciais": true,
  "calendario.dias_operacionais": [1, 2, 3, 4, 5, 6],
};

export const getSettings = cache(async (): Promise<SettingsMap> => {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(schema.configuracoes)
    .where(inArray(schema.configuracoes.chave, Object.keys(SETTINGS_DEFAULTS)));
  const merged = { ...SETTINGS_DEFAULTS } as Record<string, unknown>;
  for (const row of rows) {
    if (row.valor !== null && row.valor !== undefined) merged[row.chave] = row.valor;
  }
  return merged as SettingsMap;
});

export function getSetting<K extends keyof SettingsMap>(settings: SettingsMap, key: K): SettingsMap[K] {
  return settings[key];
}
