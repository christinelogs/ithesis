$ErrorActionPreference = 'Stop'

# ---------------------------
# Versions / Download URLs
# ---------------------------
# NOTE: URLs may change over time. If a download fails, update the URL and re-run setup.

$PythonVersion = '3.11.9'
$PythonInstallerUrl = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-amd64.exe"

$NodeVersion = '20.11.1'
$NodeMsiUrl = "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-x64.msi"

$PostgresVersion = '16.3-1'
$PostgresInstallerUrl = "https://get.enterprisedb.com/postgresql/postgresql-$PostgresVersion-windows-x64.exe"

# ---------------------------
# PostgreSQL config
# ---------------------------
$PgHost = '127.0.0.1'
$PgPort = 5432
$PgSuperUser = 'postgres'
$PgSuperPassword = 'postgres'   # Change after setup if needed
$PgDatabase = 'ithesis_db'

# Typical EDB defaults
$PgServiceName = 'postgresql-x64-16'
$PgInstallDir = 'C:\Program Files\PostgreSQL\16'
$PgDataDir = 'C:\Program Files\PostgreSQL\16\data'

# ---------------------------
# Project paths / behavior
# ---------------------------
$BackendDir = Join-Path $PSScriptRoot '..\..\backend' | Resolve-Path
$FrontendDir = Join-Path $PSScriptRoot '..\..' | Resolve-Path

# Optional components
$InstallRedisService = $true


