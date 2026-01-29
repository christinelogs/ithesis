@echo off
echo ==================================================
echo  iThesis - Simple Setup Script
echo ==================================================
echo.

REM Check Python
echo Checking Python...
python --version >nul 2>nul
if errorlevel 1 (
    echo ❌ CRITICAL: Python not found!
    echo Please install Python 3.11+ from https://www.python.org/downloads/
    pause
    exit /b 1
) else (
    for /f %%i in ('python --version 2^>^&1') do echo ✅ Found Python: %%i
)

REM Check Node.js
echo.
echo Checking Node.js...
node --version >nul 2>nul
if errorlevel 1 (
    echo ❌ CRITICAL: Node.js not found!
    echo Please install Node.js from https://nodejs.org/en/download/
    pause
    exit /b 1
) else (
    for /f %%i in ('node --version') do echo ✅ Found Node.js: %%i
)

REM Check project files
echo.
echo Checking project files...
if not exist package.json (
    echo ❌ CRITICAL: package.json not found
    pause
    exit /b 1
) else (
    echo ✅ Found package.json
)

if not exist backend\requirements.txt (
    echo ❌ CRITICAL: backend/requirements.txt not found
    pause
    exit /b 1
) else (
    echo ✅ Found backend/requirements.txt
)

REM Create virtual environment
echo.
echo Creating virtual environment...
if exist backend\.venv (
    echo Removing existing virtual environment...
    rmdir /s /q backend\.venv
)

cd backend
python -m venv .venv
if errorlevel 1 (
    echo ❌ CRITICAL: Failed to create virtual environment
    cd ..
    pause
    exit /b 1
)
echo ✅ Virtual environment created

REM Activate virtual environment
echo Activating virtual environment...
call .venv\Scripts\activate.bat
if errorlevel 1 (
    echo ❌ CRITICAL: Failed to activate virtual environment
    cd ..
    pause
    exit /b 1
)
echo ✅ Virtual environment activated

REM Install backend dependencies
echo.
echo Installing backend dependencies...
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if errorlevel 1 (
    echo ❌ CRITICAL: Failed to install backend dependencies
    cd ..
    pause
    exit /b 1
)
echo ✅ Backend dependencies installed
cd ..

REM Install frontend dependencies
echo.
echo Installing frontend dependencies...
npm install
if errorlevel 1 (
    echo ❌ CRITICAL: Failed to install frontend dependencies
    pause
    exit /b 1
)
echo ✅ Frontend dependencies installed

REM Create logs directory
echo.
echo Creating logs directory...
if not exist backend\logs (
    mkdir backend\logs
    if errorlevel 1 (
        echo ❌ CRITICAL: Failed to create logs directory
        pause
        exit /b 1
    )
)
echo ✅ Logs directory created

REM Run database migrations
echo.
echo Running database migrations...
cd backend
python manage.py migrate
if errorlevel 1 (
    echo ⚠️  WARNING: Database migrations failed (this may be normal for first-time setup)
) else (
    echo ✅ Database migrations completed
)
cd ..

REM Test Django configuration
echo.
echo Testing Django configuration...
cd backend
python manage.py check
if errorlevel 1 (
    echo ⚠️  WARNING: Django configuration has issues
) else (
    echo ✅ Django configuration is valid
)
cd ..

echo.
echo ==================================================
echo  SETUP COMPLETE! 🎉
echo ==================================================
echo.
echo Next steps:
echo 1. Run: run_dev.bat
echo 2. Or manually start:
echo    Backend:  cd backend ^&^& python manage.py runserver
echo    Frontend: npm run dev
echo.
echo Application URLs:
echo   Frontend: http://localhost:5173
echo   Backend:  http://localhost:8000
echo   Admin:    http://localhost:8000/admin
echo.
echo Press any key to exit...
pause >nul
