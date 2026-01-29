@echo off
title iThesis - Main Control Window

echo.
echo ========================================
echo    Starting iThesis Development Server
echo ========================================
echo.

set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"

echo Prerequisites check...
echo.

REM Check Python
where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Please install Python 3.8+
    pause
    exit /b 1
)
echo [OK] Python found

REM Check Node.js
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js
    pause
    exit /b 1
)
echo [OK] Node.js found

echo.
echo ========================================
echo    Starting All Services
echo ========================================
echo.

REM ============================================
REM 1. Start Redis
REM ============================================
echo [1/4] Starting Redis...
set REDIS_PATH=%SCRIPT_DIR%Redis-8.2.2-Windows-x64-cygwin-with-Service

if exist "%REDIS_PATH%\redis-server.exe" (
    (
        echo @echo off
        echo title Redis Server - iThesis
        echo color 0A
        echo echo ========================================
        echo echo    Redis Server
        echo echo ========================================
        echo echo.
        echo cd /d "%REDIS_PATH%"
        echo redis-server.exe redis.conf
        echo pause
    ) > "%TEMP%\start_redis.bat"
    
    start "Redis Server" cmd /k "%TEMP%\start_redis.bat"
    timeout /t 2 /nobreak >nul
    echo [OK] Redis window opened
) else (
    echo [SKIP] Redis not found - will use memory cache
)

REM ============================================
REM 2. Start Elasticsearch
REM ============================================
echo [2/4] Starting Elasticsearch...
set ES_DIR=%SCRIPT_DIR%..\elasticsearch-8.11.1
set ES_BIN=%ES_DIR%\bin

if exist "%ES_BIN%\elasticsearch.bat" (
    (
        echo @echo off
        echo title Elasticsearch Server - iThesis
        echo color 0B
        echo echo ========================================
        echo echo    Elasticsearch Server
        echo echo ========================================
        echo echo.
        echo cd /d "%ES_BIN%"
        echo elasticsearch.bat
        echo pause
    ) > "%TEMP%\start_elasticsearch.bat"
    
    start "Elasticsearch Server" cmd /k "%TEMP%\start_elasticsearch.bat"
    timeout /t 2 /nobreak >nul
    echo [OK] Elasticsearch window opened
) else (
    echo [SKIP] Elasticsearch not found at: %ES_DIR%
    echo        Search features will be limited.
)

REM ============================================
REM 3. Start Django Backend
REM ============================================
echo [3/4] Starting Django Backend...
set BACKEND_PATH=%SCRIPT_DIR%backend

if exist "%BACKEND_PATH%\manage.py" (
    (
        echo @echo off
        echo title Django Backend - iThesis
        echo color 0E
        echo echo ========================================
        echo echo    Django Backend Server
        echo echo ========================================
        echo echo.
        echo cd /d "%BACKEND_PATH%"
        echo set ES_ENABLED=false
        echo python manage.py runserver 127.0.0.1:8000
        echo pause
    ) > "%TEMP%\start_django.bat"
    
    start "Django Backend" cmd /k "%TEMP%\start_django.bat"
    timeout /t 3 /nobreak >nul
    echo [OK] Django backend window opened
) else (
    echo [ERROR] Backend not found at: %BACKEND_PATH%
    pause
    exit /b 1
)

REM ============================================
REM 4. Start React Frontend
REM ============================================
echo [4/4] Starting React Frontend...

if exist "%SCRIPT_DIR%package.json" (
    (
        echo @echo off
        echo title React Frontend - iThesis
        echo color 0C
        echo echo ========================================
        echo echo    React Frontend Server
        echo echo ========================================
        echo echo.
        echo cd /d "%SCRIPT_DIR%"
        echo npx vite
        echo pause
    ) > "%TEMP%\start_react.bat"
    
    start "React Frontend" cmd /k "%TEMP%\start_react.bat"
    timeout /t 3 /nobreak >nul
    echo [OK] React frontend window opened
) else (
    echo [ERROR] Frontend not found (package.json missing)
    pause
    exit /b 1
)

echo.
echo.
echo ========================================
echo    ALL SERVICES STARTED SUCCESSFULLY!
echo ========================================
echo.
echo You should see 4 separate windows:
echo   1. Redis Server (green)
echo   2. Elasticsearch Server (cyan)
echo   3. Django Backend (yellow)
echo   4. React Frontend (red)
echo.
echo Service URLs:
echo   Frontend:  http://localhost:5173
echo   Backend:   http://localhost:8000
echo   Admin:     http://localhost:8000/admin
echo.
echo Opening browser in 3 seconds...
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo ========================================
echo    CONTROL WINDOW (Keep Open!)
echo ========================================
echo.
echo All services are running.
echo Close this window to indicate you're done.
echo Then manually close the other 4 service windows.
echo.
echo Press any key to stop monitoring...
pause >nul

echo.
echo Please close all service windows manually:
echo - Close Redis Server window
echo - Close Elasticsearch Server window  
echo - Close Django Backend window
echo - Close React Frontend window
echo.
pause

