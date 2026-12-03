$root = $PSScriptRoot
$python = Join-Path $root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    $python = (Get-Command python -ErrorAction Stop).Source
}

Start-Process -WindowStyle Hidden -FilePath $python -ArgumentList "-m","uvicorn","app.main:app","--port","8000" -WorkingDirectory (Join-Path $root "backend")
Start-Sleep -Seconds 4
curl.exe -s http://localhost:8000/
