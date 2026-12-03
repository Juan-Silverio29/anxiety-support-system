$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$backendPath = Join-Path $root "backend"
$frontendPath = Join-Path $root "web-app-vite"
$venvPython = Join-Path $backendPath ".venv\Scripts\python.exe"
$requirements = Join-Path $root "requirements.txt"
$backendEnv = Join-Path $backendPath ".env"

Write-Host "`n=== Anxiety Support System ===" -ForegroundColor Cyan

$pythonCommand = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCommand) {
    Write-Host "[X] Python no esta instalado o no esta disponible en PATH." -ForegroundColor Red
    Write-Host "    Instala Python 3.11 o superior y vuelve a abrir PowerShell."
    exit 1
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $nodeCommand -or -not $npmCommand) {
    $programsPath = Join-Path $env:LOCALAPPDATA "Programs"
    if (Test-Path $programsPath) {
        foreach ($nodeDirectory in Get-ChildItem -Path $programsPath -Directory -Filter "nodejs-v*" -ErrorAction SilentlyContinue) {
            $nodePath = Join-Path $nodeDirectory.FullName "node.exe"
            $npmPath = Join-Path $nodeDirectory.FullName "npm.cmd"
            if ((Test-Path $nodePath) -and (Test-Path $npmPath)) {
                $nodeCommand = [pscustomobject]@{ Source = $nodePath }
                $npmCommand = [pscustomobject]@{ Source = $npmPath }
                $env:Path = "$($nodeDirectory.FullName);$env:Path"
                break
            }
        }
    }
}
if (-not $nodeCommand -or -not $npmCommand) {
    Write-Host "[X] No se encontro Node.js/npm." -ForegroundColor Red
    Write-Host "    Instala Node.js LTS desde https://nodejs.org/ (incluye npm)." -ForegroundColor Yellow
    Write-Host "    Luego cierra y vuelve a abrir PowerShell y ejecuta este script otra vez."
    exit 1
}

$nodeVersion = (& $nodeCommand.Source --version).Trim()
if ($nodeVersion -notmatch "^v(\d+)\.(\d+)\.(\d+)") {
    Write-Host "[X] No se pudo identificar la version de Node.js ($nodeVersion)." -ForegroundColor Red
    exit 1
}
$nodeMajor = [int]$matches[1]
$nodeMinor = [int]$matches[2]
$nodePatch = [int]$matches[3]
$nodeSupported = $nodeMajor -gt 22 -or
    ($nodeMajor -eq 22 -and $nodeMinor -ge 12) -or
    ($nodeMajor -eq 20 -and ($nodeMinor -gt 19 -or ($nodeMinor -eq 19 -and $nodePatch -ge 0)))
if (-not $nodeSupported) {
    Write-Host "[X] Vite necesita Node.js 20.19+ o 22.12+ (detectado: $nodeVersion)." -ForegroundColor Red
    Write-Host "    Instala una version LTS desde https://nodejs.org/ y vuelve a abrir PowerShell."
    exit 1
}

if (-not (Test-Path (Join-Path $frontendPath "package.json"))) {
    Write-Host "[X] No se encontro web-app-vite\package.json." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $venvPython)) {
    Write-Host "[..] Creando entorno virtual de Python..." -ForegroundColor Yellow
    & $pythonCommand.Source -m venv (Join-Path $backendPath ".venv")
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[X] No se pudo crear el entorno virtual de Python." -ForegroundColor Red
        exit 1
    }
}

& $venvPython -c "import fastapi, uvicorn, sqlalchemy, pydantic_settings, dotenv, jose, passlib, email_validator, cryptography" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "[..] Instalando dependencias del backend..." -ForegroundColor Yellow
    & $venvPython -m pip install -r $requirements
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[X] No se pudieron instalar las dependencias del backend." -ForegroundColor Red
        exit 1
    }
}

