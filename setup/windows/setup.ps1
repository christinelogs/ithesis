$ErrorActionPreference = 'Stop'

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   iThesis One-PC Setup (Windows)" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Load config
. "$PSScriptRoot\config.ps1"

$CacheDir = Join-Path $PSScriptRoot ".cache"
New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null

function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p = New-Object Security.Principal.WindowsPrincipal($id)
  return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-Admin)) {
  Write-Host "[ERROR] Please run setup as Administrator." -ForegroundColor Red
  Write-Host "Right-click SETUP_HERE.bat -> Run as administrator." -ForegroundColor Yellow
  pause
  exit 1
}

# Ensure TLS1.2 for downloads
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.ServicePointManager]::SecurityProtocol
} catch {}

function Test-Cmd([string]$Name) {
  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Download-File([string]$Url, [string]$OutFile) {
  if (Test-Path $OutFile) {
    Write-Host "[SKIP] Already downloaded: $([IO.Path]::GetFileName($OutFile))" -ForegroundColor DarkGray
    return
  }
  Write-Host "[DL] $Url" -ForegroundColor Cyan
  Write-Host "     -> $OutFile" -ForegroundColor DarkGray
  Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing
}

function Ensure-Python {
  Write-Host ""
  Write-Host "== Python ==" -ForegroundColor Cyan
  if (Test-Cmd "python") {
    $v = (python --version 2>&1)
    Write-Host "[OK] Found: $v" -ForegroundColor Green
    return
  }

  $installer = Join-Path $CacheDir "python-$PythonVersion-amd64.exe"
  Download-File -Url $PythonInstallerUrl -OutFile $installer

  Write-Host "[INSTALL] Python $PythonVersion" -ForegroundColor Cyan
  $args = "/quiet InstallAllUsers=1 PrependPath=1 Include_test=0"
  $p = Start-Process -FilePath $installer -ArgumentList $args -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "Python installer failed with exit code $($p.ExitCode)" }

  # Refresh PATH for current session (best-effort)
  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
  if (-not (Test-Cmd "python")) { throw "Python installed but not found on PATH. Reboot or re-open PowerShell, then re-run setup." }
  Write-Host "[OK] Python installed" -ForegroundColor Green
}

function Ensure-Node {
  Write-Host ""
  Write-Host "== Node.js ==" -ForegroundColor Cyan
  if (Test-Cmd "node") {
    $v = (node --version 2>&1)
    Write-Host "[OK] Found: $v" -ForegroundColor Green
    return
  }

  $msi = Join-Path $CacheDir "node-v$NodeVersion-x64.msi"
  Download-File -Url $NodeMsiUrl -OutFile $msi

  Write-Host "[INSTALL] Node.js v$NodeVersion" -ForegroundColor Cyan
  $args = "/i `"$msi`" /qn /norestart"
  $p = Start-Process -FilePath "msiexec.exe" -ArgumentList $args -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "Node MSI install failed with exit code $($p.ExitCode)" }

  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
  if (-not (Test-Cmd "node")) { throw "Node installed but not found on PATH. Reboot or re-open PowerShell, then re-run setup." }
  Write-Host "[OK] Node installed" -ForegroundColor Green
}

function Find-Psql {
  $candidates = @()
  $roots = @(
    "C:\Program Files\PostgreSQL",
    "C:\Program Files (x86)\PostgreSQL"
  )
  foreach ($r in $roots) {
    if (Test-Path $r) {
      $candidates += Get-ChildItem -Path $r -Filter "psql.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
    }
  }
  if ($candidates.Count -gt 0) { return $candidates | Sort-Object | Select-Object -Last 1 }
  return $null
}

function Ensure-Postgres {
  Write-Host ""
  Write-Host "== PostgreSQL ==" -ForegroundColor Cyan

  $psql = Find-Psql
  if ($psql) {
    Write-Host "[OK] Found psql: $psql" -ForegroundColor Green
    return $psql
  }

  $installer = Join-Path $CacheDir "postgresql-$PostgresVersion-windows-x64.exe"
  Download-File -Url $PostgresInstallerUrl -OutFile $installer

  Write-Host "[INSTALL] PostgreSQL (unattended)" -ForegroundColor Cyan
  Write-Host "         Service: $PgServiceName, Port: $PgPort, DB: $PgDatabase" -ForegroundColor DarkGray

  # EDB installer commonly supports these flags; if they change, fallback to manual install.
  $args = @(
    "--mode", "unattended",
    "--unattendedmodeui", "none",
    "--superpassword", $PgSuperPassword,
    "--serverport", $PgPort,
    "--servicename", $PgServiceName,
    "--prefix", "`"$PgInstallDir`"",
    "--datadir", "`"$PgDataDir`""
  ) -join " "

  $p = Start-Process -FilePath $installer -ArgumentList $args -Wait -PassThru
  if ($p.ExitCode -ne 0) {
    Write-Host "[WARN] PostgreSQL unattended install may have failed (exit $($p.ExitCode))." -ForegroundColor Yellow
    Write-Host "       Opening installer interactively. Finish install, then re-run setup." -ForegroundColor Yellow
    Start-Process -FilePath $installer
    throw "PostgreSQL unattended install failed."
  }

  $psql = Find-Psql
  if (-not $psql) { throw "PostgreSQL installed but psql.exe not found. Re-run setup after confirming install." }
  Write-Host "[OK] PostgreSQL installed" -ForegroundColor Green
  return $psql
}

function Ensure-Db([string]$PsqlExe) {
  Write-Host ""
  Write-Host "== Database init ==" -ForegroundColor Cyan

  $env:PGPASSWORD = $PgSuperPassword

  # Wait briefly for service start
  Start-Sleep -Seconds 2

  $test = & $PsqlExe -h $PgHost -p $PgPort -U $PgSuperUser -d postgres -tAc "SELECT 1" 2>$null
  if ($test -ne "1") {
    throw "Unable to connect to PostgreSQL at $PgHost`:$PgPort as $PgSuperUser. Ensure the service is running and password is correct in config.ps1."
  }

  $exists = & $PsqlExe -h $PgHost -p $PgPort -U $PgSuperUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$PgDatabase'" 2>$null
  if ($exists -eq "1") {
    Write-Host "[OK] Database already exists: $PgDatabase" -ForegroundColor Green
    return
  }

  Write-Host "[CREATE] Database: $PgDatabase" -ForegroundColor Cyan
  & $PsqlExe -h $PgHost -p $PgPort -U $PgSuperUser -d postgres -c "CREATE DATABASE $PgDatabase;" | Out-Null
  Write-Host "[OK] Database created" -ForegroundColor Green
}

