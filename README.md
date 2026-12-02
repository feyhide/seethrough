# seethrough

An adaptive video streaming project, built around the supplied UI reference in `seethrough.html`.

## Local setup

See [docs/local-setup.md](docs/local-setup.md) for the Windows setup steps. Copy `.env.example` to `.env.local` and set local credentials before starting Compose.

Start Postgres and MinIO, then run the API, web app, and worker natively:

```powershell
task services:up
task dev
```

## Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Vite serves the app at <http://127.0.0.1:5173/>. The supplied `seethrough.html` reference has been converted into React components and React-managed UI state.

Run the API with `task dev:api`; its initial health endpoint is <http://127.0.0.1:8080/healthz>. Run both local apps with `task dev` after installing Go, Node.js, and Task.

The frontend implements the supplied design in React, including the home catalogue, player and adaptive streaming demo, Studio, Network Lab, and account dialog. Email/password registration and login use the Go API. Creators can upload MP4 originals; a background worker validates them with ffprobe, builds 360p/480p/720p MPEG-DASH outputs with FFmpeg, and stores those outputs in S3-compatible storage. Ready uploads appear in the home catalogue and can be played from there or Studio through the API's DASH delivery routes.

Frontend folders, routing, and API conventions are described in [docs/frontend-architecture.md](docs/frontend-architecture.md).

Database schema changes live in numbered up/down files under `backend/migrations/`. See [docs/database.md](docs/database.md) for the tables and migration commands.

The current API endpoints and response shapes are documented in [docs/api.md](docs/api.md).
