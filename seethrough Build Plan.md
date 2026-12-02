# seethrough Build Plan

Dec 1, 2026 · @Fahad

Build the seethrough core in six phases, mostly on Windows and finishing on Kali, reusing the finished UI as the React frontend and cutting everything the CY4049 proposal does not require.

## Scope

Everything the proposal lists is built for real; the UI parts it does not need stay as inert placeholders or are removed.

| Area | Decision | Why |
| --- | --- | --- |
| Auth (register, login, creator vs viewer) | Build | Functional feature 1 |
| Upload, processing status, creator library | Build | Features 2 and 8 |
| FFmpeg 360p/480p/720p, MPD, segments, thumbnails | Build | Feature 3 |
| Home catalogue and Watch page with dash.js | Build | Features 4 and 5 |
| Playback monitor (quality, bandwidth, buffer, switches, stalls) | Build, store in Postgres | Feature 6 |
| Network Lab page with Mininet results | Build, fed by real runs | Feature 7 |
| Light/dark toggle | Keep, UI only | Already done, no backend |
| Live, For you, Analytics, Clips in sidebar | Keep as greyed "soon" items | Hooks for later extensions |
| Subscribe, like, share, history, notifications | Remove from the React build | Not in the proposal |
| Search box | Simple title filter (optional) | Cheap, but not required |

## Stack and local setup

On Windows, run Postgres, MinIO and the Go API natively. Write the Docker Compose setup now but run it for the first time on Kali, where Mininet also runs (see Windows first, then Kali).

1. Create the repo with `frontend/` (Vite + React + Tailwind), `backend/` (Go), `deploy/` (docker-compose.yml) and `mininet/` (test scripts).
2. Compose services (written on Windows, first run on Kali): `minio` and `minio-init`, `postgres:16`, `api` (Go, with FFmpeg installed in its image), and optionally `web` for the built frontend.
3. Create one bucket, first in MinIO and later in S3 (for example `seethrough-media`) with prefixes `originals/`, `dash/<videoId>/` and `thumbs/`. Add a CORS rule allowing GET from the frontend origin so dash.js can fetch segments.
4. At the AWS stage, use an IAM user limited to that bucket; keep keys in a `.env` file that is not committed.
5. Go libraries: `chi` for routing, `pgx` for Postgres, `golang-jwt` for auth, `aws-sdk-go-v2` for S3, and `golang-migrate` for schema.
6. Frontend libraries: `react-router`, `dashjs`, and Tailwind with the existing colour tokens moved into `tailwind.config.js`.

## Windows first, then Kali

Do most of the build on Windows with natively installed tools and no Docker, then move to Kali only for what needs Linux: the Docker check and the Mininet tests. Code written on Windows must run unchanged on Kali, so the next section sets a few rules for that.

| Work | On Windows (office) | On Kali (later) |
| --- | --- | --- |
| Postgres, MinIO, FFmpeg and the Go API | Run natively | Run in Docker Compose as a check |
| Auth, upload, FFmpeg worker, catalogue, metrics endpoints | Build and test fully | Re-run the smoke test only |
| React app, dash.js player, playback monitor | Build and test fully in Chrome | Nothing new |
| Watching quality adapt | Chrome DevTools network throttling | Real Mininet scenarios |
| Switch from MinIO to AWS S3 | Do it here; it needs only internet and new env values | Pulls the DASH files from the bucket |
| Dockerfile, `docker-compose.yml`, Mininet scripts, Playwright driver | Write and review here | Run and fix here |
| Four scenarios, three runs each, CSV results | Not possible | Run here |
| Network Lab page, charts, report | Build here from results pushed through git | Commit the results |

Chrome DevTools throttling (Network tab, custom profile such as 700 kbps down with 40 ms latency) shapes traffic inside the browser. Use it to build and debug the monitor on Windows, but take the numbers for the report only from Mininet.

| Stage | Where | Move on when |
| --- | --- | --- |
| A. Native stack on MinIO | Windows | Register, upload, wait for `ready`, play in Chrome with live monitor numbers, and `task smoke` passes |
| B. Same stack on AWS S3 | Windows | The same smoke test passes with only the environment file changed |
| C. Docker check | Kali | `docker compose up` from a clean clone starts everything and the smoke test passes |
| D. Network tests | Kali | All four scenarios have three stored runs each |
| E. Wrap-up | Windows | Lab page, report and demo are ready |

## Windows setup and cross-platform rules

Install these on Windows with their official installers or `winget`: Git, Go 1.22 or newer, Node.js 20 LTS, PostgreSQL 16, FFmpeg (a full build that includes `ffprobe`, added to PATH), the MinIO server and the `mc` client (each is a single `.exe`), and Task (`go-task`). Leave Docker Desktop out for now.

**Run the stack natively**

1. **Postgres:** install it, keep port 5432, and create a database and user both named `seethrough`.
2. **MinIO:** set `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` and `MINIO_API_CORS_ALLOW_ORIGIN=http://localhost:5173`, then run `minio.exe server D:\seethrough-data\minio --console-address ":9001"`. With `mc.exe` create the bucket (`mc mb local/seethrough-media`) and make the `dash/` and `thumbs/` prefixes public-read (`mc anonymous set download local/seethrough-media/dash`).
3. **FFmpeg:** confirm `ffmpeg -version` and `ffprobe -version` both work in a new terminal.
4. **Migrations:** run them from Go, with a small `backend/cmd/migrate` program that uses the `golang-migrate` library. That needs no extra tool on either operating system.
5. **Start everything:** `task dev` starts the Go API (`go run ./cmd/api`) and the React app (`npm run dev`) together. Each machine has its own `.env.local`, copied from `.env.example`.

**Rules that keep the code working on Kali later**