function Ensure-Redis {
  if (-not $InstallRedisService) { return }

  Write-Host ""
  Write-Host "== Redis (optional) ==" -ForegroundColor Cyan

  $redisRoot = Join-Path $FrontendDir "Redis-8.2.2-Windows-x64-cygwin-with-Service"
  $redisExe = Join-Path $redisRoot "redis-server.exe"
  if (-not (Test-Path $redisExe)) {
    Write-Host "[SKIP] Redis folder not found in repo. App will use memory cache." -ForegroundColor Yellow
    return
  }

  # Try to install service if script exists
  $installBat = Join-Path $redisRoot "install_redis_service.bat"
  if (Test-Path $installBat) {
    # Check service existence
    $svc = Get-Service -Name "Redis" -ErrorAction SilentlyContinue
    if (-not $svc) {
      Write-Host "[INSTALL] Installing Redis service..." -ForegroundColor Cyan
      Start-Process -FilePath $installBat -WorkingDirectory $redisRoot -Wait
    }
  }

  # Start service if present
  $svc2 = Get-Service -Name "Redis" -ErrorAction SilentlyContinue
  if ($svc2) {
    if ($svc2.Status -ne "Running") {
      Start-Service -Name "Redis" -ErrorAction SilentlyContinue
    }
    Write-Host "[OK] Redis service ready" -ForegroundColor Green
  } else {
    Write-Host "[INFO] Redis service not installed; START_HERE.bat can run redis-server.exe in a window." -ForegroundColor DarkGray
  }
}

function Setup-Backend {
  Write-Host ""
  Write-Host "== Backend deps + migrate ==" -ForegroundColor Cyan

  Set-Location $BackendDir

  $venvDir = Join-Path $BackendDir ".venv"
  $py = "python"
  if (-not (Test-Path $venvDir)) {
    Write-Host "[VENV] Creating backend virtualenv..." -ForegroundColor Cyan
    & $py -m venv $venvDir
  }

  $venvPy = Join-Path $venvDir "Scripts\python.exe"
  if (-not (Test-Path $venvPy)) { throw "Virtualenv python not found at $venvPy" }

  Write-Host "[PIP] Installing backend requirements..." -ForegroundColor Cyan
  & $venvPy -m pip install --upgrade pip | Out-Null
  & $venvPy -m pip install -r "requirements.txt"

  Write-Host "[DB] Running migrations..." -ForegroundColor Cyan
  # Uses settings.py DB config (defaults to localhost:5432 postgres/postgres ithesis_db)
  & $venvPy "manage.py" migrate
}

function Setup-Frontend {
  Write-Host ""
  Write-Host "== Frontend deps ==" -ForegroundColor Cyan
  Set-Location $FrontendDir

  if (-not (Test-Path (Join-Path $FrontendDir "package.json"))) {
    throw "package.json not found at $FrontendDir"
  }

  Write-Host "[NPM] Installing frontend dependencies..." -ForegroundColor Cyan
  npm install
}

function Done-Message {
  Write-Host ""
  Write-Host "========================================" -ForegroundColor Green
  Write-Host "   Setup Complete" -ForegroundColor Green
  Write-Host "========================================" -ForegroundColor Green
  Write-Host ""
  Write-Host "Next steps:" -ForegroundColor Cyan
  Write-Host "1) Start the app: double-click `START_HERE.bat` in the ithesis folder" -ForegroundColor White
  Write-Host "2) Open: http://localhost:5173" -ForegroundColor White
  Write-Host ""
}

try {
  Ensure-Python
  Ensure-Node
  $psql = Ensure-Postgres
  Ensure-Db -PsqlExe $psql
  Ensure-Redis
  Setup-Backend
  Setup-Frontend
  Done-Message
} catch {
  Write-Host ""
  Write-Host "[FAILED] $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "See: setup/windows/README.md for troubleshooting." -ForegroundColor Yellow
  Write-Host ""
  pause
  exit 1
}

pause


