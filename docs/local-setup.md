# Local setup on Windows

The intended local stack runs Postgres and MinIO in Docker Compose, with the Go API and Vite frontend running natively. Install Git, Go 1.27 or newer, Node.js 20 or newer, Task, and Docker Compose. Install FFmpeg with `ffmpeg` and `ffprobe` on `PATH` before working on video processing.

## Configure

From the repository root, copy `.env.example` to `.env.local` and replace the local placeholder passwords and JWT secret. Keep `.env.local` out of Git.

## Start the services

Start Postgres and MinIO. Compose applies database migrations before starting the API:

```powershell
docker compose --env-file .env.local -f deploy/docker-compose.yml up -d
```

Start the API and frontend in separate terminals with `task dev:api` and `task dev:web`, or together with `task dev`. The API health endpoint is `http://127.0.0.1:8080/healthz`; the MinIO console is `http://127.0.0.1:9001/`. Run `task migrate` to apply pending migrations natively, or `task migrate:down` to roll back all migrations in the local database.

The initial API is only a health-check scaffold. Migrations, authentication, storage operations, and media processing are added in later steps.
