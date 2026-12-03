$root = $PSScriptRoot
$backendPath = Join-Path $root "backend"
$python = Join-Path $backendPath ".venv\Scripts\python.exe"
$backendEnv = Join-Path $backendPath ".env"
$apiUrl = "http://127.0.0.1:8000/"

if (-not (Test-Path $python)) {
    Write-Host "[X] No se encontro el entorno virtual del backend." -ForegroundColor Red
    Write-Host "    Ejecuta primero .\run-app.ps1 para configurar el proyecto."
    exit 1
}

if (-not (Test-Path $backendEnv)) {
    Write-Host "[X] No se encontro backend\.env." -ForegroundColor Red
    Write-Host "    Ejecuta primero .\run-app.ps1 para configurar el proyecto."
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

try {
    $response = Invoke-RestMethod -Uri $apiUrl -TimeoutSec 2
}
catch {
    Write-Host "[..] Iniciando backend..." -ForegroundColor Yellow
    Start-Process -FilePath $python `
        -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000") `
        -WorkingDirectory $backendPath

    $response = $null
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            $response = Invoke-RestMethod -Uri $apiUrl -TimeoutSec 2
            break
        }
        catch { }
    }
}

if ($response.message -ne "Anxiety Support API running") {
    Write-Host "[X] El backend no respondio correctamente en $apiUrl" -ForegroundColor Red
    Write-Host "    Ejecuta .\run-app.ps1 para iniciar la interfaz completa."
    exit 1
}

Write-Host "[OK] API activa en $apiUrl" -ForegroundColor Green
Write-Host "     Documentacion: http://127.0.0.1:8000/docs"