- **Line endings:** commit a `.gitattributes` with `* text=auto eol=lf` and an `.editorconfig` with `end_of_line = lf`. A script saved with Windows line endings fails on Kali with "bad interpreter".
- **Paths:** use `filepath.Join` for files on disk, and `path.Join` or plain `/` for S3 keys and URLs. Never write `\` or `C:\` in code or tests.
- **External tools:** read `FFMPEG_PATH` and `FFPROBE_PATH` from the environment, defaulting to `ffmpeg` and `ffprobe`. Windows can point at an `.exe`; Kali uses PATH.
- **Temp and data folders:** create job folders with `os.MkdirTemp` and read storage locations from config. Nothing hard-coded.
- **Task runner:** use a `Taskfile.yml` (`task dev`, `task test`, `task lint`, `task migrate`, `task smoke`, `task build-linux`) instead of a Makefile, because `make` is not available on Windows.
- **Scripts both machines run** (the smoke test and the demo seeding) are Node scripts (`.mjs`, using Node's built-in `fetch`). Use bash only for work that is Kali-only, such as `minio-init.sh` and the Mininet launcher.
- **Catch Linux problems early:** `task build-linux` runs `go build ./...` with `GOOS=linux`, so code that only compiles on Windows fails on Windows, before the move.
- **File name case:** Linux is case-sensitive, so an import of `./videoCard` for `VideoCard.tsx` works on Windows and breaks on Kali. Match names exactly.
- **Keep out of git:** `*.exe`, `node_modules`, `dist`, data folders and `.env.local`.

## Moving to Kali

Move only after stage B passes on Windows. Code travels through a private Git remote and media travels through the S3 bucket, so nothing is copied by hand.

**Install on Kali**

- With `apt`: `git`, `docker.io` and the Compose plugin (`docker-compose-plugin`, or `docker-compose` if the plugin is not in the repo), `mininet`, `openvswitch-switch`, `nginx`, `python3-venv`, `curl`.
- Node.js 20 and Go 1.22 from their official downloads, because the versions in Kali's repo are often older.
- Add your user to the Docker group (`sudo usermod -aG docker $USER`, then log out and in). Mininet itself always runs with `sudo`.
- In a Python virtual environment: `pip install playwright`, then `playwright install chromium`.

**Steps**

1. **Clone and configure:** clone the repo, copy `.env.example` to `.env.local`, and fill in the values.
2. **Docker check (stage C):** run `docker compose -f deploy/docker-compose.yml up --build`, then `node scripts/smoke-test.mjs`. This is the first time the Compose file and Dockerfile run, so expect to fix them here and commit the fixes.
3. **Get the media:** mirror the `dash/` prefix from the bucket into `/srv/seethrough/dash` with `mc mirror` or `aws s3 sync`. If you skipped stage B, mirror from MinIO instead.
4. **Build and serve:** run `npm ci && npm run build` in `frontend/`, then have Nginx on the Mininet server host serve `dist/` and `/dash`. The API is not needed during the tests.
5. **Capture samples without the API:** when `VITE_TEST_MODE=true`, the page exposes its sample buffer as `window.__seethroughSamples`. The Playwright driver reads it at the end of each run and writes the CSV, so no metrics traffic crosses the shaped link.
6. **Run the scenarios (stage D):** for example `sudo python3 mininet/run_scenario.py --scenario drop --run 1`, three runs per scenario, with CSVs saved under `docs/results/`.
7. **Send results back:** commit and push the CSVs. On Windows, pull them and load them into `test_runs` with `node scripts/import-results.mjs`, so the Network Lab page shows real numbers.

**Expect these problems on first run**

- Inside Docker the database and storage hosts are `postgres` and `minio`, not `localhost`; the Compose file must override them.
- Windows line endings in a script ("bad interpreter"), and file name case in imports.
- FFmpeg missing from the runtime image: the Dockerfile must install it.
- A crashed Mininet run leaves stale interfaces; clear them with `sudo mn -c` before the next run.

## Repository and folder structure

Use one monorepo named `seethrough`, so the AI assistant sees the API contract, the frontend and the test scripts in the same place.

```text
seethrough/
├── README.md                  what it is, how to run it in 5 commands
├── CLAUDE.md                  rules for the AI assistant (see below)
├── context/                   timestamped task notes for the AI
├── Taskfile.yml                   task dev | test | lint | migrate | smoke
├── .env.example               every variable, no secrets
├── .gitignore, .gitattributes, .editorconfig   ignores, LF line endings
├── docs/
│   ├── architecture.md        components, data flow, one diagram
│   ├── api.md                 every endpoint: request, response, errors
│   ├── database.md            tables, columns, relations
│   ├── local-setup.md         Windows setup, native MinIO, first run
│   ├── aws-setup.md           bucket, IAM, CORS, switch steps
│   ├── kali-setup.md          Docker check and Mininet run
│   ├── testing.md             smoke tests and the Mininet method
│   ├── decisions/             0001-use-minio-locally.md, ...
│   ├── design/                seethrough.html, the UI reference
│   └── results/               Mininet CSVs and charts for the report
├── deploy/
│   ├── docker-compose.yml     postgres, minio, minio-init, api
│   ├── backend.Dockerfile     Go build + ffmpeg runtime image
│   └── minio-init.sh          bucket, public prefixes, CORS
├── backend/
│   ├── go.mod
│   ├── cmd/api/main.go        only wiring: config, db, storage, router, server
│   ├── cmd/migrate/main.go    runs migrations on any OS
│   ├── internal/
│   │   ├── config/            env loading and validation
│   │   ├── db/                pgx pool, transaction helper
│   │   ├── auth/              password hashing, JWT, role checks
│   │   ├── video/             model, repository (SQL), service (rules)
│   │   ├── transcode/         job queue, worker, ffprobe and ffmpeg wrappers
│   │   ├── storage/           Storage interface + S3/MinIO implementation
│   │   ├── metrics/           playback sessions and events
│   │   └── httpapi/           router, middleware, handlers, JSON helpers
│   ├── migrations/            0001_init.up.sql, 0001_init.down.sql, ...
│   └── testdata/              a 10-second sample.mp4
├── frontend/
│   ├── index.html
│   ├── package.json, vite.config.ts, tailwind.config.js, tsconfig.json
│   └── src/
│       ├── main.tsx, App.tsx, routes.tsx
│       ├── api/               client.ts (fetch wrapper), auth.ts, videos.ts, metrics.ts
│       ├── components/
│       │   ├── layout/        TopBar, Sidebar, BottomNav, Shell
│       │   ├── video/         VideoCard, Poster, UploadDrop
│       │   ├── monitor/       PlaybackMonitor, ThroughputChart, EventLog
│       │   └── ui/            Button, Field, Modal, Toast
│       ├── features/
│       │   ├── auth/          AuthPage, useAuth, AuthContext
│       │   └── player/        DashPlayer, usePlaybackStats
│       ├── pages/             Home, Watch, Studio, Lab (thin, compose components)
│       ├── lib/               format.ts, constants.ts
│       ├── types/             api.ts (shapes shared with the backend docs)
│       └── styles/            index.css (Tailwind layers, CSS variables)
├── mininet/
│   ├── topology.py            two hosts, one shaped link
│   ├── scenarios.py           the four scenarios as data
│   ├── run_scenario.py        runs one scenario, writes CSV
│   ├── drive_browser.py       Playwright script that plays the video
│   └── requirements.txt
└── scripts/
    ├── smoke-test.mjs          register, upload, wait for ready, fetch MPD
    └── seed-demo.mjs           uploads three demo videos
