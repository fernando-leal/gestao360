param(
    [string]$Saida = (Join-Path $PSScriptRoot '..\entregas')
)

$ErrorActionPreference = 'Stop'
$projeto = Split-Path -Parent $PSScriptRoot
$id = [DateTime]::UtcNow.ToString('yyyyMMddHHmmssfff')
$versao = (Get-Content -LiteralPath (Join-Path $projeto 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$temporario = Join-Path ([IO.Path]::GetTempPath()) "gestao360-pacote-$([Guid]::NewGuid().ToString('N'))"
$app = Join-Path $temporario 'app'
$Saida = [IO.Path]::GetFullPath($Saida)
try {
    [void][IO.Directory]::CreateDirectory($app)
    [void][IO.Directory]::CreateDirectory((Join-Path $app 'scripts'))
    [void][IO.Directory]::CreateDirectory($Saida)
    foreach ($nome in @('src', 'package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json', 'postcss.config.mjs', 'README.md')) {
        Copy-Item -LiteralPath (Join-Path $projeto $nome) -Destination $app -Recurse
    }
    if (Test-Path -LiteralPath (Join-Path $projeto 'public') -PathType Container) {
        $publico = Join-Path $app 'public'
        [void][IO.Directory]::CreateDirectory($publico)
        Get-ChildItem -LiteralPath (Join-Path $projeto 'public') -Exclude 'uploads' | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination $publico -Recurse
        }
    }
    foreach ($nome in @('bootstrap.ts', 'migrate.ts')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $nome) -Destination (Join-Path $app 'scripts')
    }
    $windows = Join-Path $projeto 'instalacao\windows'
    Copy-Item -LiteralPath (Join-Path $windows 'ferramentas') -Destination $temporario -Recurse
    Copy-Item -LiteralPath (Join-Path $windows 'Instalar.cmd') -Destination $temporario
    Copy-Item -LiteralPath (Join-Path $projeto 'docs\instalacao-windows.md') -Destination (Join-Path $temporario 'LEIA-ME.md')
    @{ formato = 1; produto = 'gestao360'; versao = $versao; pacote = $id } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $temporario 'gestao360-pacote.json') -Encoding UTF8
    $zip = Join-Path $Saida "Gestao360-Windows-$versao-$id.zip"
    Compress-Archive -Path (Join-Path $temporario '*') -DestinationPath $zip
    Write-Host "Pacote: $zip"
    Write-Host "SHA-256: $((Get-FileHash -LiteralPath $zip).Hash)"
} finally {
    if (Test-Path -LiteralPath $temporario) { Remove-Item -LiteralPath $temporario -Recurse -Force }
}
