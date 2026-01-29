@echo off
echo ========================================
echo    Starting iThesis Development Server
echo ========================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://python.org
    pause
    goto keepalive
)

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org
    pause
    goto keepalive
)

REM Check if Java is installed (for Elasticsearch)
java -version >nul 2>&1
if %errorlevel% neq 0 (
    echo WARNING: Java is not installed. Elasticsearch requires Java.
    echo Please install Java 11+ from https://adoptium.net
    echo.
    echo Continuing without Elasticsearch...
    set ELASTICSEARCH_ENABLED=false
) else (
    set ELASTICSEARCH_ENABLED=true
)

REM Check if local Redis is available
if exist "Redis-8.2.2-Windows-x64-cygwin-with-Service\redis-server.exe" (
    echo Found local Redis installation in project folder
    set REDIS_ENABLED=true
    set REDIS_PATH=Redis-8.2.2-Windows-x64-cygwin-with-Service
) else (
    REM Check if system Redis is installed
    redis-server --version >nul 2>&1
    if %errorlevel% neq 0 (
        echo WARNING: Redis is not available. Caching will use local memory.
        echo For better performance, install Redis from https://github.com/microsoftarchive/redis/releases
        echo or ensure the Redis folder is in your project directory.
        echo.
        echo Continuing without Redis...
        set REDIS_ENABLED=false
    ) else (
        echo Using system Redis installation
        set REDIS_ENABLED=true
        set REDIS_PATH=system
    )
)

echo Checking Python dependencies...
cd backend
python -c "import django" >nul 2>&1
if %errorlevel% neq 0 (
    echo Installing Python dependencies...
    pip install -r requirements.txt
    if %errorlevel% neq 0 (
        echo ERROR: Failed to install Python dependencies
        pause
        goto keepalive
    )
)

echo Checking Node.js dependencies...
cd ..
if not exist "node_modules" (
    echo Installing Node.js dependencies...
    npm install
    if %errorlevel% neq 0 (
        echo ERROR: Failed to install Node.js dependencies
        pause
        goto keepalive
    )
)

echo.
echo ========================================
echo    Starting Services
echo ========================================

REM Start Redis server if available
if "%REDIS_ENABLED%"=="true" (
    if "%REDIS_PATH%"=="Redis-8.2.2-Windows-x64-cygwin-with-Service" (
        echo Starting local Redis server from project folder...
        start "Redis Server" cmd /k "cd Redis-8.2.2-Windows-x64-cygwin-with-Service && redis-server.exe redis.conf"
        echo Waiting 3 seconds for Redis to start...
        timeout /t 3 /nobreak > nul
        echo ✅ Local Redis server started
    ) else (
        echo Starting system Redis server...
        echo Opening Redis server in administrator command prompt...
        powershell -Command "Start-Process cmd -ArgumentList '/k redis-server' -Verb RunAs"
        echo Waiting 3 seconds for Redis to start...
        timeout /t 3 /nobreak > nul
        echo ✅ System Redis server started
    )
) else (
    echo Skipping Redis (not available - using local memory cache)
)

REM Start Elasticsearch if Java is available
if "%ELASTICSEARCH_ENABLED%"=="true" (
    if exist "elasticsearch\bin\elasticsearch.bat" (
        echo Starting Elasticsearch...
        start "Elasticsearch" cmd /k "cd elasticsearch && bin\elasticsearch.bat"
        echo Waiting 15 seconds for Elasticsearch to start...
        timeout /t 15 /nobreak > nul
    ) else (
        echo Elasticsearch not found in elasticsearch/ folder
        echo Please download Elasticsearch from https://elastic.co/downloads/elasticsearch
        echo Extract to elasticsearch/ folder in your project
        echo Continuing without Elasticsearch...
        set ELASTICSEARCH_ENABLED=false
    )
) else (
    echo Skipping Elasticsearch (Java not found)
)

echo Starting Django backend server on port 8000...
start "Django Backend" cmd /k "cd backend && python manage.py runserver 127.0.0.1:8000"

echo Waiting 5 seconds for backend to start...
timeout /t 5 /nobreak > nul

echo Starting React frontend server on port 5173...
start "React Frontend" cmd /k "npx vite"

echo.
echo ========================================
echo    Development Environment Ready!
echo ========================================
echo Backend API: http://localhost:8001
echo Frontend App: http://localhost:5173
echo Django Admin: http://localhost:8001/admin
echo.
if "%REDIS_ENABLED%"=="true" (
    if "%REDIS_PATH%"=="Redis-8.2.2-Windows-x64-cygwin-with-Service" (
        echo Redis Cache: Running from project folder on port 6379 (High Performance)
    ) else (
        echo Redis Cache: Running from system installation on port 6379 (High Performance)
    )
) else (
    echo Redis Cache: Not running (Using local memory cache)
)
if "%ELASTICSEARCH_ENABLED%"=="true" (
    echo Elasticsearch: http://localhost:9200
) else (
    echo Elasticsearch: Not running (Optional - install manually if needed)
)
echo.
echo The application will open in your browser shortly.
echo Close this window when done testing.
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
echo Press Ctrl+C or close this window to stop monitoring...
echo.
:keepalive
timeout /t 3600 /nobreak > nul
goto keepalive