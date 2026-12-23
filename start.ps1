# Doubt Bridge - Windows Startup Helper
# Usage: .\start.ps1

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  DOUBT BRIDGE - Full-Stack Launcher" -ForegroundColor Cyan
Write-Host "  No Doubt Is Too Small. No Question Is Too Silly." -ForegroundColor Gray
Write-Host "==============================================" -ForegroundColor Cyan

# Check MySQL port 3306
$mysqlUp = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect("127.0.0.1", 3306, $null, $null)
    $mysqlUp = $iar.AsyncWaitHandle.WaitOne(1000, $false)
    $tcp.Close()
} catch {}

if (-not $mysqlUp) {
    Write-Host "[WARN] MySQL is not listening on 127.0.0.1:3306." -ForegroundColor Yellow
    Write-Host "       Start MySQL from XAMPP Control Panel (or MySQL service) and re-run." -ForegroundColor Yellow
    exit 1
}

Write-Host "[OK] MySQL detected on port 3306." -ForegroundColor Green
Write-Host "[1/3] Initializing database schema & demo seed data..." -ForegroundColor Cyan
python backend/seed_db.py

Write-Host "[2/3] Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\backend'; python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"

Write-Host "[3/3] Starting React frontend on http://localhost:5173 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; npm.cmd run dev"

Write-Host ""
Write-Host "Doubt Bridge is launching!" -ForegroundColor Green
Write-Host "  Frontend : http://localhost:5173"
Write-Host "  API Docs : http://127.0.0.1:8000/docs"
Write-Host "  Student  : student@doubtbridge.edu / Student@123"
Write-Host "  Teacher  : teacher@doubtbridge.edu / Teacher@123"
