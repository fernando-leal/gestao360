@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ferramentas\Aplicar-Pacote.ps1" -Instalar
set "resultado=%ERRORLEVEL%"
pause
exit /b %resultado%