```

Rules that keep the tree clean:

- **One direction of dependency in the backend:** `httpapi` calls `video` and `auth`, which call `storage` and `db`. Never the other way, and no package imports `httpapi`.
- **Everything private under `internal/`**, so nothing outside the module can import it, and `main.go` stays under about 80 lines.
- **Frontend by feature, not by file type:** pages stay thin, and logic lives in hooks and `features/`. A component used by two pages moves to `components/`.
- **Ownership to avoid merge conflicts:** Fahad owns `backend/`, `deploy/` and `scripts/`; Hamza owns `features/player`, `components/monitor`, `pages/Watch`, `pages/Lab` and `mininet/`. Shared files (`docs/api.md`, `types/api.ts`, `Shell`) change by pull request with both approving.
- **Git:** `main` always runs; work on short branches such as `feat/upload-endpoint`; write commits like `feat(video): add upload handler`.

## Go coding standards

Write plain, boring Go: small packages, explicit errors, the standard library first. Use Go 1.22 or newer, run `gofmt` and `goimports` on save, and fail CI on `go vet` and `golangci-lint` (with `errcheck` and `staticcheck` on).

**Structure and layers**

- Handlers only decode the request, validate it, call a service and write the response. Services hold the rules (who may upload, what status comes next). Repositories hold SQL and nothing else.
- Build every component with a constructor that takes its dependencies (`video.NewService(repo, store)`). No package-level variables for the database, config or logger, and no `init()` side effects.
- Name things without repeating the package: `video.Service`, not `video.VideoService`. Every exported name gets a one-line doc comment that starts with its name.
- Define interfaces where they are used (the service declares the `Storage` it needs), keep them to a few methods, and return concrete types.

**Errors and context**

- Wrap errors with context and the verb `%w`: `fmt.Errorf("insert video: %w", err)`. Either handle an error or return it; never both log it and return it.
- Define a few sentinel errors in the domain (`ErrNotFound`, `ErrForbidden`, `ErrInvalidFile`) and map them to HTTP status codes in one function in `httpapi`. Do not panic outside `main`.
- `context.Context` is the first parameter of every function that does I/O. Pass the request context down, and put timeouts on database calls and on FFmpeg.

**HTTP, auth and uploads**

- Use `chi` and standard `net/http` handlers. Return JSON in one shape: `{"data": ...}` on success and `{"error": {"code": "...", "message": "..."}}` on failure.
- Hash passwords with bcrypt (cost 12 or higher), issue short-lived JWTs with the role inside, and guard routes with middleware such as `RequireRole("creator")`. Never return the password hash.
- For uploads, wrap the body in `http.MaxBytesReader`, sniff the first 512 bytes with `http.DetectContentType`, and stream straight to storage. Never read a whole video into memory.

**Database**

- Use `pgx` with parameters (`$1`, `$2`), never string concatenation. Schema changes happen only through numbered files in `migrations/`. Wrap multi-step writes in a transaction.

**FFmpeg and concurrency**

- Run FFmpeg with `exec.CommandContext(ctx, "ffmpeg", args...)` and an argument slice, never through a shell string. Capture stderr, store the last lines in `videos.error` on failure, and give each job its own temp directory removed with `defer os.RemoveAll`.
- Run one or two worker goroutines reading from a channel. Shut down cleanly with `signal.NotifyContext`, and on startup put any video still marked `processing` back on the queue.
- Log with `log/slog`, structured, and always include `video_id` and `user_id` where known.

**Tests**

- Put `_test.go` files next to the code, write table-driven tests, and use `httptest` for handlers. Test services with a fake `Storage`. Test repositories against the real Postgres from Compose. Run `go test ./... -race` before every pull request.

Shape of one request, as the model for new endpoints:

```go
// handler: decode, call, encode. No rules and no SQL here.
func (h *Handler) GetVideo(w http.ResponseWriter, r *http.Request) {
    id := chi.URLParam(r, "id")
    v, err := h.videos.Get(r.Context(), id)
    if err != nil {
        writeError(w, err) // maps ErrNotFound to 404, and so on
        return
    }
    writeJSON(w, http.StatusOK, v)
}

