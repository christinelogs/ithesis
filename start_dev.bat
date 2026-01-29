@echo off
title iThesis Development Server - Main Control

echo.
echo ========================================
echo    Starting iThesis Development Server
echo ========================================
echo.

set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"

echo [Step 1/4] Checking prerequisites...
echo.

where python >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found
    pause
    exit /b 1
)
echo OK: Python found

where node >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found
    pause
    exit /b 1
)
echo OK: Node.js found

echo.
echo ========================================
echo [Step 2/4] Starting Redis...
echo ========================================
echo.

set REDIS_PATH=%SCRIPT_DIR%Redis-8.2.2-Windows-x64-cygwin-with-Service

if exist "%REDIS_PATH%\redis-server.exe" (
    echo @echo off > "%TEMP%\start_redis.bat"
    echo title Redis Server - iThesis >> "%TEMP%\start_redis.bat"
    echo cd /d "%REDIS_PATH%" >> "%TEMP%\start_redis.bat"
    echo echo Starting Redis server... >> "%TEMP%\start_redis.bat"
    echo redis-server.exe redis.conf >> "%TEMP%\start_redis.bat"
    echo pause >> "%TEMP%\start_redis.bat"
    start "Redis Server" cmd /k "%TEMP%\start_redis.bat"
    timeout /t 2 /nobreak >nul
    echo OK: Redis started
) else (
    echo SKIPPED: Redis not found
)

echo.
echo ========================================
echo [Step 3/4] Starting Django Backend...
echo ========================================
echo.

set BACKEND_PATH=%SCRIPT_DIR%backend

echo @echo off > "%TEMP%\start_django.bat"
echo title Django Backend - iThesis >> "%TEMP%\start_django.bat"
echo cd /d "%BACKEND_PATH%" >> "%TEMP%\start_django.bat"
echo set ES_ENABLED=false >> "%TEMP%\start_django.bat"
echo echo Starting Django backend server... >> "%TEMP%\start_django.bat"
echo python manage.py runserver 127.0.0.1:8000 >> "%TEMP%\start_django.bat"
echo pause >> "%TEMP%\start_django.bat"

start "Django Backend" cmd /k "%TEMP%\start_django.bat"
timeout /t 3 /nobreak >nul
echo OK: Django backend started

echo.
echo ========================================
echo [Step 4/4] Starting React Frontend...
echo ========================================
echo.

echo @echo off > "%TEMP%\start_react.bat"
echo title React Frontend - iThesis >> "%TEMP%\start_react.bat"
echo cd /d "%SCRIPT_DIR%" >> "%TEMP%\start_react.bat"
echo echo Starting React development server... >> "%TEMP%\start_react.bat"
echo npx vite >> "%TEMP%\start_react.bat"
echo pause >> "%TEMP%\start_react.bat"

start "React Frontend" cmd /k "%TEMP%\start_react.bat"
timeout /t 3 /nobreak >nul
echo OK: React frontend started

echo.
echo.
echo ========================================
echo    ALL SERVICES STARTED!
echo ========================================
echo.
echo Frontend: http://localhost:5173
echo Backend:  http://localhost:8000
echo Admin:    http://localhost:8000/admin
echo.
echo Opening browser in 3 seconds...
echo.

timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo ================================================
echo   CONTROL WINDOW - Keep this window open!
echo ================================================
echo.
echo All services running in separate windows.
echo Close this window when you want to stop.
echo.

:loop
timeout /t 3600 /nobreak >nul
goto loop
