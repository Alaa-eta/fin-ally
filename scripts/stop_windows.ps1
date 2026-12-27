# Stop FinAlly (Windows PowerShell). The finally-data volume is kept.

docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error: Docker is not running." -ForegroundColor Red
    exit 1
}

docker container inspect finally 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
    docker stop finally | Out-Null
    docker rm finally | Out-Null
    Write-Host "FinAlly stopped. Your data is kept in the finally-data volume."
} else {
    Write-Host "FinAlly is not running."
    exit 0
}
