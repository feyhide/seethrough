import { useEffect, useRef, useState } from "react";
import { networkProfiles } from "../../data/catalog.js";
import { simulateNetwork } from "./simulation.js";
import Icon from "../../components/ui/Icon.jsx";
import { listPlaybackSessions } from "../../lib/api/videos.js";

function RangeControl({ label, value, min, max, step, display, onChange }) {
  return (
    <div className="slide">
      <label>
        {label}
        <b>{display}</b>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div>
      <label>{label}</label>
      <b>{value}</b>
    </div>
  );
}

function ThroughputChart({ history }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width } = canvas.getBoundingClientRect();
      if (!width) return;
      const ratio = window.devicePixelRatio || 1;
      const height = 340;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const context = canvas.getContext("2d");
      context.scale(ratio, ratio);
      context.clearRect(0, 0, width, height);
      const left = 34;
      const top = 8;
      const plotWidth = width - 38;
      const plotHeight = 310;

      context.font = "10px DM Mono, monospace";
      context.fillStyle = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--faint");
      context.strokeStyle = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--line");
      for (let index = 0; index <= 3; index += 1) {
        const y = top + (plotHeight * index) / 3;
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(width - 4, y);
        context.stroke();
        context.fillText(`${Math.round(6 * (1 - index / 3))}M`, 0, y + 3);
      }

      for (const [key, color, lineWidth] of [
        ["available", "--muted", 1.25],
        ["bitrate", "--text", 2],
      ]) {
        context.beginPath();
        history.forEach((point, index) => {
          const x = left + (plotWidth * point.time) / 60;
          const y = top + plotHeight * (1 - point[key] / 6000);
          if (index === 0) {
            context.moveTo(x, y);
          } else if (point.time < history[index - 1].time) {
            // Time wrapped around - start a new path
            context.stroke();
            context.beginPath();
            context.moveTo(x, y);
          } else {
            context.lineTo(x, y);
          }
        });
        context.strokeStyle = getComputedStyle(
          document.documentElement,
        ).getPropertyValue(color);
        context.lineWidth = lineWidth;
        context.stroke();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [history]);

  return <canvas ref={canvasRef} height="340" />;
}

