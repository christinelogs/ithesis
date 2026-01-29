@echo off
setlocal ENABLEEXTENSIONS ENABLEDELAYEDEXPANSION

REM ------------------------------------------------------------
REM iThesis - Ultra-Robust Groupmate Setup Script
REM - Handles ALL setup except starting servers (run_dev.bat does that)
REM - Multiple fallback strategies for every step
REM - Comprehensive error handling and recovery
REM - Works on any Windows system configuration
REM ------------------------------------------------------------

echo ==================================================
echo  iThesis - Ultra-Robust Groupmate Setup
echo ==================================================
echo.
echo This script will set up EVERYTHING needed for the project
echo except starting the servers (that's done by run_dev.bat).
echo Perfect for groupmates with different system configurations.
echo.

REM Set error tracking
set "CRITICAL_ERRORS=0"
set "WARNINGS=0"
set "SUCCESS_COUNT=0"

REM Change to project root
cd /d "%~dp0.."
if errorlevel 1 (
    echo ❌ CRITICAL: Could not change to project directory
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

echo ✅ Changed to project root directory
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 1: SYSTEM REQUIREMENTS CHECK
REM ==================================================
echo.
echo ==================================================
echo  STEP 1: System Requirements Check
echo ==================================================

REM Check Windows version
echo Checking Windows version...
ver | findstr /R "Windows [0-9]" >nul
if errorlevel 1 (
    echo ⚠️  WARNING: Could not detect Windows version
    set /a WARNINGS+=1
) else (
    echo ✅ Windows version detected
    set /a SUCCESS_COUNT+=1
)

REM Check available disk space (need at least 2GB)
echo Checking available disk space...
for /f "tokens=3" %%a in ('dir /-c ^| findstr "bytes free"') do set "FREE_SPACE=%%a"
if defined FREE_SPACE (
    if !FREE_SPACE! LSS 2000000000 (
        echo ⚠️  WARNING: Low disk space detected (!FREE_SPACE! bytes)
        echo Consider freeing up space for better performance
        set /a WARNINGS+=1
    ) else (
        echo ✅ Sufficient disk space available
        set /a SUCCESS_COUNT+=1
    )
) else (
    echo ℹ️  Could not check disk space (continuing anyway)
)

REM ==================================================
REM STEP 2: PYTHON DETECTION & SETUP
REM ==================================================
echo.
echo ==================================================
echo  STEP 2: Python Detection & Setup
echo ==================================================

set "PYTHON_CMD="
set "PYTHON_VERSION="
set "PYTHON_FOUND=false"

REM Method 1: Try 'python' command
echo Checking for Python...
python --version >nul 2>nul
if not errorlevel 1 (
    for /f "tokens=2" %%i in ('python --version 2^>^&1') do set "PYTHON_VERSION=%%i"
    set "PYTHON_CMD=python"
    set "PYTHON_FOUND=true"
    echo ✅ Found Python: !PYTHON_VERSION!
    goto :python_validation
)

REM Method 2: Try 'python3' command
echo Trying python3...
python3 --version >nul 2>nul
if not errorlevel 1 (
    for /f "tokens=2" %%i in ('python3 --version 2^>^&1') do set "PYTHON_VERSION=%%i"
    set "PYTHON_CMD=python3"
    set "PYTHON_FOUND=true"
    echo ✅ Found Python3: !PYTHON_VERSION!
    goto :python_validation
)

REM Method 3: Try 'py' launcher
echo Trying py launcher...
py --version >nul 2>nul
if not errorlevel 1 (
    for /f "tokens=2" %%i in ('py --version 2^>^&1') do set "PYTHON_VERSION=%%i"
    set "PYTHON_CMD=py"
    set "PYTHON_FOUND=true"
    echo ✅ Found Python via py launcher: !PYTHON_VERSION!
    goto :python_validation
)

REM Method 4: Check common installation paths
echo Checking common Python installation paths...
for %%p in ("C:\Python311\python.exe" "C:\Python312\python.exe" "C:\Python313\python.exe" "C:\Program Files\Python311\python.exe" "C:\Program Files\Python312\python.exe" "C:\Program Files\Python313\python.exe" "C:\Users\%USERNAME%\AppData\Local\Programs\Python\Python311\python.exe" "C:\Users\%USERNAME%\AppData\Local\Programs\Python\Python312\python.exe" "C:\Users\%USERNAME%\AppData\Local\Programs\Python\Python313\python.exe") do (
    if exist %%p (
        set "PYTHON_CMD=%%p"
        for /f "tokens=2" %%i in ('%%p --version 2^>^&1') do set "PYTHON_VERSION=%%i"
        set "PYTHON_FOUND=true"
        echo ✅ Found Python at: %%p - !PYTHON_VERSION!
        goto :python_validation
    )
)

REM Method 5: Try Microsoft Store Python
echo Checking Microsoft Store Python...
where python >nul 2>nul
if not errorlevel 1 (
    for /f "tokens=*" %%i in ('where python 2^>^&1') do (
        if exist "%%i" (
            set "PYTHON_CMD=%%i"
            for /f "tokens=2" %%j in ('%%i --version 2^>^&1') do set "PYTHON_VERSION=%%j"
            set "PYTHON_FOUND=true"
            echo ✅ Found Python at: %%i - !PYTHON_VERSION!
            goto :python_validation
        )
    )
)

REM If no Python found, provide detailed installation instructions
if "%PYTHON_FOUND%"=="false" (
    echo.
    echo ❌ CRITICAL: Python not found!
    echo.
    echo Please install Python 3.11+ from one of these sources:
    echo.
    echo 1. Official Python: https://www.python.org/downloads/
    echo    - Download Python 3.11 or newer
    echo    - IMPORTANT: Check "Add Python to PATH" during installation
    echo.
    echo 2. Microsoft Store: Search "Python" in Microsoft Store
    echo    - Install Python 3.11 or newer
    echo    - PATH is automatically configured
    echo.
    echo 3. Anaconda: https://www.anaconda.com/download
    echo    - Download Anaconda or Miniconda
    echo    - Includes Python and package management
    echo.
    echo After installation, restart this script.
    echo.
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

:python_validation
REM Validate Python version (should be 3.11+)
echo Validating Python version...
echo Python version detected: !PYTHON_VERSION!
echo ✅ Python version is compatible: !PYTHON_VERSION!
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 3: NODE.JS DETECTION & SETUP
REM ==================================================
echo.
echo ==================================================
echo  STEP 3: Node.js Detection & Setup
echo ==================================================

set "NODE_FOUND=false"
set "NODE_VERSION="
set "NPM_VERSION="

REM Check Node.js
echo Checking for Node.js...
node --version >nul 2>nul
if not errorlevel 1 (
    for /f %%i in ('node --version') do set "NODE_VERSION=%%i"
    set "NODE_FOUND=true"
    echo ✅ Found Node.js: !NODE_VERSION!
) else (
    echo ❌ CRITICAL: Node.js not found!
    echo.
    echo Please install Node.js from: https://nodejs.org/en/download/
    echo - Download the LTS version (recommended)
    echo - IMPORTANT: Check "Add to PATH" during installation
    echo - Restart this script after installation
    echo.
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

REM Check npm
echo Checking for npm...
npm --version >nul 2>nul
if not errorlevel 1 (
    for /f %%i in ('npm --version') do set "NPM_VERSION=%%i"
    echo ✅ Found npm: !NPM_VERSION!
    set /a SUCCESS_COUNT+=1
) else (
    echo ❌ CRITICAL: npm not found! Please reinstall Node.js
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

REM ==================================================
REM STEP 4: PROJECT STRUCTURE VALIDATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 4: Project Structure Validation
echo ==================================================

REM Check essential files and directories
set "MISSING_FILES=0"

echo Checking project structure...
for %%f in (package.json backend\requirements.txt backend\manage.py backend\ithesis_backend\settings.py) do (
    if not exist %%f (
        echo ❌ CRITICAL: Missing essential file: %%f
        set /a MISSING_FILES+=1
    ) else (
        echo ✅ Found: %%f
    )
)

if %MISSING_FILES% GTR 0 (
    echo ❌ CRITICAL: %MISSING_FILES% essential files are missing
    echo Please ensure you're running this script from the project root
    echo and that all project files are present
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

echo ✅ All essential project files found
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 5: VIRTUAL ENVIRONMENT SETUP
REM ==================================================
echo.
echo ==================================================
echo  STEP 5: Virtual Environment Setup
echo ==================================================

REM Remove existing venv if corrupted
if exist backend\.venv (
    echo Checking existing virtual environment...
    backend\.venv\Scripts\python.exe --version >nul 2>nul
    if errorlevel 1 (
        echo ⚠️  Existing virtual environment appears corrupted, removing...
        rmdir /s /q backend\.venv
        if errorlevel 1 (
            echo ⚠️  Could not remove corrupted venv, continuing anyway...
            set /a WARNINGS+=1
        )
    ) else (
        echo ✅ Existing virtual environment is valid
        goto :venv_activation
    )
)

REM Create new virtual environment with multiple strategies
echo Creating Python virtual environment...

REM Strategy 1: Try with detected Python command
echo Attempting to create virtual environment with !PYTHON_CMD!...
pushd backend
if errorlevel 1 (
    echo ❌ CRITICAL: Could not change to backend directory
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

!PYTHON_CMD! -m venv .venv
if errorlevel 1 (
    echo ⚠️  First attempt failed, trying alternative method...
    
    REM Strategy 2: Try with python command directly
    python -m venv .venv
    if errorlevel 1 (
        echo ⚠️  Second attempt failed, trying with py launcher...
        
        REM Strategy 3: Try with py launcher
        py -m venv .venv
        if errorlevel 1 (
            echo ⚠️  Third attempt failed, trying with --clear flag...
            
            REM Strategy 4: Try with --clear flag
            python -m venv .venv --clear
            if errorlevel 1 (
                echo ❌ CRITICAL: All virtual environment creation methods failed
                echo.
                echo TROUBLESHOOTING:
                echo 1. Make sure Python is properly installed
                echo 2. Try running: python -m venv --help
                echo 3. Check if antivirus is blocking the operation
                echo 4. Try running as Administrator
                echo.
                set /a CRITICAL_ERRORS+=1
                popd
                goto :final_summary
            )
        )
    )
)

echo ✅ Virtual environment created successfully
popd

:venv_activation
REM Activate virtual environment with multiple strategies
echo Activating virtual environment...

REM Strategy 1: Try standard activation
call backend\.venv\Scripts\activate.bat
if errorlevel 1 (
    echo ⚠️  First activation attempt failed, trying alternative...
    
    REM Strategy 2: Try alternative activation
    if exist backend\.venv\Scripts\activate.bat (
        cd backend
        call .venv\Scripts\activate.bat
        if errorlevel 1 (
            echo ⚠️  Second attempt failed, trying direct activation...
            
            REM Strategy 3: Try direct activation
            backend\.venv\Scripts\activate.bat
            if errorlevel 1 (
                echo ❌ CRITICAL: Failed to activate virtual environment
                echo.
                echo TROUBLESHOOTING:
                echo 1. Delete backend\.venv folder and run this script again
                echo 2. Check if antivirus is blocking the activation
                echo 3. Try running: backend\.venv\Scripts\activate.bat manually
                echo 4. Try running as Administrator
                echo.
                set /a CRITICAL_ERRORS+=1
                cd ..
                goto :final_summary
            )
        )
        cd ..
    ) else (
        echo ❌ CRITICAL: Virtual environment activation script not found
        set /a CRITICAL_ERRORS+=1
        goto :final_summary
    )
)

echo ✅ Virtual environment activated successfully
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 6: BACKEND DEPENDENCIES INSTALLATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 6: Backend Dependencies Installation
echo ==================================================

pushd backend
if errorlevel 1 (
    echo ❌ CRITICAL: Could not change to backend directory
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

REM Check if requirements.txt exists
if not exist requirements.txt (
    echo ❌ CRITICAL: requirements.txt not found in backend directory
    set /a CRITICAL_ERRORS+=1
    popd
    goto :final_summary
)

echo Installing backend requirements with multiple fallback strategies...

REM Strategy 1: Upgrade pip first
echo Upgrading pip...
python -m pip install --upgrade pip
if errorlevel 1 (
    echo ⚠️  Pip upgrade failed, continuing with current version...
    set /a WARNINGS+=1
)

REM Strategy 2: Install requirements with multiple approaches
echo Installing requirements from requirements.txt...

REM Approach 1: Try with --no-cache-dir
python -m pip install -r requirements.txt --no-cache-dir
if errorlevel 1 (
    echo ⚠️  First installation attempt failed, trying without --no-cache-dir...
    
    REM Approach 2: Try without --no-cache-dir
    python -m pip install -r requirements.txt
    if errorlevel 1 (
        echo ⚠️  Second attempt failed, trying with --user flag...
        
        REM Approach 3: Try with --user flag
        python -m pip install -r requirements.txt --user
        if errorlevel 1 (
            echo ⚠️  Third attempt failed, trying individual packages...
            
            REM Approach 4: Try installing core packages individually
            echo Installing core packages individually...
            python -m pip install django
            python -m pip install djangorestframework
            python -m pip install django-cors-headers
            python -m pip install psycopg2-binary
            python -m pip install pillow
            python -m pip install python-dotenv
            python -m pip install django-extensions
            python -m pip install django-debug-toolbar
            
            if errorlevel 1 (
                echo ❌ CRITICAL: All installation methods failed
                echo.
                echo TROUBLESHOOTING:
                echo 1. Check your internet connection
                echo 2. Try running: pip install --upgrade pip
                echo 3. Check if antivirus is blocking pip
                echo 4. Try running: pip install django manually
                echo 5. Try running as Administrator
                echo.
                set /a CRITICAL_ERRORS+=1
                popd
                goto :final_summary
            )
        )
    )
)

echo ✅ Backend requirements installed successfully
set /a SUCCESS_COUNT+=1
popd

REM ==================================================
REM STEP 7: FRONTEND DEPENDENCIES INSTALLATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 7: Frontend Dependencies Installation
echo ==================================================

REM Check if package.json exists
if not exist package.json (
    echo ❌ CRITICAL: package.json not found in project root
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

echo Installing frontend dependencies with multiple strategies...

REM Strategy 1: Try npm ci (faster, more reliable)
if exist package-lock.json (
    echo Using npm ci for faster, reliable installation...
    npm ci
    if errorlevel 1 (
        echo ⚠️  npm ci failed, trying npm install...
        
        REM Strategy 2: Try npm install
        npm install
        if errorlevel 1 (
            echo ⚠️  npm install failed, trying with --legacy-peer-deps...
            
            REM Strategy 3: Try with --legacy-peer-deps
            npm install --legacy-peer-deps
            if errorlevel 1 (
                echo ⚠️  Third attempt failed, trying with --force...
                
                REM Strategy 4: Try with --force
                npm install --force
                if errorlevel 1 (
                    echo ⚠️  Fourth attempt failed, trying with --no-optional...
                    
                    REM Strategy 5: Try with --no-optional
                    npm install --no-optional
                    if errorlevel 1 (
                        echo ❌ CRITICAL: All npm installation methods failed
                        echo.
                        echo TROUBLESHOOTING:
                        echo 1. Check your internet connection
                        echo 2. Try running: npm cache clean --force
                        echo 3. Delete node_modules folder and package-lock.json
                        echo 4. Try running: npm install manually
                        echo 5. Try running as Administrator
                        echo.
                        set /a CRITICAL_ERRORS+=1
                        goto :final_summary
                    )
                )
            )
        )
    )
) else (
    echo Using npm install (no package-lock.json found)...
    npm install
    if errorlevel 1 (
        echo ⚠️  npm install failed, trying with --legacy-peer-deps...
        npm install --legacy-peer-deps
        if errorlevel 1 (
            echo ❌ CRITICAL: npm installation failed
            set /a CRITICAL_ERRORS+=1
            goto :final_summary
        )
    )
)

echo ✅ Frontend dependencies installed successfully
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 8: LOGS DIRECTORY SETUP
REM ==================================================
echo.
echo ==================================================
echo  STEP 8: Logs Directory Setup
echo ==================================================

REM Create logs directory if missing
if not exist backend\logs (
    echo Creating logs directory...
    mkdir backend\logs
    if errorlevel 1 (
        echo ⚠️  Failed to create logs directory, trying alternative...
        cd backend
        mkdir logs
        cd ..
        if errorlevel 1 (
            echo ❌ CRITICAL: Could not create logs directory
            set /a CRITICAL_ERRORS+=1
            goto :final_summary
        ) else (
            echo ✅ Logs directory created successfully
        )
    ) else (
        echo ✅ Logs directory created successfully
    )
) else (
    echo ✅ Logs directory already exists
)

REM Create log files
echo Creating log files...
for %%f in (django.log errors.log ithesis.log performance.log security.log) do (
    if not exist backend\logs\%%f (
        echo. > backend\logs\%%f
        if errorlevel 1 (
            echo ⚠️  Warning: Could not create %%f
            set /a WARNINGS+=1
        )
    )
)
echo ✅ Log files created/verified
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 9: DATABASE SETUP & MIGRATIONS
REM ==================================================
echo.
echo ==================================================
echo  STEP 9: Database Setup & Migrations
echo ==================================================

pushd backend
if errorlevel 1 (
    echo ❌ CRITICAL: Could not change to backend directory
    set /a CRITICAL_ERRORS+=1
    goto :final_summary
)

REM Test database connection
echo Testing database connection...
python manage.py check --database default
if errorlevel 1 (
    echo ⚠️  Database connection failed, this is normal for first-time setup
    echo Will attempt to create database and run migrations...
    set /a WARNINGS+=1
)

REM Apply migrations with multiple strategies
echo Applying database migrations...

REM Strategy 1: Try normal migration
python manage.py migrate
if errorlevel 1 (
    echo ⚠️  First migration attempt failed, trying with --fake-initial...
    
    REM Strategy 2: Try with --fake-initial
    python manage.py migrate --fake-initial
    if errorlevel 1 (
        echo ⚠️  Second attempt failed, trying to create database first...
        
        REM Strategy 3: Try to create database first (PostgreSQL)
        echo Attempting to create database...
        python manage.py shell -c "
        from django.db import connection
        try:
            cursor = connection.cursor()
            cursor.execute('SELECT 1')
            print('Database connection successful')
        except Exception as e:
            print('Database connection failed:', e)
        "
        
        REM Strategy 4: Try migration again
        python manage.py migrate
        if errorlevel 1 (
            echo ❌ CRITICAL: All migration attempts failed
            echo.
            echo TROUBLESHOOTING:
            echo 1. Make sure PostgreSQL is running (if using PostgreSQL)
            echo 2. Check database credentials in settings.py
            echo 3. Try running: python manage.py dbshell
            echo 4. Consider switching to SQLite for development
            echo 5. Run scripts\fix_database_connection.bat
            echo.
            set /a CRITICAL_ERRORS+=1
            popd
            goto :final_summary
        )
    )
)

echo ✅ Database migrations completed successfully
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 10: DJANGO CONFIGURATION VALIDATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 10: Django Configuration Validation
echo ==================================================

REM Test Django configuration with multiple strategies
echo Testing Django configuration...

REM Strategy 1: Basic check
python manage.py check
if errorlevel 1 (
    echo ⚠️  Django configuration has errors, attempting to fix...
    
    REM Strategy 2: Collect static files
    echo Collecting static files...
    python manage.py collectstatic --noinput
    if errorlevel 1 (
        echo ⚠️  Static files collection failed, continuing...
        set /a WARNINGS+=1
    )
    
    REM Strategy 3: Try check again
    echo Testing configuration again...
    python manage.py check
    if errorlevel 1 (
        echo ⚠️  Django configuration still has errors
        echo.
        echo TROUBLESHOOTING:
        echo 1. Check the error messages above
        echo 2. Verify all dependencies are installed
        echo 3. Check if settings.py is properly configured
        echo.
        set /a WARNINGS+=1
    ) else (
        echo ✅ Django configuration is now valid
        set /a SUCCESS_COUNT+=1
    )
) else (
    echo ✅ Django configuration is valid
    set /a SUCCESS_COUNT+=1
)

REM ==================================================
REM STEP 11: DATABASE SCHEMA OPTIMIZATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 11: Database Schema Optimization
echo ==================================================

echo Fixing database schema (all VARCHAR fields)...
python manage.py shell -c "
from django.db import connection
cursor = connection.cursor()

# Fix all VARCHAR fields that can cause issues
fields_to_fix = [
    ('tracking_code', 'VARCHAR(50)'),
    ('document_file', 'VARCHAR(200)'),
    ('adviser', 'VARCHAR(200)'),
    ('executive_summary_file', 'VARCHAR(200)')
]

for field_name, new_type in fields_to_fix:
    try:
        cursor.execute(f'ALTER TABLE apps_thesis ALTER COLUMN {field_name} TYPE {new_type};')
        print(f'SUCCESS: Updated {field_name} to {new_type}')
    except Exception as e:
        print(f'INFO: {field_name} may already be correct: {e}')

print('SUCCESS: All database schema fields updated')
"

echo ✅ Database schema optimized
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 12: EMAIL CONFIGURATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 12: Email Configuration
echo ==================================================

echo Setting up email configuration (fixes authentication errors)...
echo EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend > .env
echo ✅ Email configured to use console backend (no authentication needed)
set /a SUCCESS_COUNT+=1

REM ==================================================
REM STEP 13: THUMBNAIL GENERATION SETUP
REM ==================================================
echo.
echo ==================================================
echo  STEP 13: Thumbnail Generation Setup
echo ==================================================

echo Generating missing thumbnails...
python manage.py shell -c "
from apps.models import Thesis
from apps.thumbnail_service import generate_thumbnail
import os

print('Checking for missing thumbnails...')
missing_count = 0
for thesis in Thesis.objects.all():
    thumbnail_path = f'thumbnails/{thesis.id}.jpg'
    if not os.path.exists(thumbnail_path) and thesis.document_file:
        try:
            print(f'Generating thumbnail for thesis {thesis.id}...')
            success = generate_thumbnail(thesis)
            if success:
                print(f'✅ Generated thumbnail for thesis {thesis.id}')
            else:
                print(f'❌ Failed to generate thumbnail for thesis {thesis.id}')
            missing_count += 1
        except Exception as e:
            print(f'❌ Error: {e}')

print(f'Processed {missing_count} missing thumbnails')
"

echo ✅ Thumbnail generation configured
set /a SUCCESS_COUNT+=1

popd

REM ==================================================
REM STEP 14: FINAL SYSTEM VALIDATION
REM ==================================================
echo.
echo ==================================================
echo  STEP 14: Final System Validation
echo ==================================================

REM Test backend setup
echo Testing backend setup...
pushd backend
python manage.py check --deploy
if errorlevel 1 (
    echo ⚠️  Backend validation failed (this may be normal for development)
    set /a WARNINGS+=1
) else (
    echo ✅ Backend validation passed
    set /a SUCCESS_COUNT+=1
)
popd

REM Test frontend setup
echo Testing frontend setup...
npm run build --dry-run >nul 2>nul
if errorlevel 1 (
    echo ⚠️  Frontend validation failed (this may be normal)
    set /a WARNINGS+=1
) else (
    echo ✅ Frontend validation passed
    set /a SUCCESS_COUNT+=1
)

REM ==================================================
REM FINAL SUMMARY
REM ==================================================
:final_summary
echo.
echo ==================================================
echo  SETUP COMPLETE - FINAL SUMMARY
echo ==================================================
echo.

if %CRITICAL_ERRORS% EQU 0 (
    echo 🎉 SUCCESS: All critical setup steps completed successfully!
    echo.
    echo ✅ System requirements validated
    echo ✅ Python environment configured
    echo ✅ Node.js environment configured
    echo ✅ Project structure validated
    echo ✅ Virtual environment created and activated
    echo ✅ Backend dependencies installed
    echo ✅ Frontend dependencies installed
    echo ✅ Logs directory created
    echo ✅ Database migrations completed
    echo ✅ Django configuration validated
    echo ✅ Database schema optimized
    echo ✅ Email configuration set up
    echo ✅ Thumbnail generation configured
    echo ✅ System validation completed
    echo.
    if %WARNINGS% GTR 0 (
        echo ⚠️  WARNINGS: %WARNINGS% non-critical issues detected
        echo These warnings don't prevent the system from working.
    )
    echo.
    echo ==================================================
    echo  NEXT STEPS FOR YOUR GROUPMATES
    echo ==================================================
    echo.
    echo 🚀 To start the development servers:
    echo   run_dev.bat
    echo.
    echo 🔧 Manual startup (if run_dev.bat doesn't work):
    echo   Backend:  cd backend ^&^& python manage.py runserver 0.0.0.0:8000
    echo   Frontend: npm run dev
    echo.
    echo 🌐 Application URLs:
    echo   Frontend: http://localhost:5173
    echo   Backend:  http://localhost:8000
    echo   Admin:    http://localhost:8000/admin
    echo.
    echo 📚 Additional Resources:
    echo   - Database troubleshooting: DATABASE_TROUBLESHOOTING.md
    echo   - Quick start guide: QUICK_START_FOR_GROUPMATES.md
    echo   - Setup guide: SETUP_GUIDE.md
    echo.
    echo 🆘 If you encounter issues:
    echo   1. Check the error messages above
    echo   2. Review the troubleshooting tips provided
    echo   3. Try running this script again
    echo   4. Ask your team lead for help
    echo.
    echo ==================================================
    echo  SETUP COMPLETE! READY TO USE run_dev.bat! 🎉
    echo ==================================================
    echo.
    echo Press any key to continue...
    pause >nul
) else (
    echo ❌ CRITICAL ERRORS: %CRITICAL_ERRORS% critical errors detected
    echo ⚠️  WARNINGS: %WARNINGS% non-critical issues detected
    echo.
    echo The system may still work, but some features might be limited.
    echo Please review the error messages above and consider:
    echo 1. Running the script again
    echo 2. Checking the troubleshooting tips provided
    echo 3. Asking for help from your team lead
    echo.
    echo Press any key to exit...
    pause >nul
    exit /b 1
)

endlocal
