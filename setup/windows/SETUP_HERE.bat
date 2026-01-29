@echo off
setlocal

REM One-click Windows setup launcher (runs PowerShell script as Admin)

set SCRIPT_DIR=%~dp0
set PS_SCRIPT=%SCRIPT_DIR%setup.ps1

if not exist "%PS_SCRIPT%" (
  echo [ERROR] Missing setup.ps1 at: %PS_SCRIPT%
  pause
  exit /b 1
)

echo Starting iThesis setup (Admin required)...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Start-Process PowerShell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ""%PS_SCRIPT%""' "

endlocal

