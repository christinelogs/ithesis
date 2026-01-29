@echo off
title iThesis Launcher

echo.
echo ================================================
echo    iThesis Development Server Launcher
echo ================================================
echo.
echo This will start all 4 services in separate windows:
echo   1. Redis Server
echo   2. Elasticsearch Server
echo   3. Django Backend
echo   4. React Frontend
echo.
echo Starting in 2 seconds...
timeout /t 2 /nobreak >nul

REM Launch the main startup script
cmd /k "%~dp0start_all_services.bat"
