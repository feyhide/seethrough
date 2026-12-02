# Retry failed video processing

## Goal

Let creators retry a failed transcode using the MP4 already stored by the upload flow.

## Changes

- Added a creator-only retry endpoint that requeues only failed videos owned by the signed-in creator.
- Reset stale manifest, thumbnail, duration, processing lease, error, and rendition metadata atomically before the worker claims the video again.
- Added a Retry action beside failed videos in Studio, with a disabled in-progress state and normal status polling after queuing.
- Documented the retry endpoint and response.

## Checks

- `npm run build` succeeded. Vite continues to report the lazy dash.js chunk warning.
- `git diff --check` passed.
- Go compilation and backend integration could not run because Go and Docker are not installed. Tests were not run.

## Remaining work

- Verify retry end-to-end with a failed processing record and a running worker, then confirm successful retry changes the video to ready.

## Commit

Uncommitted; user commits manually. Suggested detailed message:

`Allow creators to retry failed video processing`

- Add an owner-checked endpoint for requeuing failed uploads
- Reset stale output and rendition metadata before retry
- Add a retry action and queued state to Studio
- Resume existing processing status polling after retry
- Document the retry API behavior
