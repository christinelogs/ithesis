@echo off
setlocal ENABLEEXTENSIONS

REM ------------------------------------------------------------
REM iThesis - Network Access Test
REM - Tests if the system is accessible from the network
REM ------------------------------------------------------------

echo.
echo ==================================================
echo  iThesis Network Access Test
echo ==================================================
echo.

REM --- Get local IP address ---
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set "LOCAL_IP=%%a"
    set "LOCAL_IP=!LOCAL_IP: =!"
    goto :found_ip
)
:found_ip

echo Your local IP address: %LOCAL_IP%
echo.

REM --- Test backend access ---
echo Testing backend access...
curl -s -o nul -w "Backend Status: %%{http_code}\n" http://%LOCAL_IP%:8000/api/health/ 2>nul
if errorlevel 1 (
    echo Backend: NOT ACCESSIBLE (curl not found or server not running)
) else (
    echo Backend: ACCESSIBLE
)

echo.

REM --- Test frontend access ---
echo Testing frontend access...
curl -s -o nul -w "Frontend Status: %%{http_code}\n" http://%LOCAL_IP%:5173/ 2>nul
if errorlevel 1 (
    echo Frontend: NOT ACCESSIBLE (curl not found or server not running)
) else (
    echo Frontend: ACCESSIBLE
)

echo.
echo ==================================================
echo  Access URLs
echo ==================================================
echo.
echo Frontend: http://%LOCAL_IP%:5173
echo Backend:  http://%LOCAL_IP%:8000
echo.
echo Share these URLs with your groupmates!
echo.
echo ==================================================
echo  Manual Test Instructions
echo ==================================================
echo.
echo 1. Open a web browser on another device (phone, tablet, etc.)
echo 2. Make sure it's connected to the same WiFi network
echo 3. Go to: http://%LOCAL_IP%:5173
echo 4. The iThesis application should load
echo.
echo If it doesn't work:
echo - Check Windows Firewall settings
echo - Make sure both servers are running
echo - Verify all devices are on the same network
echo.
pause
