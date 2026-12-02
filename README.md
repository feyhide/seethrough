# seethrough

An adaptive video streaming project, built around the supplied UI reference in `seethrough.html`.

## Local setup

See [docs/local-setup.md](docs/local-setup.md) for the Windows setup steps. Copy `.env.example` to `.env.local` and set local credentials before starting Compose.

Start Postgres and MinIO:

```powershell
docker compose --env-file .env.local -f deploy/docker-compose.yml up -d
```

## Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Vite serves the app at <http://127.0.0.1:5173/>. The original interactive reference is available at <http://127.0.0.1:4173/seethrough.html> while its preview server is running.

Run the API with `task dev:api`; its initial health endpoint is <http://127.0.0.1:8080/healthz>. Run both local apps with `task dev` after installing Go, Node.js, and Task.

The current frontend slice includes the responsive catalogue shell and navigation. The API provides registration and login, and its internal S3 adapter supports MinIO or AWS. Studio, playback, and Network Lab are being wired to the services as those parts are built.

Database schema changes live in numbered up/down files under `backend/migrations/`. See [docs/database.md](docs/database.md) for the tables and migration commands.

The current API endpoints and response shapes are documented in [docs/api.md](docs/api.md).
