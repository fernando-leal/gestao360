# Gestão360 — Gestão Operacional Multiempresas

Aplicação em português-BR para acompanhar livro caixa, conferências de estoque, divergências e pendências por empresa. Datas operacionais seguem o fuso `America/Sao_Paulo`.

## Instalação

**Windows:** baixe o ZIP na página de [Releases](https://github.com/fernando-leal/gestao360/releases), extraia o conteúdo e execute `Instalar.cmd`. O [guia de instalação local](docs/instalacao-windows.md) explica como abrir o sistema e instalar atualizações preservando os dados. A instalação começa com um banco vazio.

As instruções abaixo são para o ambiente de desenvolvimento.

Use Node.js 22 e npm. No PowerShell:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

O navegador acessa `http://localhost:3000`. A migração SQL em `src/db/migrations/` é aplicada ao abrir o banco. Com o servidor parado, `npm run db:migrate` aplica e lista as migrações. Os scripts executados diretamente pelo `tsx` usam as variáveis exportadas no terminal; o Next.js também carrega `.env.local`. Se usar um caminho personalizado, configure `DATABASE_DIR` no terminal antes de executar os scripts.

### Demonstração

Em um banco separado e vazio, com o servidor parado, execute `npm run db:seed`. A carga inclui 12 empresas fictícias. O comando gera senhas novas e mostra os acessos de demonstração no terminal, inclusive o da conta administradora. A carga é bloqueada quando `NODE_ENV=production`.

### Banco novo, sem demonstração

Defina `BOOTSTRAP_ADMIN_NOME`, `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_SENHA` no ambiente por um meio seguro. A senha deve ter ao menos 14 caracteres e até 72 bytes. Execute `npm run db:bootstrap` no diretório do projeto e remova essas variáveis depois. O comando cria o administrador, os perfis, as permissões e o calendário padrão. Empresas, produtos e registros operacionais começam vazios.

### Implantação

1. Configure `DATABASE_DIR` e `UPLOAD_DIR` em um volume persistente e privado. Use um único processo de aplicação por diretório de banco.
2. Configure `APP_URL` com a URL HTTPS pública. Configure SMTP para convites e recuperação de senha.
3. Inicialize com `npm run db:bootstrap` se o banco estiver vazio. Execute `npm run build` e `npm start`. Termine TLS no proxy reverso e limite o tamanho do corpo das requisições de upload no proxy.
4. Distribua o código e os artefatos de build separadamente dos dados. Não publique `.data`, `.env.local` ou planilhas da operação.

O adaptador atual é **PGlite**, PostgreSQL embarcado no processo Next.js. O esquema é SQL PostgreSQL; o código **ainda não oferece conexão com PostgreSQL remoto**. Não use múltiplas réplicas nem diretórios efêmeros com este adaptador.

## Manual rápido

O ambiente de demonstração online ainda não está disponível. Para conhecer o sistema agora, use a instalação local ou a carga de demonstração com dados fictícios.

1. **Administração → Usuários / Perfis de acesso:** configure permissões e empresas de cada usuário. O SMTP envia convites; a senha é definida pelo destinatário.
2. **Empresas e lojas / Produtos:** cadastre os códigos que serão usados na operação e vincule os produtos às lojas.
3. **Calendário operacional:** selecione a empresa e o mês. Registre feriados ou dias extraordinários e gere as conferências. A geração é idempotente para as chaves empresa, módulo e data.
4. **Livro caixa / Estoque:** selecione a data. Preencha as células ou cole dados do Excel. Revise os erros e salve. Use a central de pendências para localizar conferências previstas que ainda não foram concluídas.
5. **Central de divergências:** abra a ocorrência, consulte o histórico e registre justificativa e correção conforme o fluxo e as permissões disponíveis. Anexe evidências em PDF, PNG, JPEG ou WebP; o download exige acesso à ocorrência.
6. **Fechamentos:** consulte as pendências e divergências antes de fechar o período. A reabertura fica registrada na auditoria.
7. **Importar planilhas:** escolha caixa por blocos de data ou estoque tabular. A análise identifica as lojas pelos códigos da planilha, recalcula os resultados e sinaliza produtos desconhecidos. Revise antes de confirmar. Registros existentes são preservados. A reversão exige justificativa e preserva registros editados, com divergências ou protegidos por fechamento.
8. **Relatórios:** selecione a empresa e o período e, com autorização de exportação, baixe XLSX, PDF ou CSV.
9. **Minha conta → Segurança e sessões:** altere a senha ou encerre as outras sessões.

## Regras e arquitetura

| Área | Regra / implementação |
| --- | --- |
| Caixa | Saldo final = inicial + vendas + recebimentos − repasses − despesas. Diferença = declarado − saldo final. Abaixo de zero é falta, acima é sobra, zero é sem divergência. Campos obrigatórios ausentes deixam o resultado pendente. |
| Estoque | Diferença = físico − sistema. Zero é válido. Contagem física negativa é inválida. Valores ausentes deixam a conferência pendente. Os relatórios não adicionam quantidades de unidades incompatíveis. |
| Banco | `src/db/schema.ts` descreve tabelas e tipos. A migração cria chaves e restrições, incluindo caixa por empresa/data e estoque por empresa/produto/data. |
| Aplicação | `src/app/(app)` reúne páginas autenticadas. `src/app/api` recebe mutações e exportações. `src/lib/services` contém as regras das operações. |
| Acesso | Chaves de sessão opacas com hash no banco, senha com bcrypt, sessão em cookie HttpOnly, escopo por empresas e RBAC. As mutações de administração passam por validação no servidor e operações relevantes geram auditoria. |
| Importação | O arquivo original fica em `UPLOAD_DIR/importacoes`. Os registros guardam arquivo, aba, linha e lote. Produtos não são criados a partir de nomes desconhecidos. |

## Backup e restauração

1. Pare o processo Next.js e qualquer script que acesse o banco.
2. Copie **integralmente** os diretórios `DATABASE_DIR` e `UPLOAD_DIR` para um destino privado e versionado. Guarde as configurações de implantação e os segredos em cofre separado.
3. Para restaurar, mantenha o serviço parado. Preserve a cópia atual e restaure banco e uploads de um mesmo ponto no tempo em diretórios novos. Preserve o caminho absoluto dos uploads se precisar acessar referências de lotes criadas antes da mudança de caminho.
4. Aponte as variáveis da implantação para os diretórios restaurados, inicie a mesma versão da aplicação e confira acesso, lançamentos, histórico de importações e auditoria. Só então aplique uma atualização, se necessário.

Defina periodicidade, retenção e acesso aos backups de acordo com a operação e teste a restauração em uma instalação separada.

## Validação

```powershell
npm test
npm run typecheck
npm run build
```

Para homologação, faça um ciclo completo com um administrador e um operador restrito: gere uma previsão duas vezes, salve caixa e estoque com zero e com campos ausentes, confira uma divergência, exporte um relatório e verifique o escopo da empresa nas duas contas. Execute análise, confirmação e reversão de uma planilha em um banco de teste antes da migração dos dados reais.
