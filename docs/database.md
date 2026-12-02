# Database schema

Postgres stores accounts, videos, renditions, playback sessions and events, and network test summaries. Schema changes are numbered SQL migration pairs under `backend/migrations/`; applied migrations are immutable.

## Tables

| Table | Purpose | Main relationships |
| --- | --- | --- |
| `users` | Account identity, password hash, and viewer/creator role | Owns videos; may be attached to playback sessions |
| `videos` | Upload metadata, processing state, and storage keys | Belongs to an owner; has renditions and playback sessions |
| `renditions` | Encoded 360p, 480p, and 720p representations | Belongs to a video; one row per label and video |
| `playback_sessions` | A viewer's playback interval and network profile | Belongs to a video; optionally identifies a user |
| `playback_events` | Timestamped quality, stall, resume, and sample measurements | Belongs to a playback session |
| `test_runs` | Summary of a Mininet scenario run | May link to its playback session |

All primary keys are generated UUIDs. Tables include a `created_at` timestamp. Deleting an account removes its videos; deleting a video removes its renditions and sessions; deleting a session removes its events. Test run session references are cleared if a session is deleted.

## Constraints and indexes

- Email uniqueness is case-insensitive through a unique index on `lower(email)`.
- User roles, video states, rendition labels, and playback event kinds are restricted to supported values.
- Durations, bitrates, dimensions, event timestamps, buffer and bandwidth measurements, and run counters cannot be negative.
- Video queries are indexed by `(status, created_at DESC)` and `owner_id`; playback events are indexed by `(session_id, t_ms)`.

## Apply or roll back

Copy `.env.example` to `.env.local`, set local Postgres credentials, start Postgres, then run `task migrate` to apply all pending migrations. Use `task migrate:down` to roll back all applied migrations in this local development database.
