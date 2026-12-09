param([string]$Raiz, [switch]$SemNavegador, [switch]$Janela)

. (Join-Path $PSScriptRoot 'Comum.ps1')

$trava = $null
$servidor = $null
$falhou = $false
try {
    $Raiz = Get-RaizGestao360 $Raiz
    $estado = Get-EstadoGestao360 $Raiz
    if (-not $estado) { throw 'Instalacao nao encontrada. Execute Instalar.cmd primeiro.' }
    $url = "http://localhost:$($estado.porta)"
    try {
        $trava = Enter-UsoGestao360 $Raiz
    } catch {
        # Se ja estiver aberto, o atalho pode ser usado novamente para abrir o navegador.
        if (-not $SemNavegador -and (Test-PortaGestao360 $estado.porta)) {
            Start-Process $url
            return
        }
        throw
    }
    if (Test-PortaGestao360 $estado.porta) { throw "A porta $($estado.porta) ja esta ocupada." }
    $codigo = Join-Path $Raiz "versoes\$($estado.instancia)"
    $banco = Join-Path $Raiz "dados\$($estado.instancia)"
    if (-not (Test-Path -LiteralPath (Join-Path $banco 'PG_VERSION') -PathType Leaf)) {
        throw 'O banco da instalacao ativa nao foi encontrado. O sistema nao sera iniciado com um banco vazio.'
    }
    Set-AmbienteGestao360 $banco (Join-Path $Raiz 'uploads') $estado.porta
    $node = Get-NodeGestao360
    $servidor = Start-Process -FilePath $node -WorkingDirectory $codigo -NoNewWindow -PassThru `
        -ArgumentList 'node_modules\next\dist\bin\next', 'start', '--hostname', '127.0.0.1'
    $limite = (Get-Date).AddSeconds(60)
    $pronto = $false
    do {
        try {
            $resposta = Invoke-WebRequest -Uri "http://127.0.0.1:$($estado.porta)/login" -UseBasicParsing -TimeoutSec 2
            $pronto = $resposta.StatusCode -eq 200
        } catch {
            if (-not $servidor.HasExited) { Start-Sleep -Milliseconds 400 }
        }
    } until ($pronto -or $servidor.HasExited -or (Get-Date) -ge $limite)
    if (-not $pronto -or $servidor.HasExited) { throw 'O servidor local nao iniciou. Confira as mensagens desta janela.' }
    Write-Host "Gestao360 aberto em $url. Mantenha esta janela aberta. Para parar, pressione Ctrl+C."
    if (-not $SemNavegador) { Start-Process $url }
    $servidor.WaitForExit()
    if ($servidor.ExitCode -ne 0) { throw "O servidor encerrou com codigo $($servidor.ExitCode)." }
} catch {
    $falhou = $true
    Write-Host $_.Exception.Message -ForegroundColor Red
} finally {
    if ($servidor -and -not $servidor.HasExited) {
        $servidor.Kill()
        $servidor.WaitForExit()
    }
    if ($trava) { $trava.Dispose() }
}
if ($falhou) {
    if ($Janela) { [void](Read-Host 'Pressione Enter para fechar') }
    exit 1
}
