# FFmpeg video processing worker

## Goal

Continue the upload path by processing MP4 originals into adaptive MPEG-DASH outputs and surfacing processing status in Studio.

## Changes

- Added a Postgres processing lease and queue claim using `FOR UPDATE SKIP LOCKED`, so multiple worker processes can share queued uploads safely.
- Added a worker executable that downloads the stored original, checks it with ffprobe, generates 360p/480p/720p DASH assets and a thumbnail with FFmpeg, and saves outputs plus rendition metadata to S3-compatible storage and Postgres.
- Added bounded job timeouts, stale-claim recovery, failed-status reporting, interrupted-claim release, and cleanup for partially uploaded output assets.
- Added worker startup to Task and Docker Compose; installed FFmpeg in the runtime image and corrected the Docker build to include backend `internal` packages.
- Updated Studio to poll processing state, show failed errors or completion, and describe the active transcoding flow. Updated setup and API documentation.
- Kept `/context/` ignored by Git; this note is local project context.

## Checks

- `npm run build` in `frontend` succeeded.
- `git diff --check` passed.
- Go compilation and backend tests were unavailable because Go is not installed. Tests were not run.
- Docker image build and worker integration could not run because Docker is not installed. FFmpeg/ffprobe are also absent on the host.

## Dependencies / remaining work

- For native development, install Go 1.27+, Task, Docker Compose for Postgres/MinIO, and FFmpeg with ffprobe on `PATH`.
- Alternatively, Docker Compose builds an image that includes FFmpeg and ffprobe; Docker Desktop is required.
- No external API keys are needed for local MinIO. `.env.local` needs local database, MinIO, and JWT credentials based on `.env.example`.
- Playback delivery endpoints are still pending; generated manifests and segments are stored, but the frontend cannot yet stream those stored assets through an application playback route.
- Compile and run the worker against MinIO using a short MP4 once Go/Docker and FFmpeg are installed.

## Commit

Uncommitted; user commits manually. Suggested detailed message:

`Add background FFmpeg processing for uploaded videos`

- Claim queued uploads with recoverable Postgres processing leases
- Generate adaptive DASH renditions and thumbnails with FFmpeg
- Persist output keys, duration, renditions, and processing errors
- Run the worker locally and in the Docker Compose stack
- Show live processing status in Studio
