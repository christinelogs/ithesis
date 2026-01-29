# iThesis Development Server Starter
# PowerShell version - more reliable than batch

Write-Host ""
Write-Host "========================================"
Write-Host "   Starting iThesis Development Server"
Write-Host "========================================"
Write-Host ""

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host "[Step 1/4] Checking prerequisites..." -ForegroundColor Cyan
Write-Host ""

# Check Python
try {
    python --version | Out-Null
    Write-Host "[OK] Python found" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Python not found" -ForegroundColor Red
    pause
    exit 1
}

# Check Node.js
try {
    node --version | Out-Null
    Write-Host "[OK] Node.js found" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Node.js not found" -ForegroundColor Red
    pause
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "[Step 2/4] Starting Redis..." -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$redisPath = Join-Path $scriptDir "Redis-8.2.2-Windows-x64-cygwin-with-Service"
$redisExe = Join-Path $redisPath "redis-server.exe"

if (Test-Path $redisExe) {
    Start-Process cmd -ArgumentList "/k", "cd /d `"$redisPath`" && redis-server.exe redis.conf" -WindowStyle Normal
    Start-Sleep -Seconds 2
    Write-Host "[OK] Redis started" -ForegroundColor Green
} else {
    Write-Host "[SKIPPED] Redis not found" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "[Step 3/4] Starting Django Backend..." -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$backendPath = Join-Path $scriptDir "backend"
Start-Process cmd -ArgumentList "/k", "cd /d `"$backendPath`" && set ES_ENABLED=false && python manage.py runserver 127.0.0.1:8000" -WindowStyle Normal
Start-Sleep -Seconds 3
Write-Host "[OK] Django started" -ForegroundColor Green

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "[Step 4/4] Starting React Frontend..." -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Start-Process cmd -ArgumentList "/k", "cd /d `"$scriptDir`" && npx vite" -WindowStyle Normal
Start-Sleep -Seconds 3
Write-Host "[OK] React started" -ForegroundColor Green

Write-Host ""
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "   ALL SERVICES STARTED!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Cyan
Write-Host "Backend:  http://localhost:8000" -ForegroundColor Cyan
Write-Host "Admin:    http://localhost:8000/admin" -ForegroundColor Cyan
Write-Host ""
Write-Host "Opening browser in 3 seconds..."
Write-Host ""

Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"

Write-Host ""
Write-Host "================================================" -ForegroundColor Yellow
Write-Host "  CONTROL WINDOW - Keep this window open!" -ForegroundColor Yellow
Write-Host "================================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "All services running in separate windows."
Write-Host "Press Ctrl+C or close this window to stop."
Write-Host ""

# Keep window open
while ($true) {
    Start-Sleep -Seconds 3600
    Write-Host "[$((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))] Services running..."
}

