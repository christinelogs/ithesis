@echo off
echo ==================================================
echo  PostgreSQL Service Setup & Fix
echo ==================================================
echo.
echo This script will help fix PostgreSQL service issues
echo so your groupmate doesn't need to keep PostgreSQL open.
echo.

REM Check if PostgreSQL is installed
where psql >nul 2>nul
if errorlevel 1 (
    echo ERROR: PostgreSQL is not installed or not in PATH
    echo Please install PostgreSQL first from: https://www.postgresql.org/download/
    pause
    exit /b 1
)

echo Step 1: Checking PostgreSQL installation...
psql --version
if errorlevel 1 (
    echo ERROR: PostgreSQL command line tools not found
    pause
    exit /b 1
)

echo.
echo Step 2: Setting up PostgreSQL as Windows Service...
echo.
echo IMPORTANT: This requires Administrator privileges!
echo.

REM Check if running as administrator
net session >nul 2>&1
if errorlevel 1 (
    echo ERROR: This script must be run as Administrator
    echo Right-click on this file and select "Run as administrator"
    pause
    exit /b 1
)

echo Step 3: Installing PostgreSQL as Windows Service...
echo.

REM Try to find PostgreSQL installation directory
set PG_INSTALL_DIR=
if exist "C:\Program Files\PostgreSQL\16\bin\pg_ctl.exe" (
    set PG_INSTALL_DIR=C:\Program Files\PostgreSQL\16
) else if exist "C:\Program Files\PostgreSQL\15\bin\pg_ctl.exe" (
    set PG_INSTALL_DIR=C:\Program Files\PostgreSQL\15
) else if exist "C:\Program Files\PostgreSQL\14\bin\pg_ctl.exe" (
    set PG_INSTALL_DIR=C:\Program Files\PostgreSQL\14
) else if exist "C:\Program Files\PostgreSQL\13\bin\pg_ctl.exe" (
    set PG_INSTALL_DIR=C:\Program Files\PostgreSQL\13
) else (
    echo ERROR: PostgreSQL installation not found in standard locations
    echo Please check your PostgreSQL installation
    pause
    exit /b 1
)

echo Found PostgreSQL at: %PG_INSTALL_DIR%
echo.

REM Install PostgreSQL service
echo Installing PostgreSQL as Windows Service...
"%PG_INSTALL_DIR%\bin\pg_ctl.exe" register -N "postgresql" -D "%PG_INSTALL_DIR%\data"
if errorlevel 1 (
    echo WARNING: Service registration failed. Trying alternative method...
    sc create postgresql binPath= "%PG_INSTALL_DIR%\bin\postgres.exe" -D "%PG_INSTALL_DIR%\data" start= auto
    if errorlevel 1 (
        echo ERROR: Failed to create PostgreSQL service
        echo Please run this script as Administrator and ensure PostgreSQL is properly installed
        pause
        exit /b 1
    )
)

echo.
echo Step 4: Starting PostgreSQL Service...
net start postgresql
if errorlevel 1 (
    echo WARNING: Failed to start service automatically
    echo You may need to start it manually from Services.msc
) else (
    echo SUCCESS: PostgreSQL service started successfully!
)

echo.
echo Step 5: Setting service to start automatically...
sc config postgresql start= auto
if errorlevel 1 (
    echo WARNING: Failed to set automatic startup
    echo You may need to configure this manually in Services.msc
) else (
    echo SUCCESS: PostgreSQL will now start automatically with Windows
)

echo.
echo Step 6: Testing database connection...
echo.
echo Testing connection to PostgreSQL...
psql -U postgres -c "SELECT version();" >nul 2>&1
if errorlevel 1 (
    echo WARNING: Database connection test failed
    echo You may need to:
    echo 1. Set up PostgreSQL user password
    echo 2. Configure pg_hba.conf for local connections
    echo 3. Check if database is running on correct port
) else (
    echo SUCCESS: Database connection test passed!
)

echo.
echo ==================================================
echo  PostgreSQL Service Setup Complete!
echo ==================================================
echo.
echo Your groupmate should now be able to:
echo 1. Close PostgreSQL application
echo 2. Restart their computer
echo 3. Run the Django application without opening PostgreSQL
echo.
echo If issues persist, check:
echo - Services.msc (look for 'postgresql' service)
echo - Windows Firewall settings
echo - PostgreSQL configuration files
echo.
pause
