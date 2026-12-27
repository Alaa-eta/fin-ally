# Start FinAlly in Docker (Windows PowerShell).
# Usage: [$env:PORT = 8000;] scripts\start_windows.ps1 [-Build] [-Open]
param(
    [switch]$Build,
    [switch]$Open
)

$Name = "finally"
$Port = if ($env:PORT) { $env:PORT } else { "8000" }
$Root = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $Root ".env"

function Fail($Message) {
    Write-Host "Error: $Message" -ForegroundColor Red
    exit 1
}

function Test-Running {
    (docker container inspect -f "{{.State.Running}}" $Name 2>$null) -eq "true"
}

function Test-PortInUse {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $client.Connect("127.0.0.1", [int]$Port); return $true }
    catch { return $false }
    finally { $client.Dispose() }
}

function Start-Container {
    docker rm -f $Name 2>$null | Out-Null
    if (Test-PortInUse) {
        Fail "port $Port is already in use. Choose another one: `$env:PORT = 8080"
    }
    docker run -d --name $Name -p "127.0.0.1:${Port}:8000" `
        -v finally-data:/app/db --env-file $EnvFile $Name | Out-Null
    if ($LASTEXITCODE -ne 0) { Fail "the container could not be started." }
}

function Wait-UntilHealthy {
    for ($i = 0; $i -lt 60 -and (Test-Running); $i++) {
        if ((docker inspect -f "{{.State.Health.Status}}" $Name) -eq "healthy") { return }
        Start-Sleep -Seconds 1
    }
    docker logs --tail 30 $Name
    Fail "FinAlly did not become healthy. See the log above."
}

docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { Fail "Docker is not running. Start Docker Desktop and try again." }
if (-not (Test-Path $EnvFile)) {
    Fail ".env is missing. Copy .env.example to .env, then add your OpenRouter API key."
}

docker image inspect $Name 2>$null | Out-Null
if ($Build -or $LASTEXITCODE -ne 0) {
    docker build -t $Name $Root
    if ($LASTEXITCODE -ne 0) { Fail "the image build failed." }
}

if ((Test-Running) -and -not $Build) {
    Write-Host "Already running. To apply .env or port changes, run stop_windows.ps1 first."
} else {
    Start-Container
}
Wait-UntilHealthy

$Address = docker port $Name 8000/tcp | Select-Object -First 1
$Url = "http://$Address" -replace "127\.0\.0\.1", "localhost"
Write-Host "FinAlly is running at $Url"

if ($Open) { Start-Process $Url }
