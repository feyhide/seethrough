#!/usr/bin/env python3
"""Run the proposal's DASH adaptation scenarios inside a two-host Mininet topology."""

from __future__ import annotations

import argparse
import csv
import json
import shutil
import signal
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

from mininet.link import TCLink
from mininet.net import Mininet
from mininet.node import OVSBridge


@dataclass(frozen=True)
class Condition:
    bandwidth_mbps: float
    delay_ms: int
    loss_percent: float


@dataclass(frozen=True)
class Scenario:
    name: str
    initial: Condition
    changed: Condition | None = None


SCENARIOS = {
    "stable": Scenario("stable", Condition(5, 20, 0)),
    "bandwidth-drop": Scenario("bandwidth-drop", Condition(5, 20, 0), Condition(0.7, 20, 0)),
    "recovery": Scenario("recovery", Condition(0.7, 20, 0), Condition(3, 20, 0)),
    "delay-loss": Scenario("delay-loss", Condition(3, 20, 0), Condition(3, 175, 2.5)),
}


def configure_link(link: TCLink, condition: Condition) -> None:
    options = {
        "bw": condition.bandwidth_mbps,
        "delay": f"{condition.delay_ms}ms",
        "loss": condition.loss_percent,
    }
    link.intf1.config(**options)
    link.intf2.config(**options)


def wait_for_result(path: Path, timeout_seconds: int) -> bool:
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        if path.is_file() and path.stat().st_size > 0:
            return True
        time.sleep(1)
    return False


def summary_row(result_path: Path, scenario: Scenario, run_number: int) -> dict[str, object]:
    payload = json.loads(result_path.read_text(encoding="utf-8"))
    samples = payload.get("samples", [])
    bitrates = [sample.get("bitrate_kbps", 0) for sample in samples]
    top_quality = [sample for sample in samples if sample.get("quality_height") == 720]
    return {
        "scenario": scenario.name,
        "run": run_number,
        "duration_s": payload.get("duration_s", 0),
        "average_bitrate_kbps": round(sum(bitrates) / len(bitrates), 2) if bitrates else 0,
        "time_at_720p_percent": round((len(top_quality) / len(samples)) * 100, 2) if samples else 0,
        "quality_switches": payload.get("quality_switches", 0),
        "stalls": payload.get("stalls", 0),
        "stall_duration_s": payload.get("stall_duration_s", 0),
        "samples_file": result_path.name,
    }


def append_summary(path: Path, row: dict[str, object]) -> None:
    new_file = not path.exists()
    with path.open("a", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=list(row))
        if new_file:
            writer.writeheader()
        writer.writerow(row)


def browser_command(browser: str, url: str) -> list[str]:
    return [
        browser,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--autoplay-policy=no-user-gesture-required",
        "--user-data-dir=/tmp/seethrough-mininet-browser",
        "--disable-dev-shm-usage",
        url,
    ]


def process_error(label: str, process: object, log_path: Path) -> RuntimeError:
    exit_code = process.poll()
    log = log_path.read_text(encoding="utf-8", errors="replace")[-4000:]
    return RuntimeError(f"{label} exited with code {exit_code}. Log ({log_path}):\n{log}")


