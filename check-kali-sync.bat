@echo off
REM Kali Sync Diagnostic Script (Batch)
REM This script checks if your changes are properly synced to Kali

echo ==========================================
echo KALI SYNC DIAGNOSTIC SCRIPT
echo ==========================================
echo.

echo 1. Checking Git status...
git status --short
echo.

echo 2. Checking if local branch is ahead/behind remote...
git fetch origin
git status -sb
echo.

echo 3. Recent commits (last 5):
git log --oneline -5
echo.

echo 4. Checking social feature files...
if exist "backend\internal\httpapi\social.go" (
    echo [OK] backend\internal\httpapi\social.go exists
) else (
    echo [MISSING] backend\internal\httpapi\social.go
)
if exist "backend\internal\social\likes.go" (
    echo [OK] backend\internal\social\likes.go exists
) else (
    echo [MISSING] backend\internal\social\likes.go
)
if exist "backend\internal\social\subscriptions.go" (
    echo [OK] backend\internal\social\subscriptions.go exists
) else (
    echo [MISSING] backend\internal\social\subscriptions.go
)
if exist "backend\internal\social\history.go" (
    echo [OK] backend\internal\social\history.go exists
) else (
    echo [MISSING] backend\internal\social\history.go
)
if exist "backend\migrations\0004_social_features.up.sql" (
    echo [OK] backend\migrations\0004_social_features.up.sql exists
) else (
    echo [MISSING] backend\migrations\0004_social_features.up.sql
)
if exist "frontend\src\lib\api\social.js" (
    echo [OK] frontend\src\lib\api\social.js exists
) else (
    echo [MISSING] frontend\src\lib\api\social.js
)
if exist "frontend\src\features\watch\WatchPage.jsx" (
    echo [OK] frontend\src\features\watch\WatchPage.jsx exists
) else (
    echo [MISSING] frontend\src\features\watch\WatchPage.jsx
)
echo.

echo 5. Checking Docker Compose configuration...
if exist "deploy\docker-compose.yml" (
    echo [OK] docker-compose.yml exists
    echo Services defined:
    findstr /R "^[a-z-]*:" deploy\docker-compose.yml
) else (
    echo [MISSING] docker-compose.yml not found
)
echo.

echo 6. Git remote URL:
git remote -v
echo.

echo ==========================================
echo DIAGNOSTIC COMPLETE
echo ==========================================
echo.
echo Next steps to sync to Kali:
echo 1. Commit your changes: git commit -m "feat: update social features"
echo 2. Push to remote: git push
echo 3. On Kali, pull changes: git pull
echo 4. On Kali, rebuild containers: docker compose -f deploy/docker-compose.yml up --build -d
echo 5. On Kali, run migrations: docker compose -f deploy/docker-compose.yml exec api go run ./cmd/migrate
echo.
