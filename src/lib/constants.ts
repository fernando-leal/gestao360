export type NavChild = {
  label: string;
  href: string;
  perm: string | string[];
};

export type NavItem = {
  label: string;
  href?: string;
  icon: string;
  perm?: string | string[];
  children?: NavChild[];
};

export type NavGroup = {
  categoria: string;
  itens: NavItem[];
};

export const NAV: NavGroup[] = [
  {
    categoria: "Visão geral",
    itens: [
      { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard", perm: "dashboard.ver" },
      { label: "Minha rotina", href: "/minha-rotina", icon: "ListChecks", perm: "rotina.ver" },
      { label: "Calendário operacional", href: "/calendario", icon: "CalendarDays", perm: "calendario.ver" },
    ],
  },
  {
    categoria: "Gestão operacional",
    itens: [
      { label: "Empresas e lojas", href: "/empresas", icon: "Building2", perm: "empresas.ver" },
      {
        label: "Livro caixa",
        icon: "Wallet",
        perm: ["caixa.ver", "caixa.lancar"],
        children: [
          { label: "Lançamento diário", href: "/caixa/lancamento", perm: ["caixa.lancar", "caixa.editar"] },
          { label: "Conferência de caixa", href: "/caixa/conferencia", perm: "caixa.ver" },
          { label: "Faltas e sobras", href: "/caixa/faltas-sobras", perm: "caixa.ver" },
          { label: "Fechamentos", href: "/caixa/fechamentos", perm: "fechamentos.ver" },
          { label: "Histórico", href: "/caixa/historico", perm: "caixa.ver" },
        ],
      },
      {
        label: "Estoque",
        icon: "Boxes",
        perm: ["estoque.ver", "estoque.lancar"],
        children: [
          { label: "Conferência diária", href: "/estoque/conferencia", perm: ["estoque.lancar", "estoque.editar"] },
          { label: "Divergências de estoque", href: "/estoque/divergencias", perm: "estoque.ver" },
          { label: "Pendências de conferência", href: "/estoque/pendencias", perm: "estoque.ver" },
          { label: "Histórico", href: "/estoque/historico", perm: "estoque.ver" },
        ],
      },
      { label: "Produtos", href: "/produtos", icon: "Package", perm: "produtos.ver" },
    ],
  },
  {
    categoria: "Acompanhamento",
    itens: [
      { label: "Central de divergências", href: "/divergencias", icon: "TriangleAlert", perm: "divergencias.ver" },
      { label: "Central de pendências", href: "/pendencias", icon: "ClipboardList", perm: "pendencias.ver" },
      { label: "Notificações", href: "/notificacoes", icon: "Bell", perm: "notificacoes.ver" },
    ],
  },
  {
    categoria: "Relatórios",
    itens: [
      { label: "Relatórios financeiros", href: "/relatorios/financeiros", icon: "ChartColumn", perm: "relatorios.ver" },
      { label: "Relatórios de estoque", href: "/relatorios/estoque", icon: "ChartBar", perm: "relatorios.ver" },
      { label: "Relatórios por empresa", href: "/relatorios/empresas", icon: "Building", perm: "relatorios.ver" },
      { label: "Relatórios consolidados", href: "/relatorios/consolidados", icon: "ChartPie", perm: "relatorios.ver" },
    ],
  },
  {
    categoria: "Ferramentas",
    itens: [
      { label: "Importar planilhas", href: "/ferramentas/importar", icon: "Upload", perm: "importacoes.executar" },
      { label: "Exportar informações", href: "/ferramentas/exportar", icon: "Download", perm: "relatorios.exportar" },
      { label: "Histórico de importações", href: "/ferramentas/importacoes", icon: "History", perm: "importacoes.ver" },
    ],
  },
  {
    categoria: "Administração",
    itens: [
      { label: "Usuários", href: "/admin/usuarios", icon: "Users", perm: "usuarios.ver" },
      { label: "Perfis de acesso", href: "/admin/perfis", icon: "ShieldCheck", perm: "perfis.ver" },
      { label: "Logs de auditoria", href: "/admin/auditoria", icon: "ScrollText", perm: "auditoria.ver" },
      { label: "Configurações", href: "/admin/configuracoes", icon: "Settings", perm: "configuracoes.ver" },
    ],
  },
];

export const PERMISSOES_CATALOGO = [
  { chave: "dashboard.ver", modulo: "Dashboard", acao: "Visualizar", descricao: "Visualizar dashboard gerencial" },
  { chave: "rotina.ver", modulo: "Minha rotina", acao: "Visualizar", descricao: "Visualizar rotina diária" },
  { chave: "calendario.ver", modulo: "Calendário", acao: "Visualizar", descricao: "Visualizar calendário operacional" },
  { chave: "calendario.gerenciar", modulo: "Calendário", acao: "Gerenciar", descricao: "Criar calendários, feriados e exceções" },
  { chave: "empresas.ver", modulo: "Empresas", acao: "Visualizar", descricao: "Visualizar empresas e lojas" },
  { chave: "empresas.criar", modulo: "Empresas", acao: "Cadastrar", descricao: "Cadastrar empresas" },
  { chave: "empresas.editar", modulo: "Empresas", acao: "Editar", descricao: "Editar empresas" },
  { chave: "empresas.inativar", modulo: "Empresas", acao: "Inativar", descricao: "Inativar empresas" },
  { chave: "produtos.ver", modulo: "Produtos", acao: "Visualizar", descricao: "Visualizar produtos" },
  { chave: "produtos.criar", modulo: "Produtos", acao: "Cadastrar", descricao: "Cadastrar produtos" },
  { chave: "produtos.editar", modulo: "Produtos", acao: "Editar", descricao: "Editar e replicar produtos" },
  { chave: "produtos.inativar", modulo: "Produtos", acao: "Inativar", descricao: "Inativar produtos" },
  { chave: "produtos.importar", modulo: "Produtos", acao: "Importar", descricao: "Importar produtos" },
  { chave: "caixa.ver", modulo: "Livro caixa", acao: "Visualizar", descricao: "Visualizar livro caixa" },
  { chave: "caixa.lancar", modulo: "Livro caixa", acao: "Cadastrar", descricao: "Lançar livro caixa" },
  { chave: "caixa.editar", modulo: "Livro caixa", acao: "Editar", descricao: "Editar lançamentos de caixa" },
  { chave: "caixa.aprovar", modulo: "Livro caixa", acao: "Aprovar", descricao: "Conferir e aprovar caixa" },
  { chave: "caixa.fechar", modulo: "Livro caixa", acao: "Fechar", descricao: "Fechar caixa" },
  { chave: "caixa.reabrir", modulo: "Livro caixa", acao: "Reabrir", descricao: "Reabrir caixa" },
  { chave: "caixa.importar", modulo: "Livro caixa", acao: "Importar", descricao: "Importar livro caixa" },
  { chave: "caixa.exportar", modulo: "Livro caixa", acao: "Exportar", descricao: "Exportar livro caixa" },
  { chave: "estoque.ver", modulo: "Estoque", acao: "Visualizar", descricao: "Visualizar conferências de estoque" },
  { chave: "estoque.lancar", modulo: "Estoque", acao: "Cadastrar", descricao: "Lançar conferência de estoque" },
  { chave: "estoque.editar", modulo: "Estoque", acao: "Editar", descricao: "Editar conferências de estoque" },
  { chave: "estoque.aprovar", modulo: "Estoque", acao: "Aprovar", descricao: "Aprovar conferências de estoque" },
  { chave: "estoque.fechar", modulo: "Estoque", acao: "Fechar", descricao: "Fechar estoque" },
  { chave: "estoque.reabrir", modulo: "Estoque", acao: "Reabrir", descricao: "Reabrir estoque" },
  { chave: "estoque.importar", modulo: "Estoque", acao: "Importar", descricao: "Importar estoque" },
  { chave: "estoque.exportar", modulo: "Estoque", acao: "Exportar", descricao: "Exportar estoque" },
  { chave: "divergencias.ver", modulo: "Divergências", acao: "Visualizar", descricao: "Visualizar divergências" },
  { chave: "divergencias.tratar", modulo: "Divergências", acao: "Editar", descricao: "Tratar divergências" },
  { chave: "divergencias.resolver", modulo: "Divergências", acao: "Aprovar", descricao: "Justificar e resolver divergências" },
  { chave: "pendencias.ver", modulo: "Pendências", acao: "Visualizar", descricao: "Visualizar central de pendências" },
  { chave: "notificacoes.ver", modulo: "Notificações", acao: "Visualizar", descricao: "Visualizar notificações" },
  { chave: "relatorios.ver", modulo: "Relatórios", acao: "Visualizar", descricao: "Visualizar relatórios" },
  { chave: "relatorios.exportar", modulo: "Relatórios", acao: "Exportar", descricao: "Exportar relatórios" },
  { chave: "importacoes.ver", modulo: "Importações", acao: "Visualizar", descricao: "Visualizar histórico de importações" },
  { chave: "importacoes.executar", modulo: "Importações", acao: "Importar", descricao: "Executar importações" },
  { chave: "importacoes.reverter", modulo: "Importações", acao: "Reabrir", descricao: "Reverter lotes de importação" },
  { chave: "fechamentos.ver", modulo: "Fechamentos", acao: "Visualizar", descricao: "Visualizar fechamentos" },
  { chave: "usuarios.ver", modulo: "Usuários", acao: "Visualizar", descricao: "Visualizar usuários" },
  { chave: "usuarios.gerenciar", modulo: "Usuários", acao: "Gerenciar", descricao: "Cadastrar e editar usuários" },
  { chave: "perfis.ver", modulo: "Perfis", acao: "Visualizar", descricao: "Visualizar perfis de acesso" },
  { chave: "perfis.gerenciar", modulo: "Perfis", acao: "Gerenciar", descricao: "Criar e editar perfis e permissões" },
  { chave: "auditoria.ver", modulo: "Auditoria", acao: "Consultar auditoria", descricao: "Consultar logs de auditoria" },
  { chave: "configuracoes.ver", modulo: "Configurações", acao: "Visualizar", descricao: "Visualizar configurações" },
  { chave: "configuracoes.gerenciar", modulo: "Configurações", acao: "Gerenciar", descricao: "Alterar configurações do sistema" },
  { chave: "anexos.enviar", modulo: "Anexos", acao: "Cadastrar", descricao: "Enviar anexos e evidências" },
] as const;

export const PERFIS_PADRAO: Record<string, string[]> = {
  Administrador: PERMISSOES_CATALOGO.map((p) => p.chave),
  "Gestor operacional": [
    "dashboard.ver",
    "rotina.ver",
    "calendario.ver",
    "empresas.ver",
    "produtos.ver",
    "caixa.ver",
    "caixa.lancar",
    "caixa.editar",
    "caixa.aprovar",
    "caixa.fechar",
    "caixa.exportar",
    "estoque.ver",
    "estoque.lancar",
    "estoque.editar",
    "estoque.aprovar",
    "estoque.fechar",
    "estoque.exportar",
    "divergencias.ver",
    "divergencias.tratar",
    "divergencias.resolver",
    "pendencias.ver",
    "notificacoes.ver",
    "relatorios.ver",
    "relatorios.exportar",
    "importacoes.ver",
    "fechamentos.ver",
    "anexos.enviar",
  ],
  Operador: [
    "dashboard.ver",
    "rotina.ver",
    "caixa.ver",
    "caixa.lancar",
    "estoque.ver",
    "estoque.lancar",
    "produtos.ver",
    "pendencias.ver",
    "notificacoes.ver",
    "anexos.enviar",
  ],
  Auditor: [
    "dashboard.ver",
    "rotina.ver",
    "empresas.ver",
    "produtos.ver",
    "caixa.ver",
    "estoque.ver",
    "divergencias.ver",
    "pendencias.ver",
    "notificacoes.ver",
    "relatorios.ver",
    "relatorios.exportar",
    "fechamentos.ver",
    "auditoria.ver",
  ],
  Consulta: ["dashboard.ver", "empresas.ver", "notificacoes.ver", "relatorios.ver"],
};

export const UNIDADES = ["UN", "KG", "G", "L", "ML", "CX", "FD", "PCT", "DZ", "M", "M²", "M³"];

export const ORIGENS_INFO = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "E-mail" },
  { value: "telefone", label: "Telefone" },
  { value: "excel", label: "Planilha Excel" },
  { value: "sistema_externo", label: "Sistema externo" },
  { value: "documento_fisico", label: "Documento físico" },
  { value: "outros", label: "Outros" },
];

