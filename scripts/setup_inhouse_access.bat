@echo off
setlocal ENABLEEXTENSIONS ENABLEDELAYEDEXPANSION

REM ------------------------------------------------------------
REM iThesis - In-House Access Setup
REM - Configures the project for local network access
REM - Allows other devices on the same network to access the system
REM ------------------------------------------------------------

echo.
echo ==================================================
echo  iThesis In-House Access Setup
echo ==================================================
echo.
echo This will configure your project for local network access.
echo Other devices on the same network will be able to access
echo the system using your computer's IP address.
echo.

REM --- Get local IP address ---
echo Getting your local IP address...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set "LOCAL_IP=%%a"
    set "LOCAL_IP=!LOCAL_IP: =!"
    goto :found_ip
)
:found_ip

if "%LOCAL_IP%"=="" (
    echo ERROR: Could not determine local IP address.
    echo Please check your network connection and try again.
    pause
    exit /b 1
)

echo Your local IP address: %LOCAL_IP%
echo.

REM --- Configure Django settings for network access ---
echo Configuring Django for network access...

REM Create a backup of current settings
if exist "backend\ithesis_backend\settings.py" (
    copy "backend\ithesis_backend\settings.py" "backend\ithesis_backend\settings.py.backup" >nul
    echo ✅ Backed up current settings
)

REM Update ALLOWED_HOSTS in settings.py
echo Updating ALLOWED_HOSTS...
powershell -Command "(Get-Content 'backend\ithesis_backend\settings.py') -replace 'ALLOWED_HOSTS = \[.*\]', 'ALLOWED_HOSTS = [\"localhost\", \"127.0.0.1\", \"%LOCAL_IP%\", \"0.0.0.0\"]' | Set-Content 'backend\ithesis_backend\settings.py'"

REM --- Configure Vite for network access ---
echo Configuring Vite for network access...

REM Create a backup of current vite config
if exist "vite.config.ts" (
    copy "vite.config.ts" "vite.config.ts.backup" >nul
    echo ✅ Backed up current Vite config
)

REM Update vite.config.ts to include host configuration
echo Updating Vite configuration...
powershell -Command "
$content = Get-Content 'vite.config.ts' -Raw
$newContent = $content -replace 'export default defineConfig\({', 'export default defineConfig({
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },'
Set-Content 'vite.config.ts' -Value $newContent
"

REM --- Create network startup script ---
echo Creating network startup script...
(
echo @echo off
echo setlocal ENABLEEXTENSIONS
echo.
echo echo ==================================================
echo echo  iThesis - Network Access Mode
echo echo ==================================================
echo echo.
echo echo Starting iThesis for network access...
echo echo.
echo echo Your local IP: %LOCAL_IP%
echo echo.
echo echo Access URLs:
echo echo   Frontend: http://%LOCAL_IP%:5173
echo echo   Backend:  http://%LOCAL_IP%:8000
echo echo.
echo echo Other devices on your network can access using these URLs.
echo echo.
echo echo Starting servers...
echo echo.
echo.
echo REM Start backend server
echo start "iThesis Backend" cmd /k "cd backend && python manage.py runserver 0.0.0.0:8000"
echo.
echo REM Wait a moment for backend to start
echo timeout /t 3 /nobreak >nul
echo.
echo REM Start frontend server
echo start "iThesis Frontend" cmd /k "npm run dev -- --host"
echo.
echo echo.
echo echo ==================================================
echo echo  Servers Started!
echo echo ==================================================
echo echo.
echo echo Frontend: http://%LOCAL_IP%:5173
echo echo Backend:  http://%LOCAL_IP%:8000
echo echo.
echo echo Press any key to stop servers...
echo pause >nul
echo.
echo REM Stop servers
echo taskkill /f /im python.exe >nul 2>&1
echo taskkill /f /im node.exe >nul 2>&1
echo echo Servers stopped.
) > "run_network.bat"

echo ✅ Created network startup script: run_network.bat

REM --- Create network access guide ---
echo Creating network access guide...
(
echo # iThesis Network Access Guide
echo.
echo ## Quick Start
echo 1. Run `run_network.bat` to start the servers
echo 2. Share these URLs with your groupmates:
echo    - Frontend: http://%LOCAL_IP%:5173
echo    - Backend:  http://%LOCAL_IP%:8000
echo.
echo ## Access Information
echo - **Your Computer IP**: %LOCAL_IP%
echo - **Frontend URL**: http://%LOCAL_IP%:5173
echo - **Backend URL**: http://%LOCAL_IP%:8000
echo.
echo ## For Groupmates
echo 1. Connect to the same WiFi network as your computer
echo 2. Open browser and go to: http://%LOCAL_IP%:5173
echo 3. The system should work normally
echo.
echo ## Troubleshooting
echo - If access doesn't work, check Windows Firewall settings
echo - Make sure all devices are on the same network
echo - Try disabling Windows Firewall temporarily for testing
echo.
echo ## Security Note
echo - This setup allows access from your local network only
echo - For production, use proper security measures
echo - Consider using VPN for remote access
) > "NETWORK_ACCESS_GUIDE.md"

echo ✅ Created network access guide: NETWORK_ACCESS_GUIDE.md

REM --- Check Windows Firewall ---
echo.
echo ==================================================
echo  Windows Firewall Check
echo ==================================================
echo.
echo Checking Windows Firewall status...
netsh advfirewall show allprofiles state | findstr "State"
echo.
echo If Windows Firewall is ON, you may need to allow Python and Node.js
echo through the firewall for network access to work.
echo.

REM --- Final instructions ---
echo.
echo ==================================================
echo  Setup Complete!
echo ==================================================
echo.
echo Your iThesis project is now configured for network access.
echo.
echo NEXT STEPS:
echo 1. Run 'run_network.bat' to start the servers
echo 2. Share these URLs with your groupmates:
echo    - Frontend: http://%LOCAL_IP%:5173
echo    - Backend:  http://%LOCAL_IP%:8000
echo.
echo IMPORTANT NOTES:
echo - All devices must be on the same WiFi network
echo - Windows Firewall may block access (check if needed)
echo - Your computer must stay on for others to access
echo.
echo Press any key to continue...
pause >nul

echo.
echo Starting network servers now...
call run_network.bat
