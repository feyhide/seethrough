# Public video catalogue

## Goal

Make completed creator uploads discoverable from the home page, with their generated thumbnails and creator names, while preserving the supplied sample catalogue when the API is unavailable.

## Changes

- Added a public Postgres-backed catalogue endpoint limited to 48 recent, ready videos.
- Added a safe thumbnail delivery route that serves only the generated thumbnail key recorded for a ready video.
- Returned creator names and thumbnail URLs with playback metadata.
- Added frontend catalogue loading with 15-second refresh, real upload cards, creator search matching, and the Recently uploaded filter.
- Updated shared thumbnails to display generated video images and adjusted watch pages to show the actual creator name.
- Documented the public catalogue and thumbnail endpoints.

## Checks

- `npm run build` succeeded. Vite still reports dash.js as an 820 kB minified lazy chunk (241 kB gzip); the normal app entry is about 361 kB minified (113 kB gzip).
- `git diff --check` passed.
- Backend build and API integration could not run because Go and Docker are not installed. Tests were not run.

## Remaining work

- Run the API, worker, Postgres, and MinIO together, process a sample upload, and verify it appears on Home and plays correctly.
- Future product work includes playback event persistence, real Network Lab measurements, and additional video management.

## Commit

Uncommitted; user commits manually. Suggested detailed message:

`List processed uploads in the public video catalogue`

- Add a ready-video catalogue endpoint with creator and thumbnail metadata
- Serve generated thumbnails through the playback API
- Display uploaded videos on Home with search and recent filters
- Preserve the sample catalogue when the API is unavailable
- Document public catalogue and thumbnail routes
