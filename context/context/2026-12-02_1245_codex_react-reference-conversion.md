# React conversion of the supplied UI reference

## Goal

Convert the supplied `seethrough.html` UI into real React components after the user clarified that an iframe/embed is not acceptable.

## Changes

- Replaced the iframe wrapper in `frontend/src/App.jsx` with React components for the shared header, sidebar, home catalogue, watch/player view, Studio, Network Lab, account dialog, and mobile navigation.
- Kept video/channel data, category filtering, routing/view selection, theme, dialogs, demo upload progress, and adaptive streaming/lab interactions in React state.
- Moved the original reference stylesheet into `frontend/src/styles.css` and retained its layout, typography, palette, component classes, and responsive breakpoints.
- Removed the copied reference from `frontend/public`; the root `seethrough.html` remains the visual source file.
- Updated README and local setup docs to describe the React implementation and identify authentication/uploads as demos until API integration.

## Checks

- `npm run build` in `frontend` succeeded.
- `git diff --check` passed.
- Confirmed the app source contains no iframe reference.

## Remaining dependencies / next work

- React authentication and upload progress are frontend demos; connect them to the existing API/storage adapter next.
- The watch UI models ABR metrics; actual DASH playback needs encoded media and a playback integration.
- Environment prerequisites recorded in the previous setup notes remain: Go, Task, PostgreSQL/MinIO via the documented Docker Compose workflow, and FFmpeg/ffprobe.
- No third-party API keys are needed for the local MinIO setup.

## Commit

Uncommitted at note creation; user will commit.
