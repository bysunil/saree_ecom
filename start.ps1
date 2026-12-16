param(
    [switch]$Build,
    [switch]$Clean
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

Write-Host "=== Kalyani Heritage Handlooms: Step-by-Step Startup ===" -ForegroundColor Cyan

# Step 1: Ensure .env exists
Write-Host "`n[1/6] Checking .env configuration..." -ForegroundColor Yellow
if (-not (Test-Path (Join-Path $RootDir ".env"))) {
    Copy-Item (Join-Path $RootDir ".env.example") (Join-Path $RootDir ".env")
    Write-Host "Created .env from .env.example" -ForegroundColor Green
} else {
    Write-Host ".env already exists." -ForegroundColor Green
}

# Step 2: Check Docker Desktop is running
Write-Host "`n[2/6] Verifying Docker Desktop engine..." -ForegroundColor Yellow
$dockerOk = $true
try {
    docker info | Out-Null
    if ($LASTEXITCODE -ne 0) { $dockerOk = $false }
} catch {
    $dockerOk = $false
}
if (-not $dockerOk) {
    Write-Host "Docker Desktop is not running. Please start Docker Desktop and re-run .\start.ps1." -ForegroundColor Red
    exit 1
}
Write-Host "Docker engine is running." -ForegroundColor Green

# Step 3: Start Postgres, Redis, FastAPI Backend, and Celery Worker
# Only pass --build when -Build is specified or local images don't exist yet.
Write-Host "`n[3/6] Starting Docker Compose services (Postgres, Redis, Backend, Worker)..." -ForegroundColor Yellow
$backendImg = docker images -q saree_ecom-backend
$wacrmImg = docker images -q saree_ecom-wacrm
if ($Build -or -not $backendImg -or -not $wacrmImg) {
    docker compose up --build -d
} else {
    docker compose up -d
}
if ($LASTEXITCODE -ne 0) {
    Write-Host "docker compose up failed." -ForegroundColor Red
    exit 1
}

# Step 4: Wait for Postgres health & run Alembic migrations
Write-Host "`n[4/6] Waiting for PostgreSQL and running Alembic migrations..." -ForegroundColor Yellow
$retries = 20
for ($i = 1; $i -le $retries; $i++) {
    docker compose exec -T postgres pg_isready -U saree_user -d saree_ecom | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 2
}
docker compose exec -T backend alembic upgrade head
if ($LASTEXITCODE -ne 0) {
    Write-Host "Alembic migration failed." -ForegroundColor Red
    exit 1
}

# Step 5: Seed initial weavers, sarees, policies, coupons & demo accounts
Write-Host "`n[5/6] Seeding database..." -ForegroundColor Yellow
docker compose exec -T backend python -m app.seed
if ($LASTEXITCODE -ne 0) {
    Write-Host "Database seeding failed." -ForegroundColor Red
    exit 1
}

# Step 6: Install frontend dependencies if needed & start Next.js dev server
Write-Host "`n[6/6] Starting Next.js 15 Storefront & Ops Portal..." -ForegroundColor Yellow
$FrontendDir = Join-Path $RootDir "frontend"
Set-Location $FrontendDir
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "Installing npm dependencies..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "npm install failed." -ForegroundColor Red
        exit 1
    }
}

Write-Host "`n=== All Services Ready ===" -ForegroundColor Green
Write-Host "Storefront:    http://localhost:3000"
Write-Host "Ops Portal:    http://localhost:3000/admin/dashboard"
Write-Host "Backend API:   http://localhost:8000/docs"
Write-Host "Demo Customer: ananya@example.com / Saree@123"
Write-Host "Demo Admin:    admin@kalyaniheritage.in / Admin@123"
Write-Host "Coupon Code:   FESTIVE2000`n"

if ($Clean -and (Test-Path (Join-Path $FrontendDir ".next"))) {
    Remove-Item -Recurse -Force (Join-Path $FrontendDir ".next")
}

Write-Host "Press Ctrl+C at any time to stop both Frontend and Backend.`n" -ForegroundColor Cyan

try {
    npm run dev
} finally {
    Write-Host "`nShutting down Frontend and Backend (docker compose down)..." -ForegroundColor Yellow
    Set-Location $RootDir
    docker compose down
    Write-Host "All services stopped cleanly." -ForegroundColor Green
}
