$ErrorActionPreference = 'Stop'

function Get-RaizGestao360([string]$Raiz) {
    if (-not $Raiz) { $Raiz = Join-Path $env:LOCALAPPDATA 'Gestao360' }
    return [IO.Path]::GetFullPath($Raiz)
}

function Get-EstadoGestao360([string]$Raiz) {
    $arquivo = Join-Path $Raiz 'ativo.json'
    if (-not (Test-Path -LiteralPath $arquivo -PathType Leaf)) { return $null }
    $estado = Get-Content -LiteralPath $arquivo -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($estado.formato -ne 1 -or $estado.instancia -notmatch '^\d{17}-[a-f0-9]{12}$' -or
        $estado.pacote -notmatch '^\d{17}$' -or $estado.porta -lt 1024 -or $estado.porta -gt 65535) {
        throw 'A configuracao da instalacao esta invalida. Preserve a pasta antes de tentar recuperar.'
    }
    return $estado
}

function Enter-UsoGestao360([string]$Raiz) {
    [void][IO.Directory]::CreateDirectory($Raiz)
    try {
        return [IO.File]::Open((Join-Path $Raiz 'uso.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        throw 'O Gestao360 esta em uso. Feche a janela do servidor ou aguarde a atualizacao em andamento.'
    }
}

function Get-NodeGestao360 {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) { throw 'Instale o Node.js LTS 22 ou superior e abra novamente o atalho.' }
    $versao = & $node.Source -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0 -or [version]$versao -lt [version]'22.0') {
        throw 'Instale o Node.js LTS 22 ou superior.'
    }
    return $node.Source
}

function Set-AmbienteGestao360([string]$Banco, [string]$Uploads, [int]$Porta) {
    $env:DATABASE_DIR = $Banco
    $env:UPLOAD_DIR = $Uploads
    $env:APP_URL = "http://localhost:$Porta"
    $env:PORT = "$Porta"
    $env:NODE_ENV = 'production'
}

function Test-PortaGestao360([int]$Porta) {
    $socket = [Net.Sockets.TcpClient]::new()
    try {
        $socket.Connect([Net.IPAddress]::Loopback, $Porta)
        return $true
    } catch [Net.Sockets.SocketException] {
        return $false
    } finally {
        $socket.Dispose()
    }
}
