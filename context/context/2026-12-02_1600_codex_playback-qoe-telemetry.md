# Playback QoE telemetry

## Goal

Store real dash.js playback measurements and make recent sessions visible in the Network Lab.

## Changes

- Added anonymous session start/end endpoints for videos ready to play.
- Added a bounded event batch API with strict JSON decoding, allowed event kinds, and numeric/time range validation.
- Persisted quality changes, stalls, resumes, selected rendition bitrate, estimated bandwidth, and buffer level in the existing Postgres playback tables.
- Added recent playback summary aggregation for duration, average selected bitrate, switches, and stalls.
- Connected the uploaded-video dash.js player to send small telemetry batches and close sessions at playback end or when leaving the page.
- Added a recent real playback sessions table to Network Lab while preserving its simulated scenarios.
- Documented telemetry routes and payload meaning.

## Checks

- `npm run build` succeeded. Vite still reports the dash.js lazy chunk at about 820 kB minified (241 kB gzip); the application entry is about 364 kB minified (114 kB gzip).
- `git diff --check` passed.
- Go compilation and API integration were not available because Go and Docker are not installed. Tests were not run.

## Remaining work

- Run playback with the backend and MinIO online to verify events arrive and summaries update in Network Lab.
- Network Lab scenarios still use the browser-side simulation; applying real bandwidth, latency, and loss shaping needs Mininet or a network shaping service.

## Commit

Uncommitted; user commits manually. Suggested detailed message:

`Record real DASH playback quality measurements`

- Create and close anonymous playback sessions for ready uploads
- Validate and persist batched quality, throughput, buffer, and stall events
- Summarize recent playback sessions for Network Lab
- Send telemetry from dash.js playback and display captured sessions
- Document the telemetry API and measurement fields