// service: rules, calls the repository.
func (s *Service) Get(ctx context.Context, id string) (Video, error) {
    v, err := s.repo.ByID(ctx, id)
    if err != nil {
        return Video{}, fmt.Errorf("get video %s: %w", id, err)
    }
    return v, nil
}
```

## React and Tailwind coding standards

Use TypeScript in strict mode, function components and hooks only, ESLint with the React hooks rules, and Prettier. TypeScript is a recommendation: it catches API shape mistakes early, which matters when an AI writes much of the code. If the team prefers plain JavaScript, keep the same structure and add JSDoc types.

**Components and state**

- One component per file, PascalCase file names, props described by a named `interface`. Aim for under about 150 lines; when a file grows, move logic into a `useSomething` hook and markup into smaller components.
- Pages in `pages/` only arrange components and call hooks. No `fetch` and no business logic inside a page.
- Keep state as local as possible. Use React context only for auth and theme. For server data use TanStack Query (recommended) or a small `useFetch` hook; Studio polls the status list every 3 to 5 seconds with `refetchInterval`.
- Every screen that loads data handles three states: loading, error and empty. Never leave a blank page.

**API layer**

- All network calls live in `src/api/`. One `request()` wrapper adds the JWT header, parses the `{data}` and `{error}` shape and throws a typed `ApiError`. Components never call `fetch` directly.
- Types in `types/api.ts` mirror `docs/api.md`. When an endpoint changes, update the doc, the types and the Go handler in the same pull request.
- Read the base URL from `import.meta.env.VITE_API_URL`. Only variables prefixed `VITE_` reach the browser, and no secret ever goes in the frontend.
- Use `react-router` with a `RequireRole` wrapper so Studio is reachable only by creators.

**dash.js and the player (the part most likely to go wrong)**

- Create the player inside `useEffect`, keep it in a `useRef` rather than state, and in the cleanup remove every listener and call `player.reset()`. React StrictMode mounts effects twice in development, so initialisation must be safe to run twice.
- Do not force a quality. Leave dash.js's default adaptive logic on, because showing it choose is the project's purpose.
- Samples arrive about four times a second. Push them into a ref buffer and update React state about once a second, otherwise the whole page re-renders constantly. The chart draws from the buffer.
- Send metrics in batches (every 5 seconds and on `beforeunload`), and never block playback if the metrics call fails.

**Tailwind and styling**

- Move the colours from the current HTML into CSS variables in `styles/index.css` (`:root` for dark, `[data-theme="light"]` for light) and point Tailwind's theme at them (`accent: 'var(--accent)'`). That keeps the theme toggle working with no extra code.
- Use utility classes in markup. Repeated groups become a component (`Button`, `Field`), not a long `@apply` rule. Combine conditional classes with `clsx`.
- Build mobile first: base classes are for phones, then add `md:` and `lg:` for larger screens. The existing breakpoint at 900 px becomes `lg`. No inline `style` except for values that are computed at runtime, such as a progress width.
- Use real elements: `button` for actions, `a` or `Link` for navigation, a `label` for every input, visible focus rings and alt text on images.

**Tests**

- Use Vitest and React Testing Library for the pure helpers and the `usePlaybackStats` hook; skip snapshot tests. The Playwright script in `mininet/` doubles as the end-to-end check.

## SQL, shell and Python standards

These three small languages cause most of the "works on my machine" problems, so give them firm rules.

**SQL and migrations**

- Every change is a new pair of files in `backend/migrations/`, numbered in order (`0002_add_playback_events.up.sql` and `.down.sql`), run with `golang-migrate`. Never edit a migration that has already been applied; add a new one.
- Use `snake_case`, plural table names, `id uuid primary key default gen_random_uuid()` and `created_at timestamptz not null default now()` on every table.
- Constrain data in the database: `check (status in ('uploading','processing','ready','failed'))`, `not null` where a value is required, foreign keys with `on delete cascade` for child rows, and a unique index on `lower(email)`.
- Add indexes for the queries you actually run: `videos (status, created_at desc)`, `videos (owner_id)`, and `playback_events (session_id, t_ms)`.

**Shell scripts and Docker**

- Start scripts with `#!/usr/bin/env bash` and `set -euo pipefail`. Quote every variable, take settings from environment variables, make scripts safe to run twice (`minio-init.sh` must not fail if the bucket exists), and run `shellcheck` on them.
- Give the `Taskfile.yml` short targets that wrap the long commands: `task dev`, `task migrate`, `task test`, `task lint`, `task smoke`, and `task up` for Docker Compose (Kali only). Both machines use the same task names, so a prompt that says `task test` works on Windows and on Kali.
- The backend Dockerfile is multi-stage: build the Go binary in a `golang` image, then copy it into a slim image that has FFmpeg installed and runs as a non-root user. Pin image versions instead of using `latest`.

**Python for Mininet**

- Python 3.10 or newer, a virtual environment, a pinned `requirements.txt`, type hints, and `ruff` plus `black` for style.
- Describe the four scenarios as data (a list of dataclasses with start bandwidth, optional change time and new bandwidth, delay and loss) and keep the code that runs them generic. Adding a fifth scenario should mean adding one entry.
- Mininet needs root, so run it with `sudo` on Kali. Always call `net.stop()` in a `finally` block, and run `sudo mn -c` if a run crashes and leaves stale interfaces.
- Run the Playwright script on the viewer host itself (`viewer.cmd(...)`) so the browser's traffic crosses the shaped link; a browser started outside Mininet measures nothing. Launch Chromium with `--no-sandbox` because it runs as root there.
- Write each run to a CSV with fixed columns (`scenario`, `run`, `t_s`, `quality`, `est_kbps`, `buffer_s`, `stalled`), repeat each scenario three times, and never overwrite old results.

## Documentation

Write documentation as you build, in the repo, in Markdown, so the report is mostly assembly and the AI assistant always has the current facts.

