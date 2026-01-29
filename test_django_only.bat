@echo off
title Test Django Backend Only

echo ========================================
echo    Testing Django Backend Startup
echo ========================================
echo.

set SCRIPT_DIR=%~dp0
set BACKEND_PATH=%SCRIPT_DIR%backend

echo Script Directory: %SCRIPT_DIR%
echo Backend Path: %BACKEND_PATH%
echo.

if not exist "%BACKEND_PATH%" (
    echo ERROR: Backend directory not found at: %BACKEND_PATH%
    pause
    exit /b 1
)

echo Backend directory exists: OK
echo.
echo Starting Django backend...
echo.

cd /d "%BACKEND_PATH%"
set ES_ENABLED=false
python manage.py runserver 127.0.0.1:8000

pause

