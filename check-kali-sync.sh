#!/bin/bash

# Kali Sync Diagnostic Script
# This script checks if your changes are properly synced from Windows to Kali

echo "=========================================="
echo "KALI SYNC DIAGNOSTIC SCRIPT"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Check 1: Git status
echo -e "${CYAN}1. Checking Git status...${NC}"
if git diff --quiet && git diff --cached --quiet; then
    echo -e "${GREEN}✓${NC} No uncommitted changes"
else
    echo -e "${RED}✗${NC} You have uncommitted changes!"
    echo "  Unstaged changes:"
    git diff --name-only
    echo "  Staged changes:"
    git diff --cached --name-only
fi
echo ""

# Check 2: Branch comparison with remote
echo -e "${CYAN}2. Checking if local branch is ahead/behind remote...${NC}"
git fetch origin
STATUS=$(git status -sb)
echo "  Branch status: $STATUS"
if echo "$STATUS" | grep -q "behind"; then
    echo -e "${RED}✗${NC} Local branch is BEHIND remote - need to pull"
    echo "  Run: git pull"
elif echo "$STATUS" | grep -q "ahead"; then
    echo -e "${YELLOW}⚠${NC} Local branch is AHEAD of remote - need to push"
    echo "  Run: git push"
else
    echo -e "${GREEN}✓${NC} Local branch is up to date with remote"
fi
echo ""

# Check 3: Recent commits
echo -e "${CYAN}3. Recent commits (last 5):${NC}"
git log --oneline -5
echo ""

# Check 4: Social feature files
echo -e "${CYAN}4. Checking social feature files...${NC}"
FILES=(
    "backend/internal/httpapi/social.go"
    "backend/internal/social/likes.go"
    "backend/internal/social/subscriptions.go"
    "backend/internal/social/history.go"
    "backend/migrations/0004_social_features.up.sql"
    "frontend/src/lib/api/social.js"
    "frontend/src/features/watch/WatchPage.jsx"
)

for file in "${FILES[@]}"; do
    if [ -f "$file" ]; then
        echo -e "${GREEN}✓${NC} $file exists"
    else
        echo -e "${RED}✗${NC} $file is missing"
    fi
done
echo ""

# Check 5: Check if docker-compose.yml exists
echo -e "${CYAN}5. Checking Docker Compose configuration...${NC}"
if [ -f "deploy/docker-compose.yml" ]; then
    echo -e "${GREEN}✓${NC} docker-compose.yml exists"
    echo "  Services defined:"
    grep -E "^\s+[a-z-]+:" deploy/docker-compose.yml | sed 's/://g' | awk '{print "   - " $1}'
else
    echo -e "${RED}✗${NC} docker-compose.yml not found"
fi
echo ""

# Check 6: Check Docker containers
echo -e "${CYAN}6. Checking Docker containers...${NC}"
if docker ps --format "table {{.Names}}\t{{.Status}}" | grep -q "seethrough"; then
    echo -e "${GREEN}✓${NC} Docker containers are running"
    docker ps --format "table {{.Names}}\t{{.Status}}" | grep seethrough
else
    echo -e "${YELLOW}⚠${NC} No seethrough containers running"
    echo "  Run: docker compose -f deploy/docker-compose.yml up -d"
fi
echo ""

# Check 7: Remote URL
echo -e "${CYAN}7. Git remote URL:${NC}"
git remote -v
echo ""

echo -e "${CYAN}=========================================="
echo "DIAGNOSTIC COMPLETE"
echo "==========================================${NC}"
echo ""
echo "Next steps to sync to Kali:"
echo "1. Commit your changes (on Windows): git commit -m 'feat: update social features'"
echo "2. Push to remote (on Windows): git push"
echo "3. Pull changes (on Kali): git pull"
echo "4. Rebuild containers (on Kali): docker compose -f deploy/docker-compose.yml up --build -d"
echo "5. Run migrations (on Kali): docker compose -f deploy/docker-compose.yml exec api go run ./cmd/migrate"
echo ""
