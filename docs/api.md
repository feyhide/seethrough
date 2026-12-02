# API

Base URL for local development: `http://127.0.0.1:8080`. Successful responses use `{"data": ...}`; failures use `{"error":{"code":"...","message":"..."}}`. Authentication endpoints issue short-lived HS256 bearer tokens (15 minutes by default, configurable up to 24 hours); `JWT_SECRET` must be at least 32 bytes. Authenticated video routes accept the returned token as a bearer credential.

## Health

### `GET /healthz`

Returns `200` with `{"data":{"status":"ok"}}` when the API has started. The process pings Postgres during startup.

## Authentication

### `POST /api/auth/register`

Request:

```json
{
  "email": "creator@example.com",
  "password": "a-long-password",
  "display_name": "Creator",
  "role": "creator"
}
```

`role` must be `viewer` or `creator`; passwords must be 8–72 bytes. The email is trimmed and stored lowercase. The response is `201` with `{"data":{"token":"...","user":{"id":"...","email":"...","display_name":"...","role":"creator"}}}`. The short-lived JWT includes the user ID and role. Password hashes are never returned.

Errors: `400 invalid_input`, `409 email_taken`.

### `POST /api/auth/login`

Request:

```json
{
  "email": "creator@example.com",
  "password": "a-long-password"
}
```

The response is `200` with the same data shape as registration. Invalid email/password combinations return the same `401 invalid_credentials` response.

## Videos

Upload and library routes require `Authorization: Bearer <token>`. Uploading requires a creator account; viewers can list only their own videos. Playback routes are public for ready videos so DASH players can request manifests and segments without bucket credentials.

### `GET /api/catalog/videos`

Returns up to 48 recent videos that are ready to play, with title, creator name, category, duration, upload date, and a thumbnail URL. This endpoint is public and excludes uploads that are still processing or failed.

### `GET /api/videos`

Returns the signed-in user's videos, newest first:

```json
{"data":[{"id":"...","title":"Example","status":"processing","original_size_bytes":12345,"created_at":"2026-12-02T10:00:00Z"}]}
```

### `POST /api/videos`

Send `multipart/form-data` with one `file` field containing an MP4 no larger than 2 GB. The optional `title` field defaults to the filename. The API stores the original file in the configured S3-compatible bucket and saves its metadata in Postgres. A successful response is `201` with the new video object. The worker then validates the source, creates a thumbnail and 360p/480p/720p MPEG-DASH outputs, and marks the record `ready`. The generated assets are stored in the configured bucket and can be played through the public playback routes below.

Errors include `401 unauthorized` for missing/expired tokens, `403 creator_required` for viewer accounts, `400 invalid_upload` for invalid files, and `413 upload_too_large` for files over the limit.

### `POST /api/videos/{videoID}/retry`

Requires a creator token that owns the video. Requeues a failed video using its stored original and returns `202` with `{"data":{"status":"processing"}}`. Videos that are not owned by the creator or are not failed return `404 video_unavailable`.

### `GET /api/playback/{videoID}`

Returns public playback metadata for a ready video, including a manifest URL. A video that is still processing, failed, or unknown returns `404 video_unavailable`.

### `GET /api/playback/{videoID}/assets/{asset}`

Streams the manifest or a sibling DASH asset from object storage. The manifest uses relative segment paths, so the player requests each asset through this endpoint. Only single-file asset names are accepted; bucket credentials and object keys are not exposed.

### `GET /api/playback/{videoID}/thumbnail`

Streams the generated JPEG thumbnail for a ready video.

### `POST /api/playback/{videoID}/sessions`

Creates an anonymous telemetry session for a ready video. The optional `network_profile` value is one of `browser`, `stable`, `drop`, `recovery`, `lossy`, `custom`, or `unknown`.

### `POST /api/playback/sessions/{sessionID}/events`

Accepts a JSON `events` array of up to 100 playback observations. Supported event kinds are `sample`, `quality_change`, `stall`, and `resume`. `quality_kbps` records the selected rendition bitrate; estimated throughput and buffer measurements are optional.

### `POST /api/playback/sessions/{sessionID}/end`

Marks the session complete. Event batches are limited to 64 KB and measurements are range checked.

### `GET /api/telemetry/sessions`

Returns up to 20 recent anonymous sessions with average selected bitrate, quality switches, stall count, and duration for the Network Lab.

Requests from the configured frontend origins are allowed by the API's CORS middleware. Send `Authorization: Bearer <token>` to authenticated routes.
