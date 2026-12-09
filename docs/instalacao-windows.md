# Gestão360 no Windows

O Gestão360 abre no navegador, mas o sistema e os dados ficam no computador da empresa. Por padrão, o endereço é [http://localhost:3210](http://localhost:3210). O servidor escuta somente no próprio computador.

## Primeira instalação

1. No computador da empresa, instale [Node.js LTS](https://nodejs.org/) (versão 22 ou superior, com npm). A internet é necessária na primeira instalação e quando uma atualização alterar as dependências; a operação diária com o banco local não depende dessa conexão.
2. Copie o ZIP `Gestao360-Windows-*.zip`, extraia todos os arquivos e execute **Instalar.cmd**. Não execute o arquivo de dentro da prévia do ZIP.
3. Informe nome, e-mail e uma senha inicial de pelo menos 14 caracteres. Guarde a senha em local seguro. O banco começa vazio, sem contas ou empresas de demonstração.
4. Use **Abrir Gestao360** na Área de Trabalho e entre com a conta criada. Mantenha a janela do servidor aberta enquanto estiver usando o sistema.

Instale e use com a mesma conta do Windows. Não é necessário executar como Administrador do Windows, mas a política de TI da empresa pode exigir autorização para instalar o Node.js ou executar scripts.

## Como instalar uma atualização

1. Termine os lançamentos e salve os rascunhos que já estiverem prontos para gravar. Pare o servidor local com **Ctrl+C na janela do Gestão360**.
2. Na Área de Trabalho, abra **Atualizar Gestao360** e selecione o novo ZIP. Use somente pacotes recebidos do responsável pelo sistema.
3. Aguarde a mensagem de conclusão e abra o sistema pelo atalho habitual. A versão do navegador pode ser recarregada normalmente; o endereço local não muda.

O atualizador instala a versão em uma pasta nova e copia o banco e os arquivos anexados para um backup. As migrações rodam em uma cópia do banco; o sistema só passa a usar essa cópia se a migração terminar com sucesso. Se a atualização falhar, abra novamente a versão anterior pelo mesmo atalho. Os dados originais continuam no mesmo local. Lançamentos, usuários, senhas e histórico não precisam ser importados novamente.

Um **ZIP de atualização do sistema** é diferente de uma **planilha da operação**. Planilhas continuam sendo analisadas pela opção **Ferramentas → Importar planilhas**. O ZIP é aplicado pelo atalho do Windows com o servidor parado.

## Onde ficam os arquivos

| Pasta | Conteúdo |
| --- | --- |
| `%LOCALAPPDATA%\Gestao360\versoes` | Cópias instaladas do código. |
| `%LOCALAPPDATA%\Gestao360\dados` | Bancos locais, separados por versão instalada. |
| `%LOCALAPPDATA%\Gestao360\uploads` | Planilhas originais e evidências privadas. |
| `%LOCALAPPDATA%\Gestao360\backups` | Backup do banco, uploads e configuração anterior a cada atualização. |

`ativo.json` identifica a versão e o banco em uso. Não apague nem substitua esses arquivos para atualizar. Para se proteger contra perda do computador, faça também cópias periódicas da pasta **Gestao360** para um destino privado da empresa, com o servidor parado. Uma restauração para antes de uma atualização não inclui operações digitadas depois dela; preserve o estado atual antes de restaurar.

## Para quem mantém o código

Na pasta do projeto, gere o ZIP a cada entrega:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\gerar-pacote-windows.ps1
```

Envie o arquivo de `entregas\` à usuária. O pacote inclui código e migrações; exclui o banco de desenvolvimento, os anexos, as planilhas reais e as configurações privadas. A identificação do pacote usa o momento da geração. Acrescente novas migrações em `src/db/migrations/`; versões já distribuídas não podem ser alteradas. Se o `package-lock.json` for o mesmo, o atualizador copia as dependências da versão ativa. A instalação limpa usa o lockfile e não executa scripts automáticos das dependências. Teste cada ZIP em uma base separada antes de entregá-lo.

Para diagnóstico, a saída da instalação e da atualização aparece na janela do Windows PowerShell. Erros de dependência ou compilação não alteram a versão ativa. Em caso de falta de espaço, considere que o processo mantém a versão anterior, o backup e o novo banco.
