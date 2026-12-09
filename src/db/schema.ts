import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type ModulosEmpresa = { caixa: boolean; estoque: boolean };
export type ResultadoCaixa = "pendente" | "sem_divergencia" | "falta" | "sobra";
export type SituacaoOperacional =
  | "nao_iniciado"
  | "em_preenchimento"
  | "aguardando_conferencia"
  | "em_analise"
  | "concluido"
  | "fechado"
  | "reaberto";
export type SituacaoEstoque = "ok" | "divergente" | "pendente";
export type ClassificacaoEstoque = "sem_divergencia" | "falta" | "sobra" | "pendente";
export type TipoDivergencia = "financeira" | "estoque";
export type SituacaoDivergencia =
  | "identificada"
  | "aguardando_analise"
  | "aguardando_retorno"
  | "em_tratamento"
  | "justificada"
  | "resolvida"
  | "encerrada";
export type Modulo = "caixa" | "estoque" | "geral";

export const configuracoes = pgTable("configuracoes", {
  chave: text("chave").primaryKey(),
  valor: jsonb("valor").$type<unknown>().notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoPor: integer("atualizado_por"),
});

export const calendarios = pgTable("calendarios_operacionais", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  descricao: text("descricao"),
  diasSemana: jsonb("dias_semana").$type<number[]>().notNull(),
  ativo: boolean("ativo").notNull().default(true),
  padrao: boolean("padrao").notNull().default(false),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const empresas = pgTable(
  "empresas",
  {
    id: serial("id").primaryKey(),
    codigo: text("codigo").notNull(),
    nomeFantasia: text("nome_fantasia").notNull(),
    razaoSocial: text("razao_social"),
    cnpj: text("cnpj"),
    telefone: text("telefone"),
    email: text("email"),
    endereco: text("endereco"),
    cidade: text("cidade"),
    estado: text("estado"),
    responsavelNome: text("responsavel_nome"),
    responsavelContato: text("responsavel_contato"),
    dataInicio: date("data_inicio"),
    ativo: boolean("ativo").notNull().default(true),
    observacoes: text("observacoes"),
    modulos: jsonb("modulos").$type<ModulosEmpresa>().notNull(),
    calendarioId: integer("calendario_id"),
    empresaPaiId: integer("empresa_pai_id"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("empresas_ativo_idx").on(t.ativo)],
);

export const produtos = pgTable(
  "produtos",
  {
    id: serial("id").primaryKey(),
    codigoInterno: text("codigo_interno").notNull(),
    codigoExterno: text("codigo_externo"),
    nome: text("nome").notNull(),
    descricao: text("descricao"),
    categoria: text("categoria"),
    unidade: text("unidade").notNull().default("UN"),
    casasDecimais: integer("casas_decimais").notNull().default(0),
    ativo: boolean("ativo").notNull().default(true),
    observacoes: text("observacoes"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("produtos_codigo_interno_uidx").on(t.codigoInterno)],
);

export const empresaProdutos = pgTable(
  "empresa_produtos",
  {
    id: serial("id").primaryKey(),
    empresaId: integer("empresa_id").notNull(),
    produtoId: integer("produto_id").notNull(),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("empresa_produtos_uidx").on(t.empresaId, t.produtoId)],
);

export const usuarios = pgTable(
  "usuarios",
  {
    id: serial("id").primaryKey(),
    nome: text("nome").notNull(),
    email: text("email").notNull(),
    telefone: text("telefone"),
    senhaHash: text("senha_hash"),
    ativo: boolean("ativo").notNull().default(true),
    todasEmpresas: boolean("todas_empresas").notNull().default(false),
    emailVerificadoEm: timestamp("email_verificado_em", { withTimezone: true }),
    ultimoAcessoEm: timestamp("ultimo_acesso_em", { withTimezone: true }),
    conviteTokenHash: text("convite_token_hash"),
    conviteExpiraEm: timestamp("convite_expira_em", { withTimezone: true }),
    resetTokenHash: text("reset_token_hash"),
    resetExpiraEm: timestamp("reset_expira_em", { withTimezone: true }),
    tema: text("tema").notNull().default("light"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("usuarios_email_lower_uidx").on(t.email)],
);

export const perfis = pgTable("perfis", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  descricao: text("descricao"),
  sistema: boolean("sistema").notNull().default(false),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const permissoes = pgTable("permissoes", {
  id: serial("id").primaryKey(),
  chave: text("chave").notNull(),
  modulo: text("modulo").notNull(),
  acao: text("acao").notNull(),
  descricao: text("descricao").notNull(),
});

export const perfilPermissoes = pgTable(
  "perfil_permissoes",
  {
    perfilId: integer("perfil_id").notNull(),
    permissaoId: integer("permissao_id").notNull(),
  },
  (t) => [uniqueIndex("perfil_permissoes_pk").on(t.perfilId, t.permissaoId)],
);

export const usuarioPerfis = pgTable(
  "usuario_perfis",
  {
    usuarioId: integer("usuario_id").notNull(),
    perfilId: integer("perfil_id").notNull(),
  },
  (t) => [uniqueIndex("usuario_perfis_pk").on(t.usuarioId, t.perfilId)],
);

export const usuarioEmpresas = pgTable(
  "usuario_empresas",
  {
    usuarioId: integer("usuario_id").notNull(),
    empresaId: integer("empresa_id").notNull(),
  },
  (t) => [uniqueIndex("usuario_empresas_pk").on(t.usuarioId, t.empresaId)],
);

export const sessoes = pgTable("sessoes", {
  id: text("id").primaryKey(),
  usuarioId: integer("usuario_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  ultimoAcessoEm: timestamp("ultimo_acesso_em", { withTimezone: true }).notNull().defaultNow(),
  ip: text("ip"),
  userAgent: text("user_agent"),
  revogadaEm: timestamp("revogada_em", { withTimezone: true }),
});

export const tentativasLogin = pgTable("tentativas_login", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  email: text("email"),
  ip: text("ip"),
  sucesso: boolean("sucesso").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const excecoesCalendario = pgTable("excecoes_calendario", {
  id: serial("id").primaryKey(),
  calendarioId: integer("calendario_id").notNull(),
  empresaId: integer("empresa_id"),
  data: date("data").notNull(),
  tipo: text("tipo").notNull(),
  descricao: text("descricao"),
  criadoPor: integer("criado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const conferenciasPrevistas = pgTable("conferencias_previstas", {
  id: serial("id").primaryKey(),
  empresaId: integer("empresa_id").notNull(),
  modulo: text("modulo").$type<"caixa" | "estoque">().notNull(),
  data: date("data").notNull(),
  origem: text("origem").notNull().default("calendario"),
  concluidaEm: timestamp("concluida_em", { withTimezone: true }),
  suspensaEm: timestamp("suspensa_em", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const fechamentos = pgTable("fechamentos", {
  id: serial("id").primaryKey(),
  empresaId: integer("empresa_id"),
  modulo: text("modulo").$type<Modulo>().notNull(),
  tipo: text("tipo").$type<"diario" | "mensal">().notNull(),
  dataInicio: date("data_inicio").notNull(),
  dataFim: date("data_fim").notNull(),
  status: text("status").$type<"fechado" | "reaberto">().notNull(),
  resumo: jsonb("resumo").$type<Record<string, unknown>>(),
  fechadoPor: integer("fechado_por"),
  fechadoEm: timestamp("fechado_em", { withTimezone: true }),
  reabertoPor: integer("reaberto_por"),
  reabertoEm: timestamp("reaberto_em", { withTimezone: true }),
  justificativa: text("justificativa"),
  criadoPor: integer("criado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const livroCaixa = pgTable("livro_caixa", {
  id: serial("id").primaryKey(),
  empresaId: integer("empresa_id").notNull(),
  data: date("data").notNull(),
  saldoInicial: numeric("saldo_inicial", { precision: 18, scale: 2 }),
  vendas: numeric("vendas", { precision: 18, scale: 2 }),
  recebimentos: numeric("recebimentos", { precision: 18, scale: 2 }),
  repasses: numeric("repasses", { precision: 18, scale: 2 }),
  despesas: numeric("despesas", { precision: 18, scale: 2 }),
  saldoFinal: numeric("saldo_final", { precision: 18, scale: 2 }),
  declarado: numeric("declarado", { precision: 18, scale: 2 }),
  diferenca: numeric("diferenca", { precision: 18, scale: 2 }),
  resultado: text("resultado").$type<ResultadoCaixa>().notNull(),
  situacaoOperacional: text("situacao_operacional").$type<SituacaoOperacional>().notNull(),
  origemInfo: text("origem_info"),
  observacoes: text("observacoes"),
  criadoPor: integer("criado_por"),
  atualizadoPor: integer("atualizado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  versao: integer("versao").notNull().default(1),
  fechamentoId: integer("fechamento_id"),
  origemArquivo: text("origem_arquivo"),
  origemAba: text("origem_aba"),
  origemLinha: integer("origem_linha"),
  importacaoId: integer("importacao_id"),
});

export const conferenciasEstoque = pgTable("conferencias_estoque", {
  id: serial("id").primaryKey(),
  empresaId: integer("empresa_id").notNull(),
  produtoId: integer("produto_id").notNull(),
  data: date("data").notNull(),
  unidade: text("unidade").notNull(),
  estoqueFisico: numeric("estoque_fisico", { precision: 18, scale: 3 }),
  estoqueSistema: numeric("estoque_sistema", { precision: 18, scale: 3 }),
  diferenca: numeric("diferenca", { precision: 18, scale: 3 }),
  situacao: text("situacao").$type<SituacaoEstoque>().notNull(),
  classificacao: text("classificacao").$type<ClassificacaoEstoque>().notNull(),
  observacoes: text("observacoes"),
  origemInfo: text("origem_info"),
  criadoPor: integer("criado_por"),
  atualizadoPor: integer("atualizado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  versao: integer("versao").notNull().default(1),
  fechamentoId: integer("fechamento_id"),
  origemArquivo: text("origem_arquivo"),
  origemAba: text("origem_aba"),
  origemLinha: integer("origem_linha"),
  importacaoId: integer("importacao_id"),
});

export const divergencias = pgTable("divergencias", {
  id: serial("id").primaryKey(),
  numero: text("numero").notNull(),
  tipo: text("tipo").$type<TipoDivergencia>().notNull(),
  empresaId: integer("empresa_id").notNull(),
  dataRef: date("data_ref").notNull(),
  livroCaixaId: integer("livro_caixa_id"),
  conferenciaEstoqueId: integer("conferencia_estoque_id"),
  produtoId: integer("produto_id"),
  valorDiferenca: numeric("valor_diferenca", { precision: 18, scale: 3 }).notNull(),
  situacao: text("situacao").$type<SituacaoDivergencia>().notNull(),
  responsavelId: integer("responsavel_id"),
  descricao: text("descricao"),
  justificativa: text("justificativa"),
  correcao: text("correcao"),
  abertaEm: timestamp("aberta_em", { withTimezone: true }).notNull().defaultNow(),
  resolvidaEm: timestamp("resolvida_em", { withTimezone: true }),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const historicoDivergencias = pgTable("historico_divergencias", {
  id: serial("id").primaryKey(),
  divergenciaId: integer("divergencia_id").notNull(),
  situacaoAnterior: text("situacao_anterior"),
  situacaoNova: text("situacao_nova"),
  observacao: text("observacao"),
  usuarioId: integer("usuario_id"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const anexos = pgTable("anexos", {
  id: serial("id").primaryKey(),
  entidade: text("entidade").notNull(),
  entidadeId: integer("entidade_id").notNull(),
  nomeOriginal: text("nome_original").notNull(),
  arquivo: text("arquivo").notNull(),
  mime: text("mime").notNull(),
  tamanho: integer("tamanho").notNull(),
  criadoPor: integer("criado_por"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const notificacoes = pgTable("notificacoes", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuario_id").notNull(),
  empresaId: integer("empresa_id"),
  tipo: text("tipo").notNull(),
  titulo: text("titulo").notNull(),
  mensagem: text("mensagem").notNull(),
  link: text("link"),
  chave: text("chave"),
  lidaEm: timestamp("lida_em", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const preferenciasUsuario = pgTable("preferencias_usuario", {
  usuarioId: integer("usuario_id").primaryKey(),
  emailAtivo: boolean("email_ativo").notNull().default(false),
  tipos: jsonb("tipos").$type<Record<string, boolean>>().notNull(),
  frequencia: text("frequencia").$type<"imediata" | "diaria" | "semanal">().notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const importacoes = pgTable("importacoes", {
  id: serial("id").primaryKey(),
  tipo: text("tipo").$type<"livro_caixa" | "estoque">().notNull(),
  arquivoNome: text("arquivo_nome").notNull(),
  arquivoCaminho: text("arquivo_caminho"),
  status: text("status").$type<"rascunho" | "validado" | "concluido" | "falhou" | "revertido">().notNull(),
  totalLinhas: integer("total_linhas").notNull().default(0),
  importados: integer("importados").notNull().default(0),
  ignorados: integer("ignorados").notNull().default(0),
  erros: integer("erros").notNull().default(0),
  resumo: jsonb("resumo").$type<Record<string, unknown>>(),
  mapeamento: jsonb("mapeamento").$type<Record<string, unknown>>(),
  usuarioId: integer("usuario_id"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  concluidoEm: timestamp("concluido_em", { withTimezone: true }),
  revertidoEm: timestamp("revertido_em", { withTimezone: true }),
});

export const importacaoRegistros = pgTable("importacao_registros", {
  id: serial("id").primaryKey(),
  importacaoId: integer("importacao_id").notNull(),
  linha: integer("linha").notNull(),
  dados: jsonb("dados").$type<Record<string, unknown>>().notNull(),
  status: text("status").notNull(),
  erro: text("erro"),
  entidade: text("entidade"),
  entidadeId: integer("entidade_id"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const logsAuditoria = pgTable("logs_auditoria", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  usuarioId: integer("usuario_id"),
  empresaId: integer("empresa_id"),
  modulo: text("modulo").notNull(),
  acao: text("acao").notNull(),
  entidade: text("entidade"),
  entidadeId: text("entidade_id"),
  valoresAntes: jsonb("valores_antes").$type<Record<string, unknown> | null>(),
  valoresDepois: jsonb("valores_depois").$type<Record<string, unknown> | null>(),
  justificativa: text("justificativa"),
  ip: text("ip"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const rascunhos = pgTable("rascunhos", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuario_id").notNull(),
  escopo: text("escopo").notNull(),
  chave: text("chave").notNull(),
  dados: jsonb("dados").$type<unknown>().notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
});
