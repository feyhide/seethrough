# Database schema and migration runner

## Goal

Create the initial Postgres schema for accounts, media, playback events, and network evaluation results.

## Changes

- Added reversible migration `0001_init` for the six planned tables, constraints, and indexes.
- Added a Go migration command with `up` and `down` actions and wired Compose to migrate before starting the API.
- Documented the schema and local migration commands.

## Checks

- `git diff --check` reported no whitespace errors in the tracked diff.
- Migration compilation and Postgres up/down execution were not run because Go, Postgres, and Docker were unavailable in the workspace.

## Commit

- `bef45cf` (`feat(database): add initial schema and migration runner`).
