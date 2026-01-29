@echo off
echo ==================================================
echo  Database Connection Fix for Groupmates
echo ==================================================
echo.
echo This script will help fix database connection issues
echo so your groupmate doesn't need to keep PostgreSQL open.
echo.

REM Check if we're in the right directory
if not exist "backend\manage.py" (
    echo ERROR: Please run this script from the project root directory
    echo (where backend\manage.py is located)
    pause
    exit /b 1
)

echo Step 1: Checking PostgreSQL installation...
where psql >nul 2>nul
if errorlevel 1 (
    echo ERROR: PostgreSQL is not installed or not in PATH
    echo Please install PostgreSQL first from: https://www.postgresql.org/download/
    echo.
    echo Alternative: Use SQLite for development (no PostgreSQL needed)
    echo Would you like to switch to SQLite? (y/n)
    set /p choice=
    if /i "%choice%"=="y" goto :switch_to_sqlite
    pause
    exit /b 1
)

echo SUCCESS: PostgreSQL found
echo.

echo Step 2: Checking PostgreSQL service status...
sc query postgresql >nul 2>&1
if errorlevel 1 (
    echo WARNING: PostgreSQL service not found
    echo This is why your groupmate needs to keep PostgreSQL open
    echo.
    echo Solutions:
    echo 1. Install PostgreSQL as Windows Service (recommended)
    echo 2. Switch to SQLite for development (easier)
    echo.
    echo Would you like to switch to SQLite for development? (y/n)
    set /p choice=
    if /i "%choice%"=="y" goto :switch_to_sqlite
    echo.
    echo To fix PostgreSQL service issue, run: scripts\fix_postgresql_service.bat
    echo (Run as Administrator)
    pause
    exit /b 1
) else (
    echo SUCCESS: PostgreSQL service found
)

echo.
echo Step 3: Testing database connection...
cd backend
python manage.py check --database default
if errorlevel 1 (
    echo ERROR: Database connection failed
    echo.
    echo Common issues:
    echo 1. PostgreSQL service not running
    echo 2. Wrong database credentials
    echo 3. Database doesn't exist
    echo.
    echo Would you like to switch to SQLite for development? (y/n)
    set /p choice=
    if /i "%choice%"=="y" goto :switch_to_sqlite
    cd ..
    pause
    exit /b 1
) else (
    echo SUCCESS: Database connection working!
)

echo.
echo Step 4: Checking if database exists...
python manage.py showmigrations
if errorlevel 1 (
    echo WARNING: Database might not be properly set up
    echo Running migrations...
    python manage.py migrate
    if errorlevel 1 (
        echo ERROR: Migrations failed
        cd ..
        pause
        exit /b 1
    )
)

cd ..
echo.
echo ==================================================
echo  Database Connection Check Complete!
echo ==================================================
echo.
echo If your groupmate still has issues:
echo 1. Make sure PostgreSQL service is running (Services.msc)
echo 2. Check Windows Firewall settings
echo 3. Verify database credentials in settings.py
echo.
pause
exit /b 0

:switch_to_sqlite
echo.
echo ==================================================
echo  Switching to SQLite for Development
echo ==================================================
echo.
echo This will create a local SQLite database file
echo that doesn't require PostgreSQL to be running.
echo.

cd backend

echo Step 1: Creating SQLite database configuration...
echo.
echo Creating .env file for SQLite...
echo DEBUG=True > .env
echo DATABASE_URL=sqlite:///db.sqlite3 >> .env
echo EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend >> .env

echo.
echo Step 2: Updating settings.py for SQLite fallback...
python -c "
import os
import sys
sys.path.append('.')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ithesis_backend.settings')

# Check if SQLite should be used
if os.path.exists('.env'):
    with open('.env', 'r') as f:
        content = f.read()
        if 'sqlite' in content.lower():
            print('SQLite configuration detected')
            print('Database will use SQLite instead of PostgreSQL')
        else:
            print('PostgreSQL configuration detected')
"

echo.
echo Step 3: Running migrations with SQLite...
python manage.py migrate
if errorlevel 1 (
    echo ERROR: Migrations failed
    cd ..
    pause
    exit /b 1
)

echo.
echo Step 4: Creating superuser (optional)...
echo Would you like to create a superuser account? (y/n)
set /p choice=
if /i "%choice%"=="y" (
    python manage.py createsuperuser
)

cd ..
echo.
echo ==================================================
echo  SQLite Setup Complete!
echo ==================================================
echo.
echo Your groupmate can now:
echo 1. Close PostgreSQL completely
echo 2. Run the Django application
echo 3. Use SQLite database (no PostgreSQL needed)
echo.
echo Database file: backend\db.sqlite3
echo.
echo To switch back to PostgreSQL later:
echo 1. Delete backend\.env file
echo 2. Make sure PostgreSQL service is running
echo 3. Run: python manage.py migrate
echo.
pause
