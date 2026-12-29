@echo off
set "ALVO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\camada-ponte.vbs"
> "%ALVO%" echo CreateObject("Wscript.Shell").Run """%~dp03-ligar.bat""", 0, False
wscript "%ALVO%"
echo Pronto. A ponte ja esta rodando e vai abrir junto com o Windows.
echo Para desfazer, apague: %ALVO%
pause
