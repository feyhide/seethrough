# Creator video upload API

## Goal

Replace Studio's simulated upload with a creator-authenticated upload that stores the original MP4 in S3-compatible storage and persists the user's video metadata.

## Changes

- Added migration `0002_video_original_size` for source file byte counts.
- Added a Postgres video repository with owner-scoped list, create, status update, and cleanup operations.
- Added bearer-token middleware and authenticated `GET /api/videos`; creator-only `POST /api/videos` accepts one MP4 up to 2 GB, checks the file extension, MIME type, and MP4 `ftyp` signature, uploads it to the configured bucket, and records it as `processing`.
- Wired Postgres, JWT validation, and the existing S3-compatible storage adapter into the API startup.
- Replaced Studio's fake rows/progress with owner-scoped API listing and real XHR transfer progress. Studio reports that files await the not-yet-connected transcoding worker.
- Documented route shapes, limits, auth requirements, and current processing status.

## Checks

- `npm run build` in `frontend` succeeded.
- `git diff --check` passed.
- Go compilation and live API/storage checks were unavailable because Go is not installed and the API/DB/MinIO services are not running. No test suite was run.

## Remaining dependencies / next work

- Install Go and start Postgres/MinIO via the repository's Docker Compose setup; then apply migrations and run the API to exercise this route end-to-end.
- The upload API stores original files only. Add a durable processing queue/worker, FFmpeg validation and renditions, MPD output, and video playback delivery next.
- MinIO uses the local credentials in `.env.local`; no third-party API keys are needed.

## Commit

Uncommitted at note creation; user will commit.