export default function NetworkLabPage() {
  const [scenario, setScenario] = useState("stable");
  const [bandwidth, setBandwidth] = useState(5000);
  const [delay, setDelay] = useState(20);
  const [loss, setLoss] = useState(0);
  const [runs, setRuns] = useState([]);
  const [profile, setProfile] = useState(networkProfiles.stable);
  const [result, setResult] = useState(() =>
    simulateNetwork(networkProfiles.stable),
  );
  const [playbackSessions, setPlaybackSessions] = useState([]);

  useEffect(() => {
    let active = true;
    async function refreshSessions() {
      try {
        const items = await listPlaybackSessions();
        if (active) setPlaybackSessions(items);
      } catch {
        if (active) setPlaybackSessions([]);
      }
    }
    void refreshSessions();
    const timer = window.setInterval(() => {
      void refreshSessions();
    }, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  function runSimulation(key = scenario, customProfile) {
    const selectedProfile = customProfile || networkProfiles[key];
    const simulation = simulateNetwork(selectedProfile);
    const name = customProfile ? "Custom link" : selectedProfile.name;
    const bandwidthLabel = customProfile
      ? `${(customProfile.bandwidth(0) / 1000).toFixed(1)} Mbps`
      : {
          stable: "5 Mbps",
          drop: "5 → 0.7 Mbps",
          recovery: "0.7 → 3 Mbps",
          lossy: "3.2 Mbps",
        }[key];
    setScenario(key);
    setProfile(selectedProfile);
    setResult(simulation);
    setRuns((current) =>
      [
        {
          name,
          bandwidth: bandwidthLabel,
          delay: selectedProfile.delay,
          loss: selectedProfile.loss,
          average: Math.round(simulation.averageBitrate),
          switches: simulation.switches,
          stalls: simulation.stalls,
        },
        ...current,
      ].slice(0, 6),
    );
  }

  const customProfile = {
    name: "Custom link",
    delay,
    loss,
    bandwidth: () => bandwidth,
  };
  const profileLabel = scenario === "custom" ? "Custom link" : profile.name;

  return (
    <section className="view on">
      <div className="page-h">
        <div className="eyebrow" style={{ marginBottom: 14 }}>
          Engineering
        </div>
        <h1>Network Lab</h1>
        <p>
          Compare simulated Mininet scenarios with real browser playback
          measurements.
        </p>
      </div>
      <div className="lab">
        <div>
          <div className="insp-h">
            <span>Scenarios</span>
          </div>
          <div style={{ marginBottom: 40 }}>
            {Object.entries(networkProfiles).map(([key, item], index) => (
              <button
                key={key}
                className={`scn ${scenario === key ? "on" : ""}`}
                onClick={() => runSimulation(key)}
              >
                <em>{String(index + 1).padStart(2, "0")}</em>
                <div>
                  <b>{item.name}</b>
                  <span>
                    {key === "stable"
                      ? "5 Mbps, low delay"
                      : key === "drop"
                        ? "5 Mbps to 700 Kbps"
                        : key === "recovery"
                          ? "700 Kbps to 3 Mbps"
                          : "Controlled delay and packet loss"}
                  </span>
                </div>
              </button>
            ))}
          </div>
          <div className="insp-h">
            <span>Custom link</span>
          </div>
          <RangeControl
            label="Bandwidth"
            value={bandwidth}
            min={300}
            max={8000}
            step={100}
            display={`${(bandwidth / 1000).toFixed(1)} Mbps`}
            onChange={setBandwidth}
          />
          <RangeControl
            label="Delay"
            value={delay}
            min={0}
            max={500}
            step={10}
            display={`${delay} ms`}
            onChange={setDelay}
          />
          <RangeControl
            label="Packet loss"
            value={loss}
            min={0}
            max={10}
            step={0.5}
            display={`${loss} %`}
            onChange={setLoss}
          />
          <button
            className="btn primary"
            style={{ width: "100%", marginBottom: 40 }}
            onClick={() => runSimulation("custom", customProfile)}
          >
            Run
          </button>
          <div className="insp-h">
            <span>Mininet</span>
          </div>
          <pre>{`net = Mininet(link=TCLink)\nsrv = net.addHost('server')\ncli = net.addHost('viewer')\nnet.addLink(srv, cli,\n    bw=${(profile.bandwidth(0) / 1000).toFixed(1)},\n    delay='${profile.delay}ms',\n    loss=${profile.loss})\n# profile: ${profileLabel}`}</pre>
        </div>
        <div>
          <div className="insp-h">
            <span>{profileLabel}</span>
            <button
              className="btn sm"
              onClick={() =>
                runSimulation(
                  scenario,
                  scenario === "custom" ? profile : undefined,
                )
              }
            >
              <Icon name="refresh" />
              Run again
            </button>
          </div>
          <ThroughputChart history={result.history} />
          <div className="legend">
            <span>
              <i style={{ background: "var(--muted)" }} />
              Available bandwidth
            </span>
            <span>
              <i style={{ background: "var(--text)", height: 3 }} />
              Selected bitrate
            </span>
            <span>
              <i style={{ background: "var(--warn)", height: 8 }} />
              Stall
            </span>
          </div>
          <div className="res">
            <Metric
              label="Average bitrate"
              value={`${Math.round(result.averageBitrate)} kbps`}
            />
            <Metric
              label="Time at 720p"
              value={`${result.timeAtTopQuality.toFixed(0)}%`}
            />
            <Metric label="Quality switches" value={result.switches} />
            <Metric label="Buffering events" value={result.stalls} />
          </div>
          <h2 className="sec" style={{ marginTop: 48 }}>
            Real playback sessions <small>Anonymous player measurements</small>
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Video</th>
                  <th>Profile</th>
                  <th>Duration</th>
                  <th>Avg kbps</th>
                  <th>Switches</th>
                  <th>Stalls</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody>
                {playbackSessions.map((item) => (
                  <tr key={item.session_id}>
                    <td>{item.title}</td>
                    <td>{item.network_profile}</td>
                    <td className="m">{item.duration_seconds}s</td>
                    <td className="m">{item.average_bitrate_kbps || "—"}</td>
                    <td className="m">{item.switches}</td>
                    <td className="m">{item.stalls}</td>
                    <td className="m">
                      {new Date(item.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {playbackSessions.length === 0 && (
              <p className="empty-state">
                Play an uploaded video to collect playback measurements.
              </p>
            )}
          </div>
          <h2 className="sec" style={{ marginTop: 48 }}>
            Run history
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Bandwidth</th>
                  <th>Delay</th>
                  <th>Loss</th>
                  <th>Avg kbps</th>
                  <th>Switches</th>
                  <th>Stalls</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run, index) => (
                  <tr key={`${run.name}-${index}`}>
                    <td>{run.name}</td>
                    <td className="m">{run.bandwidth}</td>
                    <td className="m">{run.delay} ms</td>
                    <td className="m">{run.loss}%</td>
                    <td className="m">{run.average}</td>
                    <td className="m">{run.switches}</td>
                    <td className="m">{run.stalls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