if (-not (Test-Path $backendEnv)) {
    $secretKey = & $venvPython -c "import secrets; print(secrets.token_urlsafe(32))"
    $contactsEncryptionKey = & $venvPython -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    if ($LASTEXITCODE -ne 0 -or -not $secretKey -or -not $contactsEncryptionKey) {
        Write-Host "[X] No se pudo generar la configuracion local del backend." -ForegroundColor Red
        exit 1
    }
    @(
        "DATABASE_URL=sqlite:///../anxiety.db"
        "SECRET_KEY=$secretKey"
        "CONTACTS_ENCRYPTION_KEY=$contactsEncryptionKey"
    ) | Set-Content -Path $backendEnv -Encoding ascii
    Write-Host "[OK] Configuracion local creada en backend\.env" -ForegroundColor Green
}

if (-not (Select-String -Path $backendEnv -Pattern "^CONTACTS_ENCRYPTION_KEY=.+" -Quiet)) {
    $contactsEncryptionKey = & $venvPython -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    if ($LASTEXITCODE -ne 0 -or -not $contactsEncryptionKey) {
        Write-Host "[X] No se pudo generar la clave de cifrado de contactos." -ForegroundColor Red
        exit 1
    }
    Add-Content -Path $backendEnv -Value "CONTACTS_ENCRYPTION_KEY=$contactsEncryptionKey" -Encoding ascii
    Write-Host "[OK] Clave de cifrado de contactos agregada a backend\.env" -ForegroundColor Green
}

$frontendModules = Join-Path $frontendPath "node_modules"
if (-not (Test-Path $frontendModules)) {
    Write-Host "[..] Instalando dependencias del frontend..." -ForegroundColor Yellow
    Push-Location $frontendPath
    try {
        & $npmCommand.Source ci
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[X] No se pudieron instalar las dependencias del frontend." -ForegroundColor Red
            exit 1
        }
    }
    finally {
        Pop-Location
    }
}

$backendRunning = $false
try {
    $backendResponse = Invoke-RestMethod -Uri "http://127.0.0.1:8000/" -TimeoutSec 2
    $backendRunning = $backendResponse.message -eq "Anxiety Support API running"
}
catch { }

if ($backendRunning) {
    Write-Host "[OK] Backend disponible en http://127.0.0.1:8000" -ForegroundColor Green
}
else {
    Write-Host "[..] Iniciando backend..." -ForegroundColor Yellow
    Start-Process -FilePath $venvPython `
        -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000") `
        -WorkingDirectory $backendPath

    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            $backendResponse = Invoke-RestMethod -Uri "http://127.0.0.1:8000/" -TimeoutSec 2
            if ($backendResponse.message -eq "Anxiety Support API running") {
                $backendRunning = $true
                break
            }
        }
        catch { }
    }

    if (-not $backendRunning) {
        Write-Host "[X] El backend no respondio en http://127.0.0.1:8000." -ForegroundColor Red
        Write-Host "    Revisa la ventana del backend para ver el error."
        exit 1
    }
    Write-Host "[OK] Backend disponible en http://127.0.0.1:8000" -ForegroundColor Green
}

$frontendPort = $null
foreach ($port in 5173, 5174, 5175) {
    try {
        $null = Invoke-WebRequest -Uri "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 2
        $frontendPort = $port
        break
    }
    catch { }
}

if ($frontendPort) {
    Write-Host "[OK] Frontend disponible en http://127.0.0.1:$frontendPort" -ForegroundColor Green
}
else {
    Write-Host "[..] Iniciando frontend..." -ForegroundColor Yellow
    Start-Process -FilePath $npmCommand.Source `
        -ArgumentList @("run", "dev", "--", "--host", "127.0.0.1") `
        -WorkingDirectory $frontendPath

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        foreach ($port in 5173, 5174, 5175) {
            try {
                $null = Invoke-WebRequest -Uri "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 2
                $frontendPort = $port
                break
            }
            catch { }
        }
        if ($frontendPort) { break }
    }

    if (-not $frontendPort) {
        Write-Host "[X] El frontend no respondio. Revisa la ventana de npm." -ForegroundColor Red
        exit 1
    }
    Write-Host "[OK] Frontend disponible en http://127.0.0.1:$frontendPort" -ForegroundColor Green
}

Write-Host "[..] Abriendo navegador..." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$frontendPort"
Write-Host "`n=== Todo listo: http://127.0.0.1:$frontendPort ===" -ForegroundColor Cyan
