# Kali Setup and Stack Configuration

- When: 2026-12-03 03:02
- Who: kali
- Machine: Kali Linux
- Branch: main
- Stage: A (Windows native) → Modified to Kali with Docker + AWS S3

## Goal
Set up the seethrough development environment on Kali Linux with Docker Compose, PostgreSQL, and AWS S3 for storage, since MinIO installation failed repeatedly.

## What Changed

### Environment Setup
- Verified installed tools: Git, Docker, Docker Compose, PostgreSQL, Python, curl, nginx
- Installed missing tools:
  - FFmpeg and FFprobe via apt
  - Node.js 20 LTS via NodeSource
  - Go 1.26.0 (upgraded from 1.22 to meet dependency requirements)
  - Playwright in Python venv
  - Mininet and openvswitch-switch
- Added user to docker group
- Generated secure passwords for .env

### Storage Strategy Change
- Attempted MinIO native installation (failed - download links returned 410 Gone)
- Attempted MinIO via snap (failed - only edge channel available)
- Attempted MinIO via Docker (failed - pull access denied)
- Attempted LocalStack (failed - requires paid license)
- **Decision: Switched to AWS S3 directly** (Stage B accelerated)

### Docker Configuration
- Updated docker-compose.yml to remove MinIO/LocalStack services
- Updated S3_ENDPOINT to use AWS S3 (${S3_ENDPOINT} variable)
- Changed S3_USE_PATH_STYLE to false (AWS S3 standard)
- Kept only postgres, migrate, api, and worker services

### Go Version Issues
- go.mod specified Go 1.27 but system had Go 1.22
- Upgraded to Go 1.26.0 (latest stable)
- Updated Dockerfile to use golang:1.26-alpine
- Added go.sum copy to Dockerfile
- Ran go mod tidy to generate dependencies

### AWS S3 Setup
- Created S3 bucket: seethrough-054317484346-ap-southeast-2-an
- Region: ap-southeast-2 (Singapore)
- Created IAM user with AmazonS3FullAccess policy
- Configured CORS on bucket for localhost:5173 and 127.0.0.1:5173
- Updated .env with AWS credentials

## Decisions
- Use Kali Linux instead of Windows for entire development (originally planned for Stages C-D only)
- Skip MinIO entirely and use AWS S3 directly (simpler, more reliable)
- Run PostgreSQL and application in Docker, S3 in AWS cloud
- Use Go 1.26 instead of 1.22 due to dependency requirements

## State Now
- ✅ All tools installed on Kali
- ✅ Docker Compose running with postgres, api, worker
- ✅ Migrations applied successfully
- ✅ API listening on port 8080
- ✅ Worker started with FFmpeg/FFprobe
- ✅ AWS S3 bucket configured with CORS
- ✅ Environment variables configured for AWS S3

## Known Issues
- MinIO installation failed through multiple methods (dl.min.io, snap, Docker)
- LocalStack requires paid license for newer versions
- Frontend not yet started or tested

## Next Steps
1. Test API health endpoint: curl http://127.0.0.1:8080/healthz
2. Install frontend dependencies: cd frontend && npm install
3. Start frontend dev server: npm run dev
4. Test full pipeline: register, upload, processing, playback
5. Create smoke test script for automated testing

## Files Modified
- deploy/docker-compose.yml (removed localstack, updated S3 config)
- backend/go.mod (updated Go version to 1.26)
- backend/Dockerfile (updated Go version, added go.sum copy)
- .env (added AWS S3 credentials)
