# تشغيل الموقع محلياً (واجهة + API) على http://127.0.0.1:8000/
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Api = Join-Path $Root "tools\local_api_server.py"
$env:PYTHONIOENCODING = "utf-8"

Write-Host "Starting storefront + API on http://127.0.0.1:8000 ..."
Write-Host "Salla checkout endpoint: /api/salla/checkout (auto-enables when store settings exist)."
Write-Host "If Admin API token is missing, run: python tools\salla_token_catcher.py + ngrok, then install app."
Start-Process -FilePath "python" -ArgumentList "`"$Api`"" -WorkingDirectory $Root -WindowStyle Minimized
Start-Sleep -Seconds 1
Start-Process "http://127.0.0.1:8000/index.html"
Write-Host "Open: http://127.0.0.1:8000/index.html"
Write-Host "Keep the Python window running while browsing."
