@echo off
cd /d "%~dp0"
:volta
node ponte.js >> ponte.log 2>&1
timeout /t 15 /nobreak >nul
goto volta