| File | Holds | Update when |
| --- | --- | --- |
| `README.md` | One-paragraph description, prerequisites, the five commands to run locally, the folder map | Setup steps change |
| `docs/architecture.md` | Components, the upload-to-playback data flow, one diagram, and the reason for each technology | A component is added or removed |
| `docs/api.md` | Each endpoint: method and path, auth, request body, success response, error codes, one example | Any handler changes (same pull request) |
| `docs/database.md` | Tables, columns, relations, status values | Any migration is added |
| `docs/local-setup.md` and `docs/aws-setup.md` | Exact steps, env variables, common errors and fixes | The setup changes |
| `docs/testing.md` | Smoke test, Mininet method, how to repeat a run | A scenario changes |
| `docs/decisions/NNNN-title.md` | One page per decision: context, choice, alternatives, consequence | A real choice is made (MinIO locally, 4 s segments, TypeScript) |
| `docs/results/` | Raw CSVs, charts and a short reading of each scenario | A Mininet run finishes |

Habits that make this work:

- **Definition of done:** a feature is not finished until its entry in `docs/api.md` or `docs/database.md` is updated, the smoke test passes, the README still works from a clean clone, and the context note is written and committed.
- **Write the contract first.** Before building an endpoint, write its entry in `docs/api.md`. Fahad and Hamza then build against the same document, and the AI assistant implements from it.
- **Comments explain why, not what.** Name things so the code reads clearly; add a comment only for a reason that is not obvious (why segments are 4 seconds, why keyframes are forced). Every exported Go name and every exported React component gets a short doc comment.
- **Decision records are short.** Five to ten lines each; the report's design chapter can quote them directly.
- **Report mapping:** `architecture.md` becomes the system design chapter, `api.md` and `database.md` the implementation chapter, and `testing.md` with `results/` the evaluation chapter.

## Context log

Keep a `context/` folder of short, timestamped Markdown notes, one per finished task. The AI assistant has no memory between sessions, so these notes are its memory: a new session reads them and knows what was built, why, and what to do next.

- **Name:** `context/YYYY-MM-DD_HHMM_<author>_<task>.md`, for example `context/2026-12-02_1415_fahad_upload-endpoint.md`. Use 24-hour local time, `fahad` or `hamza` as the author, and a short kebab-case task name. Files sort by time, so the newest is always last, and two people never edit the same file.
- **When:** at the end of every task, after tests pass and before the final commit.
- **Append-only:** never edit an old note. If something changes later, a newer note says so, and the newer note wins.
- **Short and factual:** about 40 to 60 lines, no secrets, no pasted logs.
- **Reading rule:** at the start of every session the assistant reads `CLAUDE.md`, then the three newest notes, then any older note that touches the area it is about to change.
- Add a `context/README.md` that explains this format, so a new teammate or session understands the folder at once.

Template for every note:

```markdown
# Upload endpoint (step 5)

- When: 2026-12-02 14:15
- Who: fahad
- Machine: Windows
- Branch: feat/upload-endpoint
- Stage: A (native stack on MinIO)

## Goal
POST /api/videos accepts an MP4 from a creator and stores it.

## What changed
- backend/internal/video/service.go: Create() validates type and size
- backend/internal/httpapi/videos.go: POST /api/videos, GET /api/me/videos
- docs/api.md: both endpoints documented

## Decisions
- Max upload 2 GB; type is sniffed from content, not the file extension.

## State now
- Works: upload to MinIO, row created with status processing.
- Not done: the worker (step 6), so videos stay processing.
- Run: task dev, then node scripts/smoke-test.mjs (passes up to upload).

## Known issues
- Uploads over 500 MB are slow on Wi-Fi; not investigated.

## Commits
- a1b2c3d feat(video): add upload service with type and size checks
- d4e5f6a feat(httpapi): add upload and my-videos endpoints

## Next
Step 6: transcode worker. Start in internal/transcode with the FFmpeg
command from the plan.
```

The `Machine` line matters once work moves between Windows and Kali, because the next session then knows which commands and paths apply.

## Commits and GitHub

Every finished step ends with detailed commits pushed to GitHub, so the history reads as a build log and a bad change is easy to find and undo.

**One-time setup**

1. Create a private GitHub repository named `seethrough` and add the other member as a collaborator.
2. On Windows use Git for Windows, which signs in through the browser with Git Credential Manager. On Kali use an SSH key or `gh auth login`. On both machines set `git config user.name` and `user.email` to the same GitHub identity so commits are attributed correctly.
3. Commit `.gitignore` and `.gitattributes` first, then the scaffold as `chore: scaffold repository`.
4. Turn on branch protection for `main` so nobody pushes to it directly.

**Branches and merging**

- `main` must always run. Work on one short branch per step, such as `feat/upload-endpoint`, `fix/mpd-content-type` or `docs/api-contract`.
- Merge through a pull request using a normal merge or rebase-and-merge, not squash. Squashing throws away the detailed commits this plan asks for.

**Commit rules**

- **One logical change per commit.** A step usually gives two to five commits: migration, repository, service, handler, tests, docs. Every commit builds and its tests pass.
- **Format:** `type(scope): summary`, in the imperative, lowercase, 72 characters or fewer, no full stop. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build`, `perf`. Scopes: `auth`, `video`, `transcode`, `storage`, `metrics`, `httpapi`, `db`, `player`, `monitor`, `ui`, `mininet`, `deploy`, `context`.
- **Body:** required for anything bigger than a typo. After a blank line, say what changed and why, wrapped at about 72 characters, then how it was tested and anything a reader should watch for. End with `Refs: step N`, and a `Co-authored-by:` trailer when an AI assistant wrote most of the change.
- **Stage deliberately:** add files by name or with `git add -p`, and read `git diff --staged` first. Never `git add .` blindly, and never commit `.env.local`, `.exe` files, media files or `node_modules`.
- **Sync safely:** `git pull --rebase` before `git push`, and never force-push a shared branch.
- **Tag each gate:** `stage-a-windows-minio`, `stage-b-aws-s3`, `stage-c-docker-kali`, `stage-d-mininet` and `final`.

Example of a good commit message:

```text
feat(video): add upload endpoint with type and size checks

