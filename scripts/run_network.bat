@echo off
setlocal ENABLEEXTENSIONS

REM ------------------------------------------------------------
REM iThesis - Network Access Mode
REM - Starts servers for local network access
REM - Allows other devices on the same network to access the system
REM ------------------------------------------------------------

echo.
echo ==================================================
echo  iThesis - Network Access Mode
echo ==================================================
echo.

REM --- Get local IP address ---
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
echo Access URLs:
echo   Frontend: http://%LOCAL_IP%:5173
echo   Backend:  http://%LOCAL_IP%:8000
echo.
echo Other devices on your network can access using these URLs.
echo.
echo Starting servers...
echo.

REM --- Start backend server ---
echo Starting Django backend server...
start "iThesis Backend" cmd /k "cd backend && python manage.py runserver 0.0.0.0:8000"

REM --- Wait a moment for backend to start ---
echo Waiting for backend to start...
timeout /t 3 /nobreak >nul

REM --- Start frontend server ---
echo Starting Vite frontend server...
start "iThesis Frontend" cmd /k "npm run dev -- --host"

echo.
echo ==================================================
echo  Servers Started!
echo ==================================================
echo.
echo Frontend: http://%LOCAL_IP%:5173
echo Backend:  http://%LOCAL_IP%:8000
echo.
echo Your groupmates can now access the system using:
echo   http://%LOCAL_IP%:5173
echo.
echo IMPORTANT:
echo - Keep this window open while others are using the system
echo - All devices must be on the same WiFi network
echo - Windows Firewall may need to allow Python and Node.js
echo.
echo Press any key to stop servers...
pause >nul

REM --- Stop servers ---
echo.
echo Stopping servers...
taskkill /f /im python.exe >nul 2>&1
taskkill /f /im node.exe >nul 2>&1
echo Servers stopped.
echo.
pause
