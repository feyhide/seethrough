# DASH playback delivery

## Goal

Connect completed uploads to the watch experience by delivering generated DASH assets through the API and playing them with dash.js.

## Changes

- Added public playback metadata lookup for ready videos and a stream endpoint for the manifest and sibling media assets. The API resolves keys from Postgres and does not expose S3 credentials or raw object keys.
- Restricted asset requests to a single filename within the video's DASH directory and returned stored content types with immutable cache headers.
- Added dash.js 5.3 as a frontend dependency and load it on demand so the sample catalogue does not download the playback engine up front.
- Added an actual DASH video player for uploaded video routes, a loading/error state, playback details, and a Studio link for ready uploads.
- Documented the public playback API and local flow.

## Checks

- `npm run build` succeeded. Vite reports the lazy dash.js chunk at about 820 kB minified (241 kB gzip); the normal app entry remains about 360 kB minified (113 kB gzip).
- `git diff --check` passed.
- Backend Go compilation and HTTP integration were not available because Go and Docker are not installed. Tests were not run.

## Remaining work

- Exercise a real upload through worker processing and play it from Studio with Postgres, MinIO, Go, Docker, and FFmpeg/ffprobe available.
- If serving videos publicly is not desired, add a playback authorization policy before exposing the playback routes outside local development.

## Commit

Uncommitted; user commits manually. Suggested detailed message:

`Deliver generated DASH assets and play creator uploads`

- Add playback metadata and safe asset streaming routes
- Gate playback access on completed processing
- Integrate dash.js for uploaded videos in the watch view
- Link ready Studio uploads to their playback page
- Document the playback API and local usage

