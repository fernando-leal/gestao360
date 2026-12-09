-- Gestão360 — Estrutura inicial do banco (PostgreSQL / PGlite)
-- Todas as tabelas usam integridade referencial e índices para consultas operacionais.

CREATE TABLE IF NOT EXISTS configuracoes (
  chave text PRIMARY KEY,
  valor jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por integer
);

CREATE TABLE IF NOT EXISTS calendarios_operacionais (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  descricao text,
  dias_semana jsonb NOT NULL DEFAULT '[1,2,3,4,5,6]'::jsonb,
  ativo boolean NOT NULL DEFAULT true,
  padrao boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS empresas (
  id serial PRIMARY KEY,
  codigo text NOT NULL,
  nome_fantasia text NOT NULL,
  razao_social text,
  cnpj text,
  telefone text,
  email text,
  endereco text,
  cidade text,
  estado text,
  responsavel_nome text,
  responsavel_contato text,
  data_inicio date,
  ativo boolean NOT NULL DEFAULT true,
  observacoes text,
  modulos jsonb NOT NULL DEFAULT '{"caixa": true, "estoque": true}'::jsonb,
  calendario_id integer REFERENCES calendarios_operacionais(id),
  empresa_pai_id integer REFERENCES empresas(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS empresas_codigo_uidx ON empresas (codigo);
CREATE UNIQUE INDEX IF NOT EXISTS empresas_cnpj_uidx ON empresas (cnpj) WHERE cnpj IS NOT NULL AND cnpj <> '';
CREATE INDEX IF NOT EXISTS empresas_ativo_idx ON empresas (ativo);

CREATE TABLE IF NOT EXISTS produtos (
  id serial PRIMARY KEY,
  codigo_interno text NOT NULL,
  codigo_externo text,
  nome text NOT NULL,
  descricao text,
  categoria text,
  unidade text NOT NULL DEFAULT 'UN',
  casas_decimais integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  observacoes text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT produtos_casas_decimais_check CHECK (casas_decimais BETWEEN 0 AND 4)
);
CREATE UNIQUE INDEX IF NOT EXISTS produtos_codigo_interno_uidx ON produtos (codigo_interno);
CREATE INDEX IF NOT EXISTS produtos_nome_idx ON produtos (lower(nome));
CREATE INDEX IF NOT EXISTS produtos_ativo_idx ON produtos (ativo);

CREATE TABLE IF NOT EXISTS empresa_produtos (
  id serial PRIMARY KEY,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
  produto_id integer NOT NULL REFERENCES produtos(id) ON DELETE RESTRICT,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT empresa_produtos_uidx UNIQUE (empresa_id, produto_id)
);
CREATE INDEX IF NOT EXISTS empresa_produtos_empresa_idx ON empresa_produtos (empresa_id);

CREATE TABLE IF NOT EXISTS usuarios (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  email text NOT NULL,
  telefone text,
  senha_hash text,
  ativo boolean NOT NULL DEFAULT true,
  todas_empresas boolean NOT NULL DEFAULT false,
  email_verificado_em timestamptz,
  ultimo_acesso_em timestamptz,
  convite_token_hash text,
  convite_expira_em timestamptz,
  reset_token_hash text,
  reset_expira_em timestamptz,
  tema text NOT NULL DEFAULT 'light',
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT usuarios_tema_check CHECK (tema IN ('light', 'dark'))
);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_lower_uidx ON usuarios (lower(email));
CREATE INDEX IF NOT EXISTS usuarios_ativo_idx ON usuarios (ativo);

CREATE TABLE IF NOT EXISTS perfis (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  descricao text,
  sistema boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS perfis_nome_uidx ON perfis (lower(nome));

CREATE TABLE IF NOT EXISTS permissoes (
  id serial PRIMARY KEY,
  chave text NOT NULL,
  modulo text NOT NULL,
  acao text NOT NULL,
  descricao text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS permissoes_chave_uidx ON permissoes (chave);

CREATE TABLE IF NOT EXISTS perfil_permissoes (
  perfil_id integer NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  permissao_id integer NOT NULL REFERENCES permissoes(id) ON DELETE CASCADE,
  PRIMARY KEY (perfil_id, permissao_id)
);

CREATE TABLE IF NOT EXISTS usuario_perfis (
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  perfil_id integer NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  PRIMARY KEY (usuario_id, perfil_id)
);

CREATE TABLE IF NOT EXISTS usuario_empresas (
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  PRIMARY KEY (usuario_id, empresa_id)
);

CREATE TABLE IF NOT EXISTS sessoes (
  id text PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz NOT NULL,
  ultimo_acesso_em timestamptz NOT NULL DEFAULT now(),
  ip text,
  user_agent text,
  revogada_em timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS sessoes_token_hash_uidx ON sessoes (token_hash);
CREATE INDEX IF NOT EXISTS sessoes_usuario_idx ON sessoes (usuario_id);

CREATE TABLE IF NOT EXISTS tentativas_login (
  id bigserial PRIMARY KEY,
  email text,
  ip text,
  sucesso boolean NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tentativas_login_email_idx ON tentativas_login (lower(email), criado_em);

CREATE TABLE IF NOT EXISTS excecoes_calendario (
  id serial PRIMARY KEY,
  calendario_id integer NOT NULL REFERENCES calendarios_operacionais(id) ON DELETE CASCADE,
  empresa_id integer REFERENCES empresas(id) ON DELETE CASCADE,
  data date NOT NULL,
  tipo text NOT NULL,
  descricao text,
  criado_por integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT excecoes_tipo_check CHECK (tipo IN ('feriado', 'sem_expediente', 'extraordinaria', 'suspensao'))
);
CREATE UNIQUE INDEX IF NOT EXISTS excecoes_calendario_uidx ON excecoes_calendario (calendario_id, COALESCE(empresa_id, 0), data, tipo);
CREATE INDEX IF NOT EXISTS excecoes_data_idx ON excecoes_calendario (data);

CREATE TABLE IF NOT EXISTS conferencias_previstas (
  id serial PRIMARY KEY,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
  modulo text NOT NULL,
  data date NOT NULL,
  origem text NOT NULL DEFAULT 'calendario',
  concluida_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conferencias_previstas_modulo_check CHECK (modulo IN ('caixa', 'estoque')),
  CONSTRAINT conferencias_previstas_uidx UNIQUE (empresa_id, modulo, data)
);
CREATE INDEX IF NOT EXISTS conferencias_previstas_data_idx ON conferencias_previstas (data, modulo);
CREATE INDEX IF NOT EXISTS conferencias_previstas_empresa_idx ON conferencias_previstas (empresa_id, data);

CREATE TABLE IF NOT EXISTS fechamentos (
  id serial PRIMARY KEY,
  empresa_id integer REFERENCES empresas(id) ON DELETE RESTRICT,
  modulo text NOT NULL,
  tipo text NOT NULL,
  data_inicio date NOT NULL,
  data_fim date NOT NULL,
  status text NOT NULL DEFAULT 'fechado',
  resumo jsonb,
  fechado_por integer REFERENCES usuarios(id),
  fechado_em timestamptz,
  reaberto_por integer REFERENCES usuarios(id),
  reaberto_em timestamptz,
  justificativa text,
  criado_por integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fechamentos_modulo_check CHECK (modulo IN ('caixa', 'estoque', 'geral')),
  CONSTRAINT fechamentos_tipo_check CHECK (tipo IN ('diario', 'mensal')),
  CONSTRAINT fechamentos_status_check CHECK (status IN ('fechado', 'reaberto'))
);
CREATE INDEX IF NOT EXISTS fechamentos_periodo_idx ON fechamentos (data_inicio, data_fim);
CREATE INDEX IF NOT EXISTS fechamentos_empresa_idx ON fechamentos (empresa_id, data_inicio);

CREATE TABLE IF NOT EXISTS livro_caixa (
  id serial PRIMARY KEY,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
  data date NOT NULL,
  saldo_inicial numeric(18,2),
  vendas numeric(18,2),
  recebimentos numeric(18,2),
  repasses numeric(18,2),
  despesas numeric(18,2),
  saldo_final numeric(18,2),
  declarado numeric(18,2),
  diferenca numeric(18,2),
  resultado text NOT NULL DEFAULT 'pendente',
  situacao_operacional text NOT NULL DEFAULT 'nao_iniciado',
  origem_info text,
  observacoes text,
  criado_por integer REFERENCES usuarios(id),
  atualizado_por integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  versao integer NOT NULL DEFAULT 1,
  fechamento_id integer REFERENCES fechamentos(id),
  origem_arquivo text,
  origem_aba text,
  origem_linha integer,
  importacao_id integer,
  CONSTRAINT livro_caixa_resultado_check CHECK (resultado IN ('pendente', 'sem_divergencia', 'falta', 'sobra')),
  CONSTRAINT livro_caixa_situacao_check CHECK (situacao_operacional IN ('nao_iniciado', 'em_preenchimento', 'aguardando_conferencia', 'em_analise', 'concluido', 'fechado', 'reaberto')),
  CONSTRAINT livro_caixa_uidx UNIQUE (empresa_id, data)
);
CREATE INDEX IF NOT EXISTS livro_caixa_data_idx ON livro_caixa (data);
CREATE INDEX IF NOT EXISTS livro_caixa_empresa_data_idx ON livro_caixa (empresa_id, data DESC);
CREATE INDEX IF NOT EXISTS livro_caixa_resultado_idx ON livro_caixa (resultado, data);
CREATE INDEX IF NOT EXISTS livro_caixa_fechamento_idx ON livro_caixa (fechamento_id);

CREATE TABLE IF NOT EXISTS conferencias_estoque (
  id serial PRIMARY KEY,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
  produto_id integer NOT NULL REFERENCES produtos(id) ON DELETE RESTRICT,
  data date NOT NULL,
  unidade text NOT NULL,
  estoque_fisico numeric(18,3),
  estoque_sistema numeric(18,3),
  diferenca numeric(18,3),
  situacao text NOT NULL DEFAULT 'pendente',
  classificacao text NOT NULL DEFAULT 'pendente',
  observacoes text,
  origem_info text,
  criado_por integer REFERENCES usuarios(id),
  atualizado_por integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  versao integer NOT NULL DEFAULT 1,
  fechamento_id integer REFERENCES fechamentos(id),
  origem_arquivo text,
  origem_aba text,
  origem_linha integer,
  importacao_id integer,
  CONSTRAINT conferencias_estoque_situacao_check CHECK (situacao IN ('ok', 'divergente', 'pendente')),
  CONSTRAINT conferencias_estoque_classificacao_check CHECK (classificacao IN ('sem_divergencia', 'falta', 'sobra', 'pendente')),
  CONSTRAINT conferencias_estoque_uidx UNIQUE (empresa_id, produto_id, data),
  CONSTRAINT conferencias_estoque_fisico_check CHECK (estoque_fisico IS NULL OR estoque_fisico >= 0)
);
CREATE INDEX IF NOT EXISTS conferencias_estoque_data_idx ON conferencias_estoque (data);
CREATE INDEX IF NOT EXISTS conferencias_estoque_empresa_data_idx ON conferencias_estoque (empresa_id, data DESC);
CREATE INDEX IF NOT EXISTS conferencias_estoque_produto_idx ON conferencias_estoque (produto_id, data);
CREATE INDEX IF NOT EXISTS conferencias_estoque_situacao_idx ON conferencias_estoque (situacao, data);
CREATE INDEX IF NOT EXISTS conferencias_estoque_fechamento_idx ON conferencias_estoque (fechamento_id);

CREATE TABLE IF NOT EXISTS divergencias (
  id serial PRIMARY KEY,
  numero text NOT NULL,
  tipo text NOT NULL,
  empresa_id integer NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
  data_ref date NOT NULL,
  livro_caixa_id integer REFERENCES livro_caixa(id) ON DELETE CASCADE,
  conferencia_estoque_id integer REFERENCES conferencias_estoque(id) ON DELETE CASCADE,
  produto_id integer REFERENCES produtos(id) ON DELETE SET NULL,
  valor_diferenca numeric(18,3) NOT NULL,
  situacao text NOT NULL DEFAULT 'identificada',
  responsavel_id integer REFERENCES usuarios(id),
  descricao text,
  justificativa text,
  correcao text,
  aberta_em timestamptz NOT NULL DEFAULT now(),
  resolvida_em timestamptz,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT divergencias_tipo_check CHECK (tipo IN ('financeira', 'estoque')),
  CONSTRAINT divergencias_situacao_check CHECK (situacao IN ('identificada', 'aguardando_analise', 'aguardando_retorno', 'em_tratamento', 'justificada', 'resolvida', 'encerrada'))
);
CREATE UNIQUE INDEX IF NOT EXISTS divergencias_numero_uidx ON divergencias (numero);
CREATE UNIQUE INDEX IF NOT EXISTS divergencias_caixa_uidx ON divergencias (livro_caixa_id) WHERE livro_caixa_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS divergencias_estoque_uidx ON divergencias (conferencia_estoque_id) WHERE conferencia_estoque_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS divergencias_situacao_idx ON divergencias (situacao, data_ref DESC);
CREATE INDEX IF NOT EXISTS divergencias_empresa_idx ON divergencias (empresa_id, data_ref DESC);

CREATE TABLE IF NOT EXISTS historico_divergencias (
  id serial PRIMARY KEY,
  divergencia_id integer NOT NULL REFERENCES divergencias(id) ON DELETE CASCADE,
  situacao_anterior text,
  situacao_nova text,
  observacao text,
  usuario_id integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS historico_divergencias_div_idx ON historico_divergencias (divergencia_id, criado_em);

CREATE TABLE IF NOT EXISTS anexos (
  id serial PRIMARY KEY,
  entidade text NOT NULL,
  entidade_id integer NOT NULL,
  nome_original text NOT NULL,
  arquivo text NOT NULL,
  mime text NOT NULL,
  tamanho integer NOT NULL,
  criado_por integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anexos_entidade_idx ON anexos (entidade, entidade_id);

CREATE TABLE IF NOT EXISTS notificacoes (
  id serial PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  empresa_id integer REFERENCES empresas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  titulo text NOT NULL,
  mensagem text NOT NULL,
  link text,
  chave text,
  lida_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS notificacoes_usuario_chave_uidx ON notificacoes (usuario_id, chave) WHERE chave IS NOT NULL;
CREATE INDEX IF NOT EXISTS notificacoes_usuario_idx ON notificacoes (usuario_id, lida_em, criado_em DESC);

CREATE TABLE IF NOT EXISTS preferencias_usuario (
  usuario_id integer PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  email_ativo boolean NOT NULL DEFAULT false,
  tipos jsonb NOT NULL DEFAULT '{}'::jsonb,
  frequencia text NOT NULL DEFAULT 'diaria',
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT preferencias_frequencia_check CHECK (frequencia IN ('imediata', 'diaria', 'semanal'))
);

CREATE TABLE IF NOT EXISTS importacoes (
  id serial PRIMARY KEY,
  tipo text NOT NULL,
  arquivo_nome text NOT NULL,
  arquivo_caminho text,
  status text NOT NULL DEFAULT 'rascunho',
  total_linhas integer NOT NULL DEFAULT 0,
  importados integer NOT NULL DEFAULT 0,
  ignorados integer NOT NULL DEFAULT 0,
  erros integer NOT NULL DEFAULT 0,
  resumo jsonb,
  mapeamento jsonb,
  usuario_id integer REFERENCES usuarios(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  concluido_em timestamptz,
  revertido_em timestamptz,
  CONSTRAINT importacoes_tipo_check CHECK (tipo IN ('livro_caixa', 'estoque')),
  CONSTRAINT importacoes_status_check CHECK (status IN ('rascunho', 'validado', 'concluido', 'falhou', 'revertido'))
);
CREATE INDEX IF NOT EXISTS importacoes_status_idx ON importacoes (status, criado_em DESC);

CREATE TABLE IF NOT EXISTS importacao_registros (
  id serial PRIMARY KEY,
  importacao_id integer NOT NULL REFERENCES importacoes(id) ON DELETE CASCADE,
  linha integer NOT NULL,
  dados jsonb NOT NULL,
  status text NOT NULL,
  erro text,
  entidade text,
  entidade_id integer,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS importacao_registros_imp_idx ON importacao_registros (importacao_id, status);

CREATE TABLE IF NOT EXISTS logs_auditoria (
  id bigserial PRIMARY KEY,
  usuario_id integer REFERENCES usuarios(id),
  empresa_id integer REFERENCES empresas(id),
  modulo text NOT NULL,
  acao text NOT NULL,
  entidade text,
  entidade_id text,
  valores_antes jsonb,
  valores_depois jsonb,
  justificativa text,
  ip text,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS logs_auditoria_criado_idx ON logs_auditoria (criado_em DESC);
CREATE INDEX IF NOT EXISTS logs_auditoria_usuario_idx ON logs_auditoria (usuario_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS logs_auditoria_empresa_idx ON logs_auditoria (empresa_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS logs_auditoria_modulo_idx ON logs_auditoria (modulo, acao);

CREATE TABLE IF NOT EXISTS rascunhos (
  id serial PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  escopo text NOT NULL,
  chave text NOT NULL,
  dados jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rascunhos_uidx UNIQUE (usuario_id, escopo, chave)
);
