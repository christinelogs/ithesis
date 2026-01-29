@echo off 
echo Starting iThesis Monitoring Stack... 
echo. 

echo [1/3] Checking Prometheus installation...
if exist "C:\prometheus-3.7.1.windows-amd64\prometheus.exe" (
    echo ✅ Prometheus found, starting...
    start "Prometheus" cmd /k "cd C:\prometheus-3.7.1.windows-amd64 && prometheus.exe --config.file=prometheus.yml"
    echo Waiting 5 seconds for Prometheus to start...
    timeout /t 5 /nobreak > nul
) else (
    echo ⚠️  Prometheus not found at C:\prometheus-3.7.1.windows-amd64
    echo    Please install Prometheus first or run without monitoring
    echo    Continuing without Prometheus...
)
echo. 

echo [2/3] Starting Grafana... 
echo Please start Grafana manually or install as service 
echo. 

echo [3/3] Starting iThesis with monitoring... 
call run_dev.bat 
echo. 
echo ======================================== 
echo    Monitoring Stack Started! 
echo ======================================== 
echo. 
echo Prometheus: http://localhost:9090 
echo Grafana: http://localhost:3000 
echo iThesis: http://localhost:5173 
echo. 
pause 
