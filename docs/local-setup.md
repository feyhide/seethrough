# Local setup on Windows

The intended local stack runs Postgres and MinIO in Docker Compose, with the Go API and Vite frontend running natively. Install Git, Go 1.27 or newer, Node.js 20 or newer, Task, and Docker Compose. Install FFmpeg with `ffmpeg` and `ffprobe` on `PATH` before working on video processing.

## Configure

From the repository root, copy `.env.example` to `.env.local` and replace the local placeholder passwords and JWT secret. The `S3_*` settings point the AWS SDK client at MinIO in path-style mode. For Compose, keep `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` aligned with `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD`. Keep `.env.local` out of Git.

## Start the services

Start Postgres and MinIO and apply database migrations:

```powershell
task services:up
```

Start the API, frontend, and FFmpeg worker in separate terminals with `task dev:api`, `task dev:web`, and `task dev:worker`, or together with `task dev`. The API health endpoint is `http://127.0.0.1:8080/healthz`; the MinIO console is `http://127.0.0.1:9001/`. `task services:up` applies migrations; `task migrate` can apply pending migrations natively, and `task migrate:down` rolls back all migrations in the local database.

The supplied `seethrough.html` reference is implemented as React components with React-managed view and interaction state. Email/password registration and login call the Go API and persist the short-lived token in browser local storage. The frontend reads `VITE_API_URL` from the root `.env.local` file (default `http://127.0.0.1:8080`). Creators can upload MP4 originals from Studio; the API stores them in MinIO and records their metadata in Postgres. The worker uses ffprobe to validate uploads, FFmpeg to create a thumbnail and 360p/480p/720p MPEG-DASH outputs, and MinIO to store the generated assets. Ready uploads appear in the public home catalogue and can be played there or from Studio. Run `task test-storage` after MinIO is running to check object put/get/delete.

The frontend uses route-level feature folders and shared components. Both the browser and API validate credentials and MP4 uploads; backend validation is authoritative. See [docs/frontend-architecture.md](frontend-architecture.md) for the source layout and API conventions.
