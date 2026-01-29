@echo off
title Fix Analytics and Access Codes

echo.
echo ========================================
echo    Fix Analytics and Access Codes
echo ========================================
echo.

cd /d "%~dp0backend"

echo Step 1: Running diagnostics...
echo.
python test_endpoints.py
echo.

echo ========================================
echo.
choice /C YN /M "Do you want to run the fix command (recommended if you saw errors or warnings)"

if errorlevel 2 goto :skip_fix
if errorlevel 1 goto :run_fix

:run_fix
echo.
echo Running fix command...
python manage.py fix_analytics_and_codes --create-sample-data
echo.
goto :end

:skip_fix
echo.
echo Skipped fix command.
echo.

:end
echo ========================================
echo.
echo Done! Please refresh your browser pages:
echo - Usage Analytics page
echo - Access Codes page
echo.
echo If issues persist, check the Django backend window for errors.
echo.
pause

