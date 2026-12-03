# Kali Sync Diagnostic Script (PowerShell)
# This script checks if your changes are properly synced to Kali

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "KALI SYNC DIAGNOSTIC SCRIPT" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Check 1: Git status
Write-Host "1. Checking Git status..." -ForegroundColor Yellow
$status = git status --porcelain
if ([string]::IsNullOrEmpty($status)) {
    Write-Host "✓ No uncommitted changes" -ForegroundColor Green
} else {
    Write-Host "✗ You have uncommitted changes!" -ForegroundColor Red
    Write-Host "  Unstaged changes:"
    git diff --name-only
    Write-Host "  Staged changes:"
    git diff --cached --name-only
}
Write-Host ""

# Check 2: Branch comparison with remote
Write-Host "2. Checking if local branch is ahead/behind remote..." -ForegroundColor Yellow
git fetch origin 2>&1 | Out-Null
$statusOutput = git status -sb
Write-Host "  Branch status: $statusOutput"
if ($statusOutput -match "behind") {
    Write-Host "✗ Local branch is BEHIND remote - need to pull" -ForegroundColor Red
    Write-Host "  Run: git pull"
} elseif ($statusOutput -match "ahead") {
    Write-Host "⚠ Local branch is AHEAD of remote - need to push" -ForegroundColor Yellow
    Write-Host "  Run: git push"
} else {
    Write-Host "✓ Local branch is up to date with remote" -ForegroundColor Green
}
Write-Host ""

# Check 3: Recent commits
Write-Host "3. Recent commits (last 5):" -ForegroundColor Yellow
git log --oneline -5
Write-Host ""

# Check 4: Social feature files
Write-Host "4. Checking social feature files..." -ForegroundColor Yellow
$files = @(
    "backend/internal/httpapi/social.go",
    "backend/internal/social/likes.go",
    "backend/internal/social/subscriptions.go",
    "backend/internal/social/history.go",
    "backend/migrations/0004_social_features.up.sql",
    "frontend/src/lib/api/social.js",
    "frontend/src/features/watch/WatchPage.jsx"
)

foreach ($file in $files) {
    if (Test-Path $file) {
        Write-Host "✓ $file exists" -ForegroundColor Green
    } else {
        Write-Host "✗ $file is missing" -ForegroundColor Red
    }
}
Write-Host ""

# Check 5: Check if docker-compose.yml exists
Write-Host "5. Checking Docker Compose configuration..." -ForegroundColor Yellow
if (Test-Path "deploy/docker-compose.yml") {
    Write-Host "✓ docker-compose.yml exists" -ForegroundColor Green
    Write-Host "  Services defined:"
    Select-String -Path "deploy/docker-compose.yml" -Pattern "^\s+[a-z-]+:" | ForEach-Object {
        $service = $_.Line -replace ":", "" -replace "\s+", ""
        Write-Host "   - $service"
    }
} else {
    Write-Host "✗ docker-compose.yml not found" -ForegroundColor Red
}
Write-Host ""

# Check 6: Remote URL
Write-Host "6. Git remote URL:" -ForegroundColor Yellow
git remote -v
Write-Host ""

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "DIAGNOSTIC COMPLETE" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps to sync to Kali:" -ForegroundColor White
Write-Host "1. Commit your changes: git commit -m 'feat: update social features'" -ForegroundColor White
Write-Host "2. Push to remote: git push" -ForegroundColor White
Write-Host "3. On Kali, pull changes: git pull" -ForegroundColor White
Write-Host "4. On Kali, rebuild containers: docker compose -f deploy/docker-compose.yml up --build -d" -ForegroundColor White
Write-Host "5. On Kali, run migrations: docker compose -f deploy/docker-compose.yml exec api go run ./cmd/migrate" -ForegroundColor White
Write-Host ""
