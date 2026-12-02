# Connect frontend authentication to the API

## Goal

Replace the React login/register demo with requests to the existing Go authentication routes.

## Changes

- Added `frontend/src/api.js` with calls to `/api/auth/register` and `/api/auth/login`, response/error handling, and short-lived session persistence.
- Wired the account dialog to send the backend's expected email, password, display name, and viewer/creator role fields; show request errors and loading state.
- Restore unexpired sessions from browser local storage, show the signed-in user's initial/name, and add sign out.
- Set Vite `envDir` to the repository root so `VITE_API_URL` in `.env.local` is available; retained `http://127.0.0.1:8080` as the fallback.
- Updated README and setup documentation to distinguish API-backed authentication from demo upload behavior.

## Checks

- `npm run build` in `frontend` succeeded.
- `git diff --check` passed.
- Live authentication could not be exercised in this environment because the Go/API and database prerequisites are unavailable.

## Remaining dependencies / next work

- Start the API and Postgres to use registration/login; local auth requires the existing `JWT_SECRET` configuration, not a third-party API key.
- Backend has no video upload route yet. Next implement authenticated video metadata creation and original-file upload through the S3-compatible storage adapter, then connect Studio to it.
- Google sign-in remains unconfigured; email/password is the connected path.

## Commit

Uncommitted at note creation; user will commit.