Creators can now POST an MP4 to /api/videos. The handler streams the
body to storage under originals/<id>.mp4, inserts a videos row with
status "processing" and queues the transcode job.

The file type is detected from the first 512 bytes instead of the
extension, and uploads over 2 GB are rejected with 413 before any
data is written to storage.

Tested: go test ./... -race, and node scripts/smoke-test.mjs up to
the upload step against local MinIO. Transcoding is not wired yet, so
the video stays in "processing" until step 6.

Refs: step 5
```

**End-of-task routine**

1. Run the tests, the linter and the smoke test.
2. Commit the code in logical commits.
3. Write the context note, listing the new commit hashes from `git log --oneline`, and commit it as `docs(context): record upload endpoint step`.
4. Run `git pull --rebase`, then push the branch.
5. Open a pull request (`gh pr create`, or on the GitHub page) and merge it once the other person has looked at the diff.

## Rules file for the AI coding assistant

Put this file at the repo root as `CLAUDE.md` (or the equivalent for whichever assistant you use). The assistant reads it at the start of every session, so it follows the same standards without being reminded. Keep a copy of `seethrough.html` in `docs/design/` as the visual reference.

```markdown
# seethrough

Adaptive video streaming with MPEG-DASH, for course CY4049.
Stack: Go API, React (Vite, TypeScript, Tailwind), PostgreSQL, FFmpeg,
S3 (MinIO locally), dash.js, Mininet for network tests.

## Scope: build only this
Register/login (viewer, creator), upload MP4, FFmpeg to 360p/480p/720p
DASH + thumbnail, processing status, catalogue, watch page with dash.js,
playback monitor (quality, bandwidth, buffer, switches, stalls), creator
video list, Mininet network lab. Do NOT add likes, subscriptions,
comments, search, recommendations, analytics or live streaming. The
sidebar items for those are greyed-out placeholders only.

## Before you write code
- Read docs/api.md and docs/database.md. Do not invent endpoints,
  tables or fields; if one is missing, propose the doc change first.
- Match the visual design in docs/design/seethrough.html.
- If the task is unclear, ask one question instead of guessing.

## Commands
task dev | task migrate | task test | task lint | task smoke
(task up = Docker Compose, Kali only)

## Go (backend/)
- Layers: httpapi -> video/auth -> storage/db. Handlers decode, call a
  service, encode. Services hold rules. Repositories hold SQL only.
- Constructors with dependencies; no globals, no init() side effects.
- context.Context first on every I/O function. Wrap errors with %w;
  handle or return, never both. Map domain errors to HTTP codes in one place.
- pgx with $1 parameters only. Schema changes only via new migration files.
- exec.CommandContext with an argument slice for FFmpeg; never a shell string.
- slog for logs. Table-driven tests next to the code. gofmt, go vet,
  golangci-lint and go test -race must pass.

## React (frontend/)
- TypeScript strict, function components, hooks. One component per file.
- No fetch outside src/api/. Types mirror docs/api.md.
- Pages stay thin. Handle loading, error and empty states.
- dash.js: create in useEffect, keep in a ref, clean up with reset(),
  safe under StrictMode. Never force quality. Update UI state about
  once per second, not per sample.
- Tailwind utilities with CSS-variable colours from styles/index.css.
  Mobile first. Real buttons, labels and focus styles.

## SQL, shell, Python
- Numbered up/down migrations, constraints and indexes in the schema.
- Shell: bash, set -euo pipefail, quoted variables, idempotent.
- Python (mininet/): type hints, scenarios as data, net.stop() in finally.

## Local first
Use .env.local and MinIO. Never hard-code an endpoint, bucket or key.
Switching to AWS must need only environment changes.

## Windows and Kali
Code must run on both. Check which machine I am on before giving
commands. filepath.Join for disk paths, path.Join for S3 keys, tools
via FFMPEG_PATH and FFPROBE_PATH, LF line endings, exact-case file
names, task (not make) and Node scripts (not bash) for anything both
machines use.

## Context and commits
At the start of a session read the 3 newest files in context/.
At the end of every task: run tests and lint; commit the code in small
logical commits (type(scope): summary, imperative, 72 chars or fewer,
plus a body saying what, why and how it was tested); write a new note
context/YYYY-MM-DD_HHMM_author_task.md using the template in
context/README.md and list the commit hashes in it; commit that as
docs(context); git pull --rebase; push the branch. Never commit to
main, force-push, or commit secrets, .env.local, media or binaries.
Stage files by name; never run git add . blindly.