export const RESULTADO_LABEL: Record<string, string> = {
  pendente: "Pendente",
  sem_divergencia: "Sem divergência",
  falta: "Falta",
  sobra: "Sobra",
};

export const SITUACAO_CAIXA_LABEL: Record<string, string> = {
  nao_iniciado: "Não iniciado",
  em_preenchimento: "Em preenchimento",
  aguardando_conferencia: "Aguardando conferência",
  em_analise: "Em análise",
  concluido: "Concluído",
  fechado: "Fechado",
  reaberto: "Reaberto",
};

export const SITUACAO_ESTOQUE_LABEL: Record<string, string> = {
  ok: "OK",
  divergente: "Divergente",
  pendente: "Pendente",
};

export const CLASSIFICACAO_ESTOQUE_LABEL: Record<string, string> = {
  sem_divergencia: "Sem divergência",
  falta: "Falta de estoque",
  sobra: "Sobra de estoque",
  pendente: "Conferência pendente",
};

export const SITUACAO_DIVERGENCIA_LABEL: Record<string, string> = {
  identificada: "Identificada",
  aguardando_analise: "Aguardando análise",
  aguardando_retorno: "Aguardando retorno da empresa",
  em_tratamento: "Em tratamento",
  justificada: "Justificada",
  resolvida: "Resolvida",
  encerrada: "Encerrada",
};

export const SITUACOES_DIVERGENCIA_ABERTAS = [
  "identificada",
  "aguardando_analise",
  "aguardando_retorno",
  "em_tratamento",
  "justificada",
];

export const DIAS_SEMANA = [
  { value: 1, label: "Segunda" },
  { value: 2, label: "Terça" },
  { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" },
  { value: 5, label: "Sexta" },
  { value: 6, label: "Sábado" },
  { value: 7, label: "Domingo" },
];

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];
