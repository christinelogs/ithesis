@echo off
echo ==================================================
echo  iThesis Setup Debug Script
echo ==================================================
echo.

echo Checking current directory...
echo Current directory: %CD%
echo.

echo Checking if we're in the right location...
if not exist package.json (
    echo ❌ ERROR: package.json not found
    echo Please run this script from the project root directory
    echo Expected location: ithesis/scripts/debug_setup.bat
    echo.
    pause
    exit /b 1
) else (
    echo ✅ Found package.json
)

echo.
echo Checking Python installation...
python --version >nul 2>nul
if errorlevel 1 (
    echo ❌ ERROR: Python not found
    echo Please install Python 3.11+ from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation
    echo.
    pause
    exit /b 1
) else (
    for /f %%i in ('python --version 2^>^&1') do echo ✅ Found Python: %%i
)

echo.
echo Checking Node.js installation...
node --version >nul 2>nul
if errorlevel 1 (
    echo ❌ ERROR: Node.js not found
    echo Please install Node.js from https://nodejs.org/en/download/
    echo Make sure to check "Add to PATH" during installation
    echo.
    pause
    exit /b 1
) else (
    for /f %%i in ('node --version') do echo ✅ Found Node.js: %%i
)

echo.
echo Checking npm...
npm --version >nul 2>nul
if errorlevel 1 (
    echo ❌ ERROR: npm not found
    echo Please reinstall Node.js
    echo.
    pause
    exit /b 1
) else (
    for /f %%i in ('npm --version') do echo ✅ Found npm: %%i
)

echo.
echo Checking project structure...
if not exist backend\requirements.txt (
    echo ❌ ERROR: backend/requirements.txt not found
    echo.
    pause
    exit /b 1
) else (
    echo ✅ Found backend/requirements.txt
)

if not exist backend\manage.py (
    echo ❌ ERROR: backend/manage.py not found
    echo.
    pause
    exit /b 1
) else (
    echo ✅ Found backend/manage.py
)

echo.
echo ==================================================
echo  All checks passed! The setup script should work.
echo ==================================================
echo.
echo If setup_groupmates.bat still closes instantly, try:
echo 1. Running it as Administrator
echo 2. Checking if antivirus is blocking it
echo 3. Running it from Command Prompt instead of double-clicking
echo.
pause
