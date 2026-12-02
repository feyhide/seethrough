# Local setup on Windows

The intended local stack runs Postgres and MinIO in Docker Compose, with the Go API and Vite frontend running natively. Install Git, Go 1.27 or newer, Node.js 20 or newer, Task, and Docker Compose. Install FFmpeg with `ffmpeg` and `ffprobe` on `PATH` before working on video processing.

## Configure

From the repository root, copy `.env.example` to `.env.local` and replace the local placeholder passwords and JWT secret. The `S3_*` settings point the AWS SDK client at MinIO in path-style mode. For Compose, keep `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` aligned with `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD`. Keep `.env.local` out of Git.

## Start the services

Start Postgres and MinIO. Compose applies database migrations before starting the API:

```powershell
docker compose --env-file .env.local -f deploy/docker-compose.yml up -d
```

Start the API and frontend in separate terminals with `task dev:api` and `task dev:web`, or together with `task dev`. The API health endpoint is `http://127.0.0.1:8080/healthz`; the MinIO console is `http://127.0.0.1:9001/`. Run `task migrate` to apply pending migrations natively, or `task migrate:down` to roll back all migrations in the local database.

The API includes registration and login. The S3 storage adapter is implemented but not yet wired into uploads; media upload and processing are added next. Run `task test-storage` after MinIO is running to check object put/get/delete.
