param(
    [switch]$Instalar,
    [string]$Pacote,
    [string]$Raiz,
    [ValidateRange(1024, 65535)][int]$Porta = 3210,
    [switch]$SemAtalhos,
    [switch]$Janela
)

. (Join-Path $PSScriptRoot 'Comum.ps1')

function Selecionar-Pacote {
    Add-Type -AssemblyName System.Windows.Forms
    $janela = [Windows.Forms.OpenFileDialog]::new()
    try {
        $janela.Title = 'Selecione o pacote de atualizacao do Gestao360'
        $janela.Filter = 'Pacote do Gestao360 (*.zip)|*.zip'
        $janela.CheckFileExists = $true
        if ($janela.ShowDialog() -eq [Windows.Forms.DialogResult]::OK) { return $janela.FileName }
    } finally {
        $janela.Dispose()
    }
}

function Expandir-Pacote([string]$Arquivo, [string]$Destino) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($Arquivo)
    try {
        foreach ($entrada in $zip.Entries) {
            $nome = $entrada.FullName.Replace('\', '/')
            if ($nome -match '^(?:/|[a-zA-Z]:)' -or $nome -match '(^|/)\.\.(/|$)' -or $nome.Contains(':')) {
                throw "Caminho invalido no ZIP: $nome"
            }
        }
    } finally {
        $zip.Dispose()
    }
    Expand-Archive -LiteralPath $Arquivo -DestinationPath $Destino
}

function Criar-Atalho([string]$Nome, [string]$Script, [string]$Raiz) {
    $desktop = [Environment]::GetFolderPath('DesktopDirectory')
    $atalho = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop "$Nome.lnk"))
    $atalho.TargetPath = Join-Path $PSHOME 'powershell.exe'
    $atalho.Arguments = "-NoProfile -STA -ExecutionPolicy Bypass -File `"$Script`" -Raiz `"$Raiz`" -Janela"
    $atalho.WorkingDirectory = $Raiz
    $atalho.Save()
}

function Copiar-Estado([string]$Raiz, $Estado, [string]$Destino) {
    [void][IO.Directory]::CreateDirectory($Destino)
    $bancoAtual = Join-Path $Raiz "dados\$($Estado.instancia)"
    if (-not (Test-Path -LiteralPath (Join-Path $bancoAtual 'PG_VERSION') -PathType Leaf)) {
        throw 'Banco da instalacao ativa nao encontrado. Nenhuma atualizacao foi aplicada.'
    }
    Copy-Item -LiteralPath $bancoAtual -Destination (Join-Path $Destino 'banco') -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $Raiz 'uploads') -Destination (Join-Path $Destino 'uploads') -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $Raiz 'ativo.json') -Destination (Join-Path $Destino 'ativo.json')
}

function Inicializar-Administrador {
    if (-not $env:BOOTSTRAP_ADMIN_NOME) { $env:BOOTSTRAP_ADMIN_NOME = Read-Host 'Nome da administradora' }
    if (-not $env:BOOTSTRAP_ADMIN_EMAIL) { $env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'E-mail da administradora' }
    $ponteiro = [IntPtr]::Zero
    try {
        if (-not $env:BOOTSTRAP_ADMIN_SENHA) {
            $senha = Read-Host 'Senha inicial (pelo menos 14 caracteres)' -AsSecureString
            $ponteiro = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($senha)
            $env:BOOTSTRAP_ADMIN_SENHA = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ponteiro)
        }
        & npm.cmd run db:bootstrap
        if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel criar a administradora. Confira os dados informados.' }
    } finally {
        if ($ponteiro -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ponteiro) }
        Remove-Item Env:BOOTSTRAP_ADMIN_SENHA, Env:BOOTSTRAP_ADMIN_NOME, Env:BOOTSTRAP_ADMIN_EMAIL -ErrorAction SilentlyContinue
    }
}

function Preparar-Dependencias([string]$Codigo, [string]$CodigoAnterior) {
    $lock = Join-Path $Codigo 'package-lock.json'
    if ($CodigoAnterior) {
        $lockAnterior = Join-Path $CodigoAnterior 'package-lock.json'
        $modulosAnteriores = Join-Path $CodigoAnterior 'node_modules'
        if ((Test-Path -LiteralPath $lockAnterior -PathType Leaf) -and
            (Test-Path -LiteralPath (Join-Path $modulosAnteriores 'next\dist\bin\next') -PathType Leaf) -and
            (Get-FileHash -LiteralPath $lock).Hash -eq (Get-FileHash -LiteralPath $lockAnterior).Hash) {
            Write-Host 'Reutilizando as dependencias da versao ativa.'
            & robocopy.exe $modulosAnteriores (Join-Path $Codigo 'node_modules') /E /XJ /MT:16 /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
            if ($LASTEXITCODE -ge 8) { throw 'Falha ao copiar as dependencias instaladas.' }
            return
        }
    }
    & npm.cmd ci --include=dev --ignore-scripts --prefer-offline --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar as dependencias.' }
}

