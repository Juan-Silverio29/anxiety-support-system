$root = $PSScriptRoot
$python = Join-Path $root "backend\.venv\Scripts\python.exe"
$backendPath = Join-Path $root "backend"
$backendEnv = Join-Path $backendPath ".env"

if (-not (Test-Path $python) -or -not (Test-Path $backendEnv)) {
    Write-Host "[X] Ejecuta .\run-app.ps1 para configurar el backend antes de reiniciarlo." -ForegroundColor Red
    exit 1
}

if (-not (Select-String -Path $backendEnv -Pattern "^CONTACTS_ENCRYPTION_KEY=.+" -Quiet -ErrorAction SilentlyContinue)) {
    $contactsEncryptionKey = & $python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    if ($LASTEXITCODE -ne 0 -or -not $contactsEncryptionKey) {
        Write-Host "[X] No se pudo generar la clave de cifrado. Ejecuta .\run-app.ps1." -ForegroundColor Red
        exit 1
    }
    Add-Content -Path $backendEnv -Value "CONTACTS_ENCRYPTION_KEY=$contactsEncryptionKey" -Encoding ascii
}

$listenerProcessIds = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
foreach ($listenerProcessId in $listenerProcessIds) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $listenerProcessId"
    if ($null -eq $process -or -not $process.CommandLine.Contains($python) -or $process.CommandLine -notlike "*app.main:app*") {
        Write-Host "[X] El puerto 8000 esta siendo usado por otro proceso; no se detuvo." -ForegroundColor Red
        exit 1
    }
    Stop-Process -Id $listenerProcessId -Force
}

Start-Process -WindowStyle Hidden -FilePath $python `
    -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000") `
    -WorkingDirectory $backendPath

$response = $null
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        $response = Invoke-RestMethod -Uri "http://127.0.0.1:8000/" -TimeoutSec 2
        break
    }
    catch { }
}

if ($response.message -ne "Anxiety Support API running") {
    Write-Host "[X] El backend no respondio correctamente en http://127.0.0.1:8000/" -ForegroundColor Red
    exit 1
}

Write-Host "[OK] Backend reiniciado en http://127.0.0.1:8000/" -ForegroundColor Green