## Done means
Tests and lint pass, docs updated in the same change, the smoke test
scripts/smoke-test.mjs passes, no secrets committed, the context note is written, the commits are
pushed, and you tell me
what you changed and what to check by hand.
```

Give the assistant one small step at a time, in this order. Each step ends with a check you run yourself, then the end-of-task routine from Commits and GitHub (commits, context note, push), before moving on.

| Step | What to ask for | Check before moving on |
| --- | --- | --- |
| 1 | Scaffold the repo from the folder tree with `Taskfile.yml`, `.gitattributes`, `.env.example`, `context/README.md`, the Windows setup notes, and a `docker-compose.yml` to test later on Kali | `task dev` starts the API and the React app against native Postgres and MinIO, and the MinIO console opens |
| 2 | Migration `0001` for the six tables from the Backend section | `task migrate` runs up and down cleanly |
| 3 | `config`, `db` and `auth` packages and the register and login endpoints, with tests | `curl` register and login return a token; wrong password gets 401 |
| 4 | `storage` interface with the MinIO/S3 implementation and a test that puts and gets a file | Test passes against local MinIO |
| 5 | `POST /api/videos` upload with size and type checks, and `GET /api/me/videos` | A small MP4 appears in MinIO and in the table with status `processing` |
| 6 | The `transcode` worker with the FFmpeg command from the pipeline section, status updates and failure handling | The video becomes `ready`; the MPD plays in the dash.js reference player; a broken file becomes `failed` |
| 7 | Catalogue and video detail endpoints | `GET /api/videos` lists only ready videos |
| 8 | Vite, React, Tailwind and the shell, home page and auth page ported from `docs/design/seethrough.html` | Looks like the HTML on desktop and phone |
| 9 | Wire Home, Studio and Auth to the real API | Upload from the browser and watch the status change to ready |
| 10 | `DashPlayer`, `usePlaybackStats`, the monitor on the Watch page, and the test-mode sample buffer (`window.__seethroughSamples`) | Numbers move while playing; quality never set by hand |
| 11 | Metrics endpoint and batched sending from the player | Rows appear in `playback_events` |
| 12 | Mininet topology, scenarios and the Playwright driver (written on Windows, run on Kali); then the Lab page | Four scenarios produce CSVs and `test_runs` rows |

Prompt habits that save time: say whether you are on Windows or Kali so the commands match, paste the relevant section of this plan with the request, name the files it may touch, ask for tests in the same change, and read the diff before committing. If the assistant drifts from the rules, tell it to re-read `CLAUDE.md`.

## UI to React

Split seethrough.html into five routes and a shared layout; the CSS carries over almost unchanged, and the simulator functions are replaced with real data.

| HTML view | React route | Main components | Real data source |
| --- | --- | --- | --- |
| Home | `/` | `Shell` (top bar, sidebar, bottom nav), `Hero`, `CategoryTabs`, `VideoCard` | `GET /api/videos?status=ready` |
| Watch | `/watch/:id` | `Player`, `PlaybackMonitor`, `ThroughputChart`, `EventLog`, `UpNext` | `GET /api/videos/:id`, MPD from S3, `POST /api/videos/:id/metrics` |
| Studio | `/studio` | `UploadDrop`, `PipelineSteps`, `VideoTable`, `Kpis` | `POST /api/videos`, `GET /api/me/videos` (polled) |
| Network Lab | `/lab` | `ScenarioList`, `ResultChart`, `RunHistory` | `GET /api/test-runs` |
| Login modal | modal in `Shell` | `AuthModal` | `POST /api/auth/register`, `POST /api/auth/login` |

Key changes when porting:

- Replace `makeSim()` and the simulated watch loop with a `usePlaybackStats(player)` hook that reads dash.js events.
- Replace the fake upload animation with a real upload plus polling of the status field every few seconds.
- Replace the poster placeholders with the generated thumbnail URL from S3; keep the poster style as a fallback.
- Hide the Studio route and Upload button for non-creator accounts.
- Keep the sidebar "soon" items but make them non-clickable; drop the subscription list, like, share and history items.

## Backend and database

Six Postgres tables and about ten endpoints cover every requirement.

| Table | Key columns |
| --- | --- |
| `users` | id, email, password\_hash, display\_name, role (viewer or creator), created\_at |
| `videos` | id, owner\_id, title, description, category, status (uploading, processing, ready, failed), original\_key, mpd\_key, thumb\_key, duration\_s, error, created\_at |
| `renditions` | id, video\_id, label (360p, 480p, 720p), bitrate\_kbps, width, height |
| `playback_sessions` | id, video\_id, user\_id, network\_profile, started\_at, ended\_at |
| `playback_events` | id, session\_id, t\_ms, kind (quality\_change, stall, resume, sample), quality, est\_bw\_kbps, buffer\_s |

The sixth table, `test_runs` (scenario, bandwidth, delay, loss, avg bitrate, switches, stalls, session\_id), stores the Mininet results shown in the Network Lab.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login` | Issue a JWT with the role inside |
| `POST /api/videos` | Creator only. Validate MP4 (type, size), stream to S3 `originals/`, insert row, start the worker |
| `GET /api/videos` | Ready videos for the home page, with category filter |
| `GET /api/videos/:id` | Details plus the MPD URL for the player |
| `GET /api/me/videos` | Creator's own videos with status and progress |
| `POST /api/videos/:id/metrics` | Batch of playback events from the player |
| `GET /api/test-runs`, `POST /api/test-runs` | List and record Mininet results |

Serve the MPD and segments straight from S3 (public-read on `dash/` or short-lived presigned URLs) so the Go API never sits in the media path.

## FFmpeg to DASH pipeline

A background worker inside the Go service runs one FFmpeg job per upload and moves the video through uploading, processing, then ready or failed.

1. Save the upload to S3 `originals/<id>.mp4`, insert the row with status `processing`, and push the id onto an in-process job queue (a buffered channel is enough).
2. The worker downloads the original to a temp directory and runs ffprobe to read duration and confirm a video stream exists; if not, mark `failed` with the error text.
3. Run one FFmpeg command that encodes three H.264 renditions with AAC audio and writes the manifest. A typical shape: `ffmpeg -i in.mp4 -map 0:v -map 0:v -map 0:v -map 0:a -c:v libx264 -c:a aac` with `-s:v:0 640x360 -b:v:0 800k`, `-s:v:1 854x480 -b:v:1 1400k`, `-s:v:2 1280x720 -b:v:2 2800k`, then `-f dash -seg_duration 4 -use_template 1 -use_timeline 1 -adaptation_sets "id=0,streams=v id=1,streams=a" out/manifest.mpd`.
4. Force a keyframe every segment (`-g` and `-keyint_min` set to fps times 4, `-sc_threshold 0`) so quality switches land on segment boundaries.
5. Extract a thumbnail with `ffmpeg -ss 3 -i in.mp4 -frames:v 1 thumb.jpg`.
6. Upload `out/*` to `dash/<id>/` with the right content types (`application/dash+xml` for the MPD, `video/mp4` for segments), upload the thumbnail, insert the `renditions` rows, set status `ready`, and delete the temp directory.
7. On any error, set status `failed`, store the message, and clean up. The Studio page shows the status from `GET /api/me/videos`.

