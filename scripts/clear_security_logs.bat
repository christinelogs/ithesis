@echo off
setlocal ENABLEEXTENSIONS

REM ------------------------------------------------------------
REM iThesis - Clear Security Logs
REM - Clears the security warning logs
REM - Useful for testing after fixing security middleware
REM ------------------------------------------------------------

echo.
echo ========================================
echo iThesis Security Logs Cleaner
echo ========================================
echo.
echo This will clear the security warning logs.
echo.

REM Navigate to backend directory
cd backend

REM Clear the Django log file
if exist "logs\django.log" (
    echo Clearing Django logs...
    del "logs\django.log" 2>nul
    echo ✅ Django logs cleared
) else (
    echo ℹ️  No Django logs found
)

REM Clear other log files
if exist "logs\security.log" (
    echo Clearing security logs...
    del "logs\security.log" 2>nul
    echo ✅ Security logs cleared
)

if exist "logs\errors.log" (
    echo Clearing error logs...
    del "logs\errors.log" 2>nul
    echo ✅ Error logs cleared
)

if exist "logs\performance.log" (
    echo Clearing performance logs...
    del "logs\performance.log" 2>nul
    echo ✅ Performance logs cleared
)

echo.
echo ========================================
echo Logs Cleared Successfully!
echo ========================================
echo.
echo The security middleware has been updated to:
echo ✅ Skip localhost requests (127.0.0.1)
echo ✅ Skip legitimate API endpoints (/api/)
echo ✅ Only flag truly suspicious patterns
echo.
echo You should no longer see "Suspicious request" warnings
echo for normal admin API calls.
echo.
echo Press any key to exit...
pause >nul
