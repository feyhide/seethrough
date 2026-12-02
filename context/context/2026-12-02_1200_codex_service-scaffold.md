# Local service scaffold

## Goal

Continue the repository setup after the frontend commit and prepare the local service layout for later API and media work.

## Changes

- Added a minimal Go HTTP server with a JSON health endpoint and graceful shutdown.
- Added Taskfile tasks for the API, frontend, builds, Linux compilation, and optional Compose services.
- Added Postgres, MinIO, API Compose configuration and a bucket initialization script.
- Added environment placeholders, local Windows setup notes, and context-note guidance.

## Checks

- No Go, Task, Docker, Postgres, MinIO, or FFmpeg executables are available in this workspace, so the service stack could not be run here.
- The frontend build passed in the preceding change; no frontend files changed in this slice.

## Commit

- Commit: `9e5defb` (`feat(platform): scaffold local API and media services`).
- Previous commit: `9e23487` (`feat(frontend): scaffold seethrough UI and Vite app`).
