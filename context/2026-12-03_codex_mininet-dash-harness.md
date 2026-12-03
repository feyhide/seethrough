# Mininet DASH evaluation harness

## Goal

Add the controlled network-testing component described in the project proposal: a real dash.js player consuming the same DASH format as the application worker over a Mininet-shaped path.

## Changes

- Added a DASH preparation script that mirrors the worker's 360p, 480p, and 720p FFmpeg configuration, four-second segments, and thumbnail generation.
- Added a local dash.js player that records quality, bitrate, estimated throughput, buffer level, switches, and stalls every 250 ms.
- Added a two-host `TCLink` Mininet runner for stable, bandwidth-drop, recovery, and delay/loss scenarios, each with configurable repetitions.
- Added local media serving, browser result capture, raw JSON output, and report-ready CSV summaries.
- Ignored generated media and experiment results.

## Checks

- `git diff --check` passed.
- Kali-only execution is pending: this Windows workspace has no usable Python, Bash, FFmpeg, Chromium, or Mininet installation.

## Next steps

On Kali, install the documented dependencies, run `npm ci` in `frontend`, prepare the supplied MP4 with `mininet/prepare-dash.sh`, then run the one-scenario smoke check before all twelve proposal runs.

## Commit

- `ea7dd03` - `feat(mininet): add DASH evaluation harness`