def run_once(args: argparse.Namespace, scenario: Scenario, run_number: int) -> None:
    run_name = f"{scenario.name}-{run_number:02d}"
    result_path = args.results / f"{run_name}.json"
    if result_path.exists() and not args.overwrite:
        raise RuntimeError(f"{result_path} already exists; pass --overwrite to replace it")
    result_path.unlink(missing_ok=True)

    net = Mininet(controller=None, switch=OVSBridge, link=TCLink, build=False, autoSetMacs=True)
    server = net.addHost("h1", ip="10.0.0.1/24")
    viewer = net.addHost("h2", ip="10.0.0.2/24")
    switch = net.addSwitch("s1")
    server_link = net.addLink(server, switch, cls=TCLink)
    viewer_link = net.addLink(switch, viewer, cls=TCLink)
    server_process = None
    browser_process = None
    server_log = None
    browser_log = None
    try:
        net.build()
        net.start()
        configure_link(server_link, scenario.initial)
        configure_link(viewer_link, scenario.initial)
        server_log_path = args.results / f"{run_name}-server.log"
        browser_log_path = args.results / f"{run_name}-browser.log"
        server_log = server_log_path.open("w", encoding="utf-8")
        browser_log = browser_log_path.open("w", encoding="utf-8")
        server_process = server.popen(
            [sys.executable, str(args.server_script), "--root", str(args.media_root), "--results", str(args.results)],
            stdout=server_log,
            stderr=subprocess.STDOUT,
        )
        time.sleep(2)
        if server_process.poll() is not None:
            server_log.close()
            raise process_error("media server", server_process, server_log_path)
        if viewer.cmd("curl -fsS --max-time 5 http://10.0.0.1:8080/player.html >/dev/null; echo $?").strip() != "0":
            raise RuntimeError(f"viewer could not reach the media server; see {server_log_path}")
        url = f"http://10.0.0.1:8080/player.html?run={run_name}&duration={args.duration}"
        browser_process = viewer.popen(
            browser_command(args.browser, url),
            stdout=browser_log,
            stderr=subprocess.STDOUT,
        )
        time.sleep(2)
        if browser_process.poll() is not None:
            browser_log.close()
            raise process_error("Chromium", browser_process, browser_log_path)
        if scenario.changed:
            time.sleep(args.change_at)
            configure_link(server_link, scenario.changed)
            configure_link(viewer_link, scenario.changed)
        remaining_duration = args.duration - (args.change_at if scenario.changed else 0)
        if not wait_for_result(result_path, remaining_duration + 45):
            if browser_process.poll() is not None:
                browser_log.close()
                raise process_error("Chromium", browser_process, browser_log_path)
            raise RuntimeError(
                f"browser did not submit a result for {run_name}. "
                f"Inspect {browser_log_path} and {server_log_path}."
            )
        append_summary(args.results / "summary.csv", summary_row(result_path, scenario, run_number))
        print(f"Completed {run_name}: {result_path}")
    finally:
        for process in (browser_process, server_process):
            if process and process.poll() is None:
                process.send_signal(signal.SIGTERM)
                try:
                    process.wait(timeout=5)
                except Exception:
                    process.kill()
        for log in (browser_log, server_log):
            if log and not log.closed:
                log.close()
        net.stop()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--media-root", type=Path, default=Path("mininet/media"))
    parser.add_argument("--results", type=Path, default=Path("mininet/results"))
    parser.add_argument("--scenario", choices=[*SCENARIOS, "all"], default="all")
    parser.add_argument("--repetitions", type=int, default=3)
    parser.add_argument("--duration", type=int, default=75)
    parser.add_argument("--change-at", type=int, default=20)
    parser.add_argument("--browser", default=shutil.which("chromium") or shutil.which("chromium-browser"))
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--reset-results", action="store_true", help="Delete prior JSON and CSV results before running.")
    args = parser.parse_args()
    args.media_root = args.media_root.resolve()
    args.results = args.results.resolve()
    args.server_script = Path(__file__).with_name("media_server.py").resolve()
    if not args.browser:
        parser.error("Chromium was not found. Install it or pass --browser /path/to/chromium.")
    if not (args.media_root / "manifest.mpd").is_file() or not (args.media_root / "player.html").is_file():
        parser.error("media root must contain manifest.mpd and player.html; run prepare-dash.sh first.")
    if args.repetitions < 1 or args.duration <= args.change_at:
        parser.error("repetitions must be positive and duration must be greater than change-at.")
    args.results.mkdir(parents=True, exist_ok=True)
    # Keep the served test page in sync with the harness without regenerating media assets.
    shutil.copy2(Path(__file__).with_name("player.html"), args.media_root / "player.html")
    if args.reset_results:
        for result in args.results.glob("*.json"):
            result.unlink()
        (args.results / "summary.csv").unlink(missing_ok=True)
    selected = SCENARIOS.values() if args.scenario == "all" else [SCENARIOS[args.scenario]]
    for scenario in selected:
        for run_number in range(1, args.repetitions + 1):
            run_once(args, scenario, run_number)


if __name__ == "__main__":
    main()
