# React architecture and validation cleanup

## Goal

Move feature code out of the monolithic React entry component, add URL-based routing, and align browser input checks with server-side validation.

## Changes

- Reduced `frontend/src/App.jsx` to the shared shell and global state; added `frontend/src/router.jsx` with home, watch, Studio, Network Lab, and fallback routes.
- Split layout, icons/branding, and screens into `components/` and `features/`; moved catalogue/simulation constants into `data/` and `features/network/simulation.js`.
- Split API helpers into `lib/api/client.js`, `auth.js`, and `videos.js`; added separate authentication and MP4 validation helpers under `lib/validation/`.
- Added browser checks for email, password byte limits, display-name length, account role, MP4 extension/MIME, 2 GB size, and the MP4 `ftyp` signature.
- Tightened Go login validation for malformed/oversized email and password input, and made registration display-name character limits align with Unicode frontend counting. Upload routes already validate auth role, request size, extension/MIME, and MP4 signature.
- Added frontend architecture documentation.

## Checks

- `npm run build` in `frontend` succeeded.
- `git diff --check` passed.
- Go build and API tests could not run because Go is not installed in this environment. Tests were not run.

## Remaining dependencies / next work

- Install Go, or Docker Desktop to build/run the API through Compose, before compiling or exercising backend behavior.
- Verify routes, auth, and MP4 uploads against running Postgres and MinIO once those services are available.

## Commit

Uncommitted at note creation; user will commit.