Test this alone first with a 30-second clip and the dash.js reference player before the UI is wired in.

## Playback monitoring

The Watch page reads dash.js events and API calls, shows them live in the monitor panel, and sends the same data to the backend in batches.

| Metric shown | dash.js source |
| --- | --- |
| Current quality | `QUALITY_CHANGE_RENDERED` event, or `player.getQualityFor('video')` mapped to the bitrate list |
| Estimated bandwidth | `player.getAverageThroughput('video')` (kbps), sampled every 250 ms |
| Buffer level | `player.getBufferLength('video')` (seconds), same sample |
| Quality switches | Count of `QUALITY_CHANGE_RENDERED` events, logged with a timestamp |
| Buffering events | `PLAYBACK_WAITING` and `BUFFER_EMPTY` start a stall, `PLAYBACK_PLAYING` ends it |

Player setup: `dashjs.MediaPlayer().create()`, `initialize(videoEl, mpdUrl, true)`, and keep the default ABR (throughput plus buffer based, called Dynamic). Do not hard-code quality; the point of the project is to show the player choosing.

Collect samples in a ring buffer, flush them to `POST /api/videos/:id/metrics` every 5 seconds and on `beforeunload`, and open a row in `playback_sessions` with the active network profile name. Reuse the existing chart code by feeding it these samples instead of `sim.hist`.

## Mininet evaluation

Run the four planned scenarios on a two-host Mininet topology, with the viewer's browser or a headless Chromium on one host and the media server on the other, and record each run into `test_runs`.

| Scenario | Link settings | Expected result |
| --- | --- | --- |
| 1. Stable | 5 Mbps, 20 ms delay | Mostly 720p, very few stalls |
| 2. Bandwidth drop | 5 Mbps, then 700 Kbps at 20 s | Moves to 480p or 360p, few stalls |
| 3. Bandwidth recovery | 700 Kbps, then 3 Mbps at 20 s | Climbs back to a higher quality |
| 4. Delay and loss | 3 Mbps, 150 to 200 ms delay, 2 to 3 percent loss | Careful switching, stalls recorded |

Setup and method:

1. Build the topology with `TCLink` in a Python script: server host runs Nginx (or the Go static route) serving a copy of the DASH files; viewer host opens the Watch page.
2. Change bandwidth mid-run with `tc` (`tc qdisc change dev <iface> root tbf rate 700kbit burst 32kbit latency 400ms`) or by calling `link.intf1.config(bw=...)` at a fixed time.
3. Drive playback automatically with Playwright or Selenium on the viewer host, run each scenario for 60 to 90 seconds, and repeat three times.
4. Each run writes its metrics through the same `/metrics` endpoint, tagged with the scenario name; a small script then posts the summary (average bitrate, time at 720p, switches, stalls) to `/api/test-runs`.
5. The Network Lab page shows the stored runs; export the same numbers as CSV and plot bitrate and bandwidth over time for the report.

## Schedule and ownership

Fahad and Hamza can work in parallel after phase 1, because the API contract in the Backend section is the only thing they share. No calendar dates are set here; assign them once you know the submission deadline.

| Phase | Fahad | Hamza | Done when |
| --- | --- | --- | --- |
| 1. Setup (Windows) | Repo, `Taskfile.yml`, Postgres migrations, native Postgres and MinIO, docs and `context/` skeleton | Vite + React + Tailwind project, move the UI tokens and layout in, add routes | Both run `task dev` on their own machine |
| 2. Core media (Windows) | Auth, upload endpoint, FFmpeg worker, status flow | dash.js player on a test MPD, quality and buffer readouts | A real MP4 becomes a playable adaptive video |
| 3. Product pages (Windows) | Catalogue, video details, creator library endpoints | Home, Watch, Studio and login pages wired to the API | A creator can upload and a viewer can watch end to end (stage A) |
| 4. Monitoring and AWS (Windows) | Metrics and `test_runs` endpoints, `import-results` script, switch to AWS S3 | Playback monitor, event log, test-mode sample buffer, rehearsal with DevTools throttling, Mininet and Playwright scripts written | Smoke test passes on AWS S3 (stage B) |
| 5. Docker and network tests (Kali) | Run Docker Compose, fix the Dockerfile and Compose file | Run four scenarios, three runs each, and push the CSVs | Stages C and D pass |
| 6. Wrap-up (Windows) | Fix bugs, seed demo videos, finish docs | Charts and analysis, Network Lab page | Report and demo are ready |

Integrate and test together at the end of phases 3 and 4, not only at the end.

## Deliverables checklist

- [ ] Register and login work, and only creators can reach Studio
- [ ] Upload shows processing, ready and failed states correctly
- [ ] One uploaded MP4 produces 360p, 480p and 720p renditions, an MPD and a thumbnail in S3
- [ ] A viewer can browse ready videos and play one with dash.js choosing quality
- [ ] Monitor shows quality, bandwidth estimate, buffer, switches and stalls, and stores them
- [ ] Four Mininet scenarios run, each repeated at least three times, with results in the Network Lab
- [ ] Report: architecture, DASH and FFmpeg settings, results table, charts, and a short discussion against the expected results
- [ ] Demo script: normal playback, then throttle the link live and show the quality dropping and recovering
- [ ] Repo with README, `.env.example` and one command (`docker compose up`) to start the stack
- [ ] Optional only if time remains: live DASH demo, recommendations and analytics
- [ ] Everything passes locally on MinIO first; after the switch the same smoke test passes against the real S3 bucket
- [ ] `README.md`, `docs/api.md`, `docs/database.md` and `docs/testing.md` match the code, and the repo runs from a clean clone
- [ ] The Docker Compose stack starts from a clean clone on Kali and passes the smoke test
- [ ] Every step has a note in `context/` and detailed Conventional Commits on GitHub, with a tag at each stage gate