$trava = $null
$falhou = $false
try {
    $Raiz = Get-RaizGestao360 $Raiz
    if (-not $Instalar -and -not $Pacote) {
        $Pacote = Selecionar-Pacote
        if (-not $Pacote) { return }
    }
    $trava = Enter-UsoGestao360 $Raiz
    $atual = Get-EstadoGestao360 $Raiz
    if ($Instalar -and $atual) { throw 'Ja existe uma instalacao. Use o atalho Atualizar Gestao360.' }
    if (-not $Instalar -and -not $atual) { throw 'Instalacao nao encontrada. Execute Instalar.cmd primeiro.' }
    if ($atual) { $Porta = $atual.porta }
    if (Test-PortaGestao360 $Porta) { throw "A porta $Porta esta ocupada. Feche o servidor antes de continuar." }
    $null = Get-NodeGestao360
    $sufixo = [Guid]::NewGuid().ToString('N').Substring(0, 12)
    $temporario = Join-Path $Raiz "preparo\$sufixo"
    $origem = Split-Path -Parent $PSScriptRoot
    if ($Pacote) {
        Expandir-Pacote $Pacote $temporario
        $origem = $temporario
    }
    $manifesto = Get-Content -LiteralPath (Join-Path $origem 'gestao360-pacote.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifesto.formato -ne 1 -or $manifesto.produto -ne 'gestao360' -or $manifesto.pacote -notmatch '^\d{17}$') {
        throw 'O ZIP nao e um pacote de instalacao compativel do Gestao360.'
    }
    if ($atual -and [string]::CompareOrdinal($manifesto.pacote, $atual.pacote) -le 0) {
        throw 'Este pacote e igual ou anterior ao instalado. Selecione um pacote mais recente.'
    }
    $instancia = "$($manifesto.pacote)-$sufixo"
    $codigo = Join-Path $Raiz "versoes\$instancia"
    $novoBanco = Join-Path $Raiz "dados\$instancia"
    $uploads = Join-Path $Raiz 'uploads'
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $codigo))
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $novoBanco))
    [void][IO.Directory]::CreateDirectory($uploads)
    $app = Join-Path $origem 'app'
    $codigoAnterior = $null
    if ($atual) {
        $codigoAnterior = Join-Path $Raiz "versoes\$($atual.instancia)"
        $migracoesAtuais = Join-Path $codigoAnterior 'src\db\migrations'
        foreach ($arquivo in Get-ChildItem -LiteralPath $migracoesAtuais -Filter '*.sql' -File) {
            $correspondente = Join-Path $app "src\db\migrations\$($arquivo.Name)"
            if (-not (Test-Path -LiteralPath $correspondente -PathType Leaf) -or
                (Get-FileHash -LiteralPath $arquivo.FullName).Hash -ne (Get-FileHash -LiteralPath $correspondente).Hash) {
                throw "O pacote remove ou altera a migracao $($arquivo.Name). Use um pacote que preserve o historico."
            }
        }
    }
    Copy-Item -LiteralPath $app -Destination $codigo -Recurse -Force
    Push-Location -LiteralPath $codigo
    try {
        Write-Host 'Preparando a nova versao. A primeira instalacao precisa de internet para baixar dependencias.'
        Set-AmbienteGestao360 (Join-Path $codigo '.preparo-banco') (Join-Path $codigo '.preparo-uploads') $Porta
        Preparar-Dependencias $codigo $codigoAnterior
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar a versao.' }
        Set-AmbienteGestao360 $novoBanco $uploads $Porta
        if ($atual) {
            $backup = Join-Path $Raiz "backups\antes-de-$instancia"
            Copiar-Estado $Raiz $atual $backup
            Write-Host "Backup salvo em $backup"
            # A migracao atua apenas na copia. A versao ativa continua apontando para o banco original.
            Copy-Item -LiteralPath (Join-Path $backup 'banco') -Destination $novoBanco -Recurse -Force
            & npm.cmd run db:migrate
            if ($LASTEXITCODE -ne 0) { throw 'Falha ao migrar a copia do banco.' }
        } else {
            Inicializar-Administrador
        }
    } finally {
        Pop-Location
    }

    if (-not $atual) {
        $ferramentas = Join-Path $Raiz 'ferramentas'
        [void][IO.Directory]::CreateDirectory($ferramentas)
        foreach ($nome in @('Aplicar-Pacote.ps1', 'Comum.ps1', 'Iniciar.ps1')) {
            Copy-Item -LiteralPath (Join-Path $origem "ferramentas\$nome") -Destination $ferramentas -Force
        }
        if (-not $SemAtalhos) {
            Criar-Atalho 'Abrir Gestao360' (Join-Path $ferramentas 'Iniciar.ps1') $Raiz
            Criar-Atalho 'Atualizar Gestao360' (Join-Path $ferramentas 'Aplicar-Pacote.ps1') $Raiz
        }
    }
    $ativo = Join-Path $Raiz 'ativo.json'
    $novo = Join-Path $Raiz "ativo-$sufixo.json"
    @{ formato = 1; pacote = $manifesto.pacote; versao = $manifesto.versao; instancia = $instancia; porta = $Porta } |
        ConvertTo-Json | Set-Content -LiteralPath $novo -Encoding UTF8
    if ($atual) { [IO.File]::Replace($novo, $ativo, [NullString]::Value) }
    else { [IO.File]::Move($novo, $ativo) }
    Write-Host "Gestao360 pronto. Use Abrir Gestao360 para acessar http://localhost:$Porta."
} catch {
    $falhou = $true
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host 'Se ja havia uma versao ativa, ela e seu banco continuam disponiveis.'
} finally {
    if ($trava) { $trava.Dispose() }
    if ($temporario -and (Test-Path -LiteralPath $temporario)) {
        Remove-Item -LiteralPath $temporario -Recurse -Force -ErrorAction SilentlyContinue
    }
}
if ($Janela) { [void](Read-Host 'Pressione Enter para fechar') }
if ($falhou) { exit 1 }
