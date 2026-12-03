# ============================================================
#  run-app.ps1 — Arranca TODO el sistema de una sola vez
#  Uso:  powershell -ExecutionPolicy Bypass -File run-app.ps1
#  (o clic derecho > "Ejecutar con PowerShell")
# ============================================================

$root = $PSScriptRoot
$venvPython = "$root\backend\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    $venvPython = (Get-Command python -ErrorAction Stop).Source
}

Write-Host "`n=== Anxiety Support System ===" -ForegroundColor Cyan

# ---------- 1. Backend ----------
$backendRunning = $false
try {
    $null = Invoke-WebRequest -Uri "http://localhost:8000/" -UseBasicParsing -TimeoutSec 2
    $backendRunning = $true
    Write-Host "[OK] El backend ya esta corriendo en http://localhost:8000" -ForegroundColor Green
}
catch {
    Write-Host "[..] Iniciando backend (FastAPI)..." -ForegroundColor Yellow
    Start-Process -WindowStyle Minimized -FilePath $venvPython `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--port", "8000" `
        -WorkingDirectory "$root\backend"
    Start-Sleep -Seconds 4
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:8000/" -UseBasicParsing -TimeoutSec 3
        Write-Host "[OK] Backend corriendo en http://localhost:8000" -ForegroundColor Green
    }
    catch {
        Write-Host "[X] No se pudo iniciar el backend. Revisa la ventana que se abrio." -ForegroundColor Red
        exit 1
    }
}

# ---------- 2. Frontend (Vite) ----------
$frontendPort = $null
foreach ($p in 5173, 5174, 5175) {
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:$p/" -UseBasicParsing -TimeoutSec 2
        $frontendPort = $p
        break
    }
    catch { }
}

if ($frontendPort) {
    Write-Host "[OK] El frontend ya esta corriendo en http://localhost:$frontendPort" -ForegroundColor Green
}
else {
    Write-Host "[..] Iniciando frontend (Vite)..." -ForegroundColor Yellow
    Start-Process -WindowStyle Minimized -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev" `
        -WorkingDirectory "$root\web-app-vite"
    # Esperar a que Vite responda (max 20s)
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        foreach ($p in 5173, 5174, 5175) {
            try {
                $null = Invoke-WebRequest -Uri "http://localhost:$p/" -UseBasicParsing -TimeoutSec 1
                $frontendPort = $p
                break
            }
            catch { }
        }
        if ($frontendPort) { break }
    }
    if ($frontendPort) {
        Write-Host "[OK] Frontend corriendo en http://localhost:$frontendPort" -ForegroundColor Green
    }
    else {
        Write-Host "[X] El frontend no respondio. Revisa la ventana que se abrio." -ForegroundColor Red
        exit 1
    }
}

# ---------- 3. Abrir navegador ----------
Write-Host "[..] Abriendo navegador..." -ForegroundColor Yellow
Start-Process "http://localhost:$frontendPort"

Write-Host "`n=== Todo listo! La app esta abierta en http://localhost:$frontendPort ===" -ForegroundColor Cyan
Write-Host "Para detener: cierra las ventanas minimizadas de Python y Node." -ForegroundColor Gray
