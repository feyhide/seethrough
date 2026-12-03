# Mininet DASH evaluation

This harness performs the four network scenarios in the project proposal with a real dash.js player, the same FFmpeg-generated DASH outputs as the application worker, and a shaped Mininet path.

```text
h1 (HTTP media server) -- TCLink -- s1 -- TCLink -- h2 (headless Chromium + dash.js)
```

The media is copied locally before testing. Streaming directly from S3 would not reliably traverse the Mininet-shaped link.

## One-time Kali setup

Install the system requirements:

```bash
sudo apt update
sudo apt install -y mininet openvswitch-switch chromium ffmpeg python3
cd frontend && npm ci && cd ..
```

If Mininet was interrupted previously, clean its stale namespaces and interfaces:

```bash
sudo mn -c
```

## Prepare the supplied MP4

From the repository root, run:

```bash
bash mininet/prepare-dash.sh \
  "$HOME/Downloads/The Take _ Official Teaser _ Netflix.mp4" \
  "$PWD/mininet/media"
```

The destination must be empty. The script produces 360p, 480p, and 720p DASH representations, four-second segments, `manifest.mpd`, `thumbnail.jpg`, a local dash.js bundle, and `player.html`.

## Run the scenarios

Run all four scenarios three times each (twelve runs total):

```bash
sudo -E "$(command -v python3)" mininet/run_scenarios.py
```

For a quick first check, run one stable scenario once:

```bash
sudo -E "$(command -v python3)" mininet/run_scenarios.py \
  --scenario stable --repetitions 1 --duration 45 --change-at 20
```

After a successful smoke check, clear that trial output and run the full evaluation:

```bash
sudo -E "$(command -v python3)" mininet/run_scenarios.py --reset-results
```

The scenarios are:

| Scenario | Initial link | Change at 20 seconds |
| --- | --- | --- |
| `stable` | 5 Mbps, 20 ms, 0% loss | None |
| `bandwidth-drop` | 5 Mbps, 20 ms, 0% loss | 700 Kbps |
| `recovery` | 700 Kbps, 20 ms, 0% loss | 3 Mbps |
| `delay-loss` | 3 Mbps, 20 ms, 0% loss | 3 Mbps, 175 ms, 2.5% loss |

## Outputs

`mininet/results/` receives one raw JSON file per run and `summary.csv`. Each raw result contains 250 ms samples for selected bitrate, estimated throughput, buffer level, selected height, and stalled state. `summary.csv` has the report-ready average bitrate, time at 720p, quality switches, stall count, and stall duration.

Do not commit `mininet/media/` or `mininet/results/`; they contain generated video assets and experiment output.
