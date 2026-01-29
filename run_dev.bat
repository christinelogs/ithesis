@echo off
echo ========================================
echo    Starting iThesis Development Server
echo ========================================
echo.

REM Get script directory
set SCRIPT_DIR=%~dp0

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://python.org
    pause
    goto keepalive
)

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org
    pause
    goto keepalive
)

REM Check if Java is installed (for Elasticsearch)
java -version >nul 2>&1
if errorlevel 1 (
    echo WARNING: Java is not installed. Elasticsearch requires Java.
    echo Please install Java 11+ from https://adoptium.net
    echo.
    echo Continuing without Elasticsearch...
    set ELASTICSEARCH_ENABLED=false
) else (
    set ELASTICSEARCH_ENABLED=true
)

REM Check if local Redis is available
set REDIS_DIR=%SCRIPT_DIR%Redis-8.2.2-Windows-x64-cygwin-with-Service
if exist "%REDIS_DIR%\redis-server.exe" (
    echo Found local Redis installation in project folder
    set REDIS_ENABLED=true
) else (
    echo WARNING: Redis is not available. Caching will use local memory.
    echo For better performance, install Redis from https://github.com/microsoftarchive/redis/releases
    echo.
    echo Continuing without Redis...
    set REDIS_ENABLED=false
)

REM Check Python dependencies
echo Checking Python dependencies...
pushd "%SCRIPT_DIR%backend"
python -c "import django" >nul 2>&1
if errorlevel 1 (
    echo Installing Python dependencies...
    pip install -r requirements.txt
    if errorlevel 1 (
        echo ERROR: Failed to install Python dependencies
        popd
        pause
        goto keepalive
    )
)
popd

REM Check Node.js dependencies
echo Checking Node.js dependencies...
if not exist "%SCRIPT_DIR%node_modules" (
    echo Installing Node.js dependencies...
    pushd "%SCRIPT_DIR%"
    npm install
    if errorlevel 1 (
        echo ERROR: Failed to install Node.js dependencies
        popd
        pause
        goto keepalive
    )
    popd
)

echo.
echo ========================================
echo    Starting Services
echo ========================================
echo.

REM Create helper script for Redis
if "%REDIS_ENABLED%"=="true" (
    echo [1/4] Starting Redis server...
    echo @echo off > "%TEMP%\start_redis.bat"
    echo title Redis Server - iThesis >> "%TEMP%\start_redis.bat"
    echo cd /d "%REDIS_DIR%" >> "%TEMP%\start_redis.bat"
    echo echo Starting Redis server... >> "%TEMP%\start_redis.bat"
    echo redis-server.exe redis.conf >> "%TEMP%\start_redis.bat"
    echo pause >> "%TEMP%\start_redis.bat"
    start "Redis Server" cmd /k "%TEMP%\start_redis.bat"
    timeout /t 3 /nobreak > nul
    echo ✅ Redis server started
) else (
    echo [1/4] Skipping Redis (not available - using local memory cache)
)
echo.

REM Start Elasticsearch if Java is available
if "%ELASTICSEARCH_ENABLED%"=="true" (
    echo [2/4] Starting Elasticsearch...
    
    REM Check if Elasticsearch is already running
    netstat -ano | findstr ":9200" | findstr "LISTENING" >nul 2>&1
    if errorlevel 1 (
        REM Check for Elasticsearch installation
        set ES_DIR=%SCRIPT_DIR%..\elasticsearch-8.11.1
        set ES_BIN=%ES_DIR%\bin
        if exist "%ES_DIR%\bin\elasticsearch.bat" (
            echo Starting Elasticsearch (this takes 20-30 seconds to initialize)...
            echo @echo off > "%TEMP%\start_es.bat"
            echo title Elasticsearch Server - iThesis >> "%TEMP%\start_es.bat"
            echo cd /d "%ES_BIN%" >> "%TEMP%\start_es.bat"
            echo echo Starting Elasticsearch server... >> "%TEMP%\start_es.bat"
            echo elasticsearch.bat >> "%TEMP%\start_es.bat"
            echo pause >> "%TEMP%\start_es.bat"
            start "Elasticsearch Server" cmd /k "%TEMP%\start_es.bat"
            timeout /t 5 /nobreak > nul
            echo ✅ Elasticsearch window opened (still initializing in background)
        ) else (
            echo WARNING: Elasticsearch not found
            echo Continuing without Elasticsearch...
            set ELASTICSEARCH_ENABLED=false
        )
    ) else (
        echo ✅ Elasticsearch is already running on port 9200
    )
) else (
    echo [2/4] Skipping Elasticsearch (Java not found or not installed)
)
echo.

REM Start Django Backend
echo [3/4] Starting Django Backend server...
set BACKEND_PATH=%SCRIPT_DIR%backend
echo @echo off > "%TEMP%\start_django.bat"
echo title Django Backend - iThesis >> "%TEMP%\start_django.bat"
echo cd /d "%BACKEND_PATH%" >> "%TEMP%\start_django.bat"
echo set ES_ENABLED=false >> "%TEMP%\start_django.bat"
echo echo Starting Django backend server... >> "%TEMP%\start_django.bat"
echo python manage.py runserver 127.0.0.1:8000 >> "%TEMP%\start_django.bat"
echo pause >> "%TEMP%\start_django.bat"
start "Django Backend" cmd /k "%TEMP%\start_django.bat"
timeout /t 3 /nobreak > nul
echo ✅ Django Backend started
echo.

REM Start React Frontend
echo [4/4] Starting React Frontend server...
echo @echo off > "%TEMP%\start_react.bat"
echo title React Frontend - iThesis >> "%TEMP%\start_react.bat"
echo cd /d "%SCRIPT_DIR%" >> "%TEMP%\start_react.bat"
echo echo Starting React development server... >> "%TEMP%\start_react.bat"
echo npx vite >> "%TEMP%\start_react.bat"
echo pause >> "%TEMP%\start_react.bat"
start "React Frontend" cmd /k "%TEMP%\start_react.bat"
timeout /t 2 /nobreak > nul
echo ✅ React Frontend started
echo.

echo.
echo ========================================
echo    Development Environment Ready!
echo ========================================
echo Backend API: http://localhost:8000
echo Frontend App: http://localhost:5173
echo Django Admin: http://localhost:8000/admin
echo.
if "%REDIS_ENABLED%"=="true" (
    echo Redis Cache: Running on port 6379 (High Performance)
) else (
    echo Redis Cache: Not running (Using local memory cache)
)
if "%ELASTICSEARCH_ENABLED%"=="true" (
    echo Elasticsearch: http://localhost:9200 (Search Engine - wait 20-30 seconds)
) else (
    echo Elasticsearch: Not running (Search features disabled)
)
echo.
echo IMPORTANT: Elasticsearch takes 20-30 seconds to fully initialize.
echo            All services are running in separate windows.
echo            To stop: Close all opened windows.
echo.
echo The application will open in your browser shortly...
echo ========================================

timeout /t 3 /nobreak > nul
start http://localhost:5173

echo.
echo ========================================
echo    Main Control Window
echo ========================================
echo.
echo This window will remain open for your reference.
echo All services are running in their separate windows.
echo.
echo TO STOP ALL SERVICES:
echo   1. Close this window first
echo   2. Then close all other service windows (Redis, Django, React, etc.)
echo.
echo Press Ctrl+C or close this window to stop monitoring...
echo.
:keepalive
timeout /t 3600 /nobreak > nul
goto keepalive
