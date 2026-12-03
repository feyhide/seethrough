import { useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext, useParams } from "react-router-dom";
import {
  channels,
  networkProfiles,
  qualities,
  videos,
} from "../../data/catalog.js";
import {
  endPlaybackSession,
  getPlayback,
  recordPlaybackEvents,
  startPlaybackSession,
} from "../../lib/api/videos.js";
import {
  getLikeStatus,
  getSubscriptionStatus,
  toggleLike,
  toggleSubscription,
} from "../../lib/api/social.js";
import Icon from "../../components/ui/Icon.jsx";
import { ChannelAvatar, Thumbnail } from "../../components/ui/Brand.jsx";

const initialStats = () => ({
  time: 0,
  buffer: 6,
  quality: 1,
  estimate: 1400,
  switches: 0,
  stalls: 0,
  stalled: false,
  lastDecision: 0,
  history: [],
  logs: [],
});

function ThroughputChart({ history }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width } = canvas.getBoundingClientRect();
      if (!width) return;
      const ratio = window.devicePixelRatio || 1;
      const height = 160;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const context = canvas.getContext("2d");
      context.scale(ratio, ratio);
      context.clearRect(0, 0, width, height);

      const L = 34,
        R = 4,
        T = 8,
        B = 20;
      const pw = width - L - R;
      const ph = height - T - B;

      // Draw grid lines and Y-axis labels
      context.font = "10px DM Mono, ui-monospace, monospace";
      context.fillStyle = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--faint");
      context.strokeStyle = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--line");
      context.lineWidth = 1;
      for (let i = 0; i <= 3; i++) {
        const y = Math.round(T + (ph * i) / 3) + 0.5;
        context.beginPath();
        context.moveTo(L, y);
        context.lineTo(width - R, y);
        context.stroke();
        context.fillText(
          ((6000 * (1 - i / 3)) / 1000).toFixed(0) + "M",
          0,
          y + 3,
        );
      }

      // Map functions for X and Y coordinates
      const X = (t) => L + pw * Math.min(1, t / 60);
      const Y = (v) => T + ph * (1 - Math.min(1, v / 6000));

      // Draw X-axis labels
      for (let i = 0; i <= 4; i++) {
        context.fillText(
          Math.round((60 * i) / 4) + "s",
          Math.min(width - 18, L + (pw * i) / 4 - (i ? 10 : 0)),
          height - 4,
        );
      }

      if (!history.length) return;

      // Draw bandwidth line
      context.beginPath();
      history.forEach((point, index) => {
        const x = X(point.time);
        const y = Y(point.estimate);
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
      ).getPropertyValue("--muted");
      context.lineWidth = 1.25;
      context.stroke();

      // Draw bitrate line
      context.beginPath();
      history.forEach((point, index) => {
        const x = X(point.time);
        const y = Y(point.bitrate);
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
      ).getPropertyValue("--text");
      context.lineWidth = 2;
      context.stroke();

      // Draw stall markers
      context.fillStyle = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--warn");
      history.forEach((point) => {
        if (point.stalled) {
          const x = X(point.time);
          const y = T;
          context.fillRect(x - 1, y, 2, ph);
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [history]);

  return <canvas ref={canvasRef} height="160" />;
}

function DashVideo({ videoId, manifestUrl, title, onError, onMetrics }) {
  const videoRef = useRef(null);

  useEffect(() => {
    let active = true;
    let player;
    let sessionId = "";
    let flushPromise = null;
    let shouldEndSession = false;
    let sessionEnded = false;
    let pendingEvents = [];
    let metricsTimer;

    const flushEvents = () => {
      if (!sessionId || !pendingEvents.length)
        return flushPromise || Promise.resolve();
      if (flushPromise) return flushPromise;
      const batch = pendingEvents.splice(0, 100);
      flushPromise = recordPlaybackEvents(sessionId, batch)
        .catch(() => {
          pendingEvents = [...batch, ...pendingEvents].slice(-100);
        })
        .finally(() => {
          flushPromise = null;
        });
      return flushPromise;
    };

    const closeSession = () => {
      shouldEndSession = true;
      if (!sessionId || sessionEnded) return;
      sessionEnded = true;
      void flushEvents().finally(() =>
        endPlaybackSession(sessionId).catch(() => {}),
      );
    };

    const queueEvent = (kind, qualityKbps = null) => {
      const videoElement = videoRef.current;
      if (!videoElement) return;
      let estimate = null;
      let buffer = null;
      try {
        const measuredEstimate = player?.getAverageThroughput("video");
        const measuredBuffer = player?.getBufferLength("video");
        if (Number.isFinite(measuredEstimate) && measuredEstimate > 0)
          estimate = measuredEstimate;
        if (Number.isFinite(measuredBuffer) && measuredBuffer >= 0)
          buffer = measuredBuffer;
      } catch {
        // Events can arrive before dash.js has initialized its metrics.
      }
      pendingEvents.push({
        time_ms: Math.round(videoElement.currentTime * 1000),
        kind,
        ...(qualityKbps ? { quality_kbps: qualityKbps } : {}),
        ...(estimate !== null ? { estimated_bandwidth_kbps: estimate } : {}),
        ...(buffer !== null ? { buffer_seconds: buffer } : {}),
      });
      if (pendingEvents.length >= 10) void flushEvents();
    };

    const flushTimer = window.setInterval(() => {
      if (
        videoRef.current &&
        !videoRef.current.paused &&
        !videoRef.current.ended &&
        videoRef.current.readyState >= 2
      ) {
        const quality =
          player?.getCurrentRepresentationForType("video")?.bitrateInKbit;
        queueEvent(
          "sample",
          Number.isFinite(quality) ? Math.round(quality) : null,
        );
      }
      void flushEvents();
    }, 10000);

    metricsTimer = window.setInterval(() => {
      if (!player || !onMetrics) return;
      try {
        const quality =
          player?.getCurrentRepresentationForType("video")?.bitrateInKbit;
        const estimate = player?.getAverageThroughput("video");
        const buffer = player?.getBufferLength("video");
        const stalled = Number.isFinite(buffer) && buffer <= 0.1;
        onMetrics({
          quality: Number.isFinite(quality) ? Math.round(quality) : null,
          estimate: Number.isFinite(estimate) ? estimate : null,
          buffer: Number.isFinite(buffer) ? buffer : null,
          stalled,
        });
      } catch (error) {
        // Ignore errors during initialization
      }
    }, 250);

    import("dashjs")
      .then(({ MediaPlayer }) => {
        if (!active || !videoRef.current) return;
        player = MediaPlayer().create();
        player.on(MediaPlayer.events.QUALITY_CHANGE_RENDERED, (event) => {
          if (event.mediaType === "video")
            queueEvent(
              "quality_change",
              Math.round(event.newRepresentation.bitrateInKbit),
            );
        });
        player.on(MediaPlayer.events.PLAYBACK_STALLED, () =>
          queueEvent("stall"),
        );
        player.on(MediaPlayer.events.PLAYBACK_PLAYING, () =>
          queueEvent("resume"),
        );
        player.on(MediaPlayer.events.PLAYBACK_ENDED, closeSession);
        player.on(MediaPlayer.events.ERROR, (event) => {
          onError(
            event?.error?.message || "The DASH stream could not be loaded.",
          );
        });
        player.initialize(videoRef.current, manifestUrl, false);
        void startPlaybackSession(videoId)
          .then((result) => {
            if (!result?.session_id) return;
            sessionId = result.session_id;
            if (!active || shouldEndSession) return closeSession();
            void flushEvents();
          })
          .catch(() => {});
      })
      .catch(() => {
        if (active) onError("The DASH player could not be initialized.");
      });
    return () => {
      active = false;
      window.clearInterval(flushTimer);
      window.clearInterval(metricsTimer);
      player?.destroy();
      closeSession();
    };
  }, [videoId, manifestUrl, onError, onMetrics]);

  return (
    <video
      ref={videoRef}
      className="uploaded-video"
      controls
      playsInline
      aria-label={title}
    />
  );
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function WatchPage() {
  const { videoId } = useParams();
  const navigate = useNavigate();
  const { toast, session } = useOutletContext();
  const videoIndex = videos.findIndex((video) => video.id === Number(videoId));
  const [uploadedPlayback, setUploadedPlayback] = useState(null);
  const [playbackLoading, setPlaybackLoading] = useState(videoIndex < 0);
  const [playbackError, setPlaybackError] = useState("");
  const [playerError, setPlayerError] = useState("");
  const [profileKey, setProfileKey] = useState("drop");
  const [stats, setStats] = useState(initialStats);
  const [realMetrics, setRealMetrics] = useState({
    quality: null,
    estimate: null,
    buffer: null,
    stalled: false,
  });
  const [realHistory, setRealHistory] = useState([]);
  const [playing, setPlaying] = useState(true);
  const [liked, setLiked] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [creatorId, setCreatorId] = useState(null);

  useEffect(() => {
    setStats(initialStats());
    setRealMetrics({
      quality: null,
      estimate: null,
      buffer: null,
      stalled: false,
    });
    setRealHistory([]);
    setPlaying(true);
    setLiked(false);
    setSubscribed(false);
    setLikeCount(0);
    setCreatorId(null);
  }, [videoId]);

  // Build history for real metrics (uploaded videos)
  useEffect(() => {
    if (!realMetrics.estimate || !realMetrics.quality) return;
    setRealHistory((prev) => {
      const time =
        prev.length > 0 ? (prev[prev.length - 1].time + 0.25) % 60 : 0;
      const newEntry = {
        time,
        estimate: realMetrics.estimate,
        bitrate: realMetrics.quality,
        stalled: realMetrics.stalled,
      };
      return [...prev.slice(-239), newEntry];
    });
  }, [realMetrics]);

  useEffect(() => {
    let active = true;
    setUploadedPlayback(null);
    setPlaybackError("");
    setPlayerError("");
    if (videoIndex >= 0) {
      setPlaybackLoading(false);
      return () => {
        active = false;
      };
    }
    setPlaybackLoading(true);
    getPlayback(videoId)
      .then((playback) => {
        if (active) {
          setUploadedPlayback(playback);
          setCreatorId(playback.creator_id || null);
          // Fetch like and subscription status for uploaded videos
          getVideoLikes(videoId)
            .then((count) => {
              if (active) setLikeCount(count);
            })
            .catch(() => {});
          if (session?.token) {
            getLikeStatus(session.token, videoId)
              .then((isLiked) => {
                if (active) setLiked(isLiked);
              })
              .catch(() => {});
            if (playback.creator_id && playback.creator_id !== session.user?.id) {
              getSubscriptionStatus(session.token, playback.creator_id)
                .then((isSubscribed) => {
                  if (active) setSubscribed(isSubscribed);
                })
                .catch(() => {});
            }
          }
        }
      })
      .catch((error) => {
        if (active) setPlaybackError(error.message);
      })
      .finally(() => {
        if (active) setPlaybackLoading(false);
      });
    return () => {
      active = false;
    };
  }, [videoId, videoIndex, session]);

  useEffect(() => {
    if (!playing || videoIndex < 0) return undefined;
    const timer = window.setInterval(() => {
      setStats((current) => {
        if (current.time >= 60) return current;
        const profile = networkProfiles[profileKey];
        const available =
          profile.bandwidth(current.time) * (1 + (Math.random() - 0.5) * 0.12);
        const bandwidth =
          (available * (1 - Math.min(0.9, (profile.loss / 100) * 8))) /
          (1 + profile.delay / 1200);
        const estimate = current.estimate * 0.72 + bandwidth * 0.28;
        const ratio = bandwidth / qualities[current.quality].bitrate;
        let buffer = current.buffer;
        let stalled = current.stalled;
        let stalls = current.stalls;
        const logs = current.logs.slice();
        if (stalled) {
          buffer += 0.25 * ratio;
          if (buffer >= 4) {
            stalled = false;
            logs.unshift({
              time: current.time,
              message: "Playback resumed",
              type: "up",
            });
          }
        } else {
          buffer += 0.25 * (ratio - 1);
          if (buffer <= 0) {
            buffer = 0;
            stalled = true;
            stalls += 1;
            logs.unshift({
              time: current.time,
              message: `Buffering event #${stalls}`,
              type: "stall",
            });
          }
        }
        buffer = Math.min(buffer, 30);
        const next = {
          ...current,
          time: current.time + 0.25,
          buffer,
          estimate,
          stalled,
          stalls,
        };

        if (current.time - current.lastDecision >= 1) {
          next.lastDecision = current.time;
          let target = 0;
          qualities.forEach((quality, index) => {
            if (quality.bitrate <= estimate * 0.85) target = index;
          });
          if (target < next.quality) {
            next.quality -= 1;
            next.switches += 1;
            logs.unshift({
              time: current.time,
              message: `Down to ${qualities[next.quality].name} · ${Math.round(estimate)} kbps`,
              type: "down",
            });
          } else if (target > next.quality && buffer > 10) {
            next.quality += 1;
            next.switches += 1;
            logs.unshift({
              time: current.time,
              message: `Up to ${qualities[next.quality].name} · ${Math.round(estimate)} kbps`,
              type: "up",
            });
          }
        }

        next.history = [
          ...current.history.slice(-239),
          {
            time: next.time,
            estimate: bandwidth,
            bitrate: qualities[next.quality].bitrate,
          },
        ];
        next.logs = logs.slice(0, 30);
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing, profileKey, videoIndex]);

  if (videoIndex < 0 && playbackLoading)
    return (
      <section className="view on">
        <p className="empty-state">Loading video…</p>
      </section>
    );
  if (videoIndex < 0 && !uploadedPlayback)
    return (
      <section className="view on">
        <p className="auth-error" role="alert">
          {playbackError || "This video is not ready to play."}
        </p>
        <button className="btn" onClick={() => navigate("/studio")}>
          Back to Studio
        </button>
      </section>
    );
  const isUploaded = videoIndex < 0;
  const video = isUploaded
    ? {
        id: uploadedPlayback.id,
        title: uploadedPlayback.title,
        channel: uploadedPlayback.creator_name || "Creator",
        views: uploadedPlayback.view_count || 0,
        age: "Just uploaded",
        duration: formatDuration(uploadedPlayback.duration_seconds),
        poster: uploadedPlayback.title,
      }
    : videos[videoIndex];
  const channelName =
    typeof video.channel === "string"
      ? video.channel
      : channels[video.channel].name;

  // For demo videos, use simulated stats. For uploaded videos, use real dash.js metrics.
  const displayQuality = isUploaded
    ? qualities.find((q) => q.bitrate >= (realMetrics.quality || 0)) ||
      qualities[qualities.length - 1]
    : qualities[stats.quality];
  const displayEstimate = isUploaded ? realMetrics.estimate : stats.estimate;
  const displayBuffer = isUploaded ? realMetrics.buffer : stats.buffer;
  const displayQualityIndex = isUploaded
    ? qualities.findIndex((q) => q.bitrate === displayQuality.bitrate)
    : stats.quality;

  async function handleLike() {
    if (!session?.token) {
      toast("Sign in to like videos");
      return;
    }
    try {
      const result = await toggleLike(session.token, videoId);
      setLiked(result.liked);
      setLikeCount((prev) => (result.liked ? prev + 1 : Math.max(0, prev - 1)));
      toast(result.liked ? "Liked" : "Unliked");
    } catch (error) {
      toast("Could not update like status");
    }
  }

  async function handleSubscribe() {
    if (!session?.token) {
      toast("Sign in to subscribe");
      return;
    }
    // For demo videos, we don't have a real creator ID
    if (videoIndex >= 0) {
      toast("Subscriptions are only available for uploaded videos");
      return;
    }
    if (!creatorId) {
      toast("Creator information not available");
      return;
    }
    if (creatorId === session.user?.id) {
      toast("You cannot subscribe to yourself");
      return;
    }
    try {
      const result = await toggleSubscription(session.token, creatorId);
      setSubscribed(result.subscribed);
      toast(result.subscribed ? "Subscribed" : "Unsubscribed");
    } catch (error) {
      toast("Could not update subscription");
    }
  }

  return (
    <section className="view on">
      <div className="watch">
        <div>
          <div className="player">
            {isUploaded ? (
              <DashVideo
                videoId={video.id}
                manifestUrl={uploadedPlayback.manifest_url}
                title={video.title}
                onError={setPlayerError}
                onMetrics={setRealMetrics}
              />
            ) : (
              <>
                <div className="scene">
                  <Thumbnail video={video} bare />
                </div>
                <div className="hud">
                  <b>dash.js</b>
                  <br />
                  quality&nbsp;&nbsp; {displayQuality.name}
                  <br />
                  bw est.&nbsp;&nbsp; {Math.round(stats.estimate)} kbps
                  <br />
                  buffer&nbsp;&nbsp;&nbsp; {stats.buffer.toFixed(1)} s<br />
                  switches&nbsp; {stats.switches} &nbsp; stalls {stats.stalls}
                </div>
                {stats.buffer < 0.1 && (
                  <div className="stall on">
                    <div>
                      <div className="spin" />
                      Buffering
                    </div>
                  </div>
                )}
                <div className="ctrl">
                  <div className="seek">
                    <div
                      className="buf"
                      style={{
                        width: `${Math.min(100, 32 + stats.buffer * 2.2)}%`,
                      }}
                    />
                    <div
                      className="pos"
                      style={{ width: `${2 + (stats.time / 60) * 30}%` }}
                    />
                  </div>
                  <div className="bar">
                    <button
                      onClick={() => setPlaying((value) => !value)}
                      aria-label={playing ? "Pause" : "Play"}
                    >
                      <Icon name="play" filled />
                    </button>
                    <Icon name="vol" />
                    <span className="mono">
                      {Math.floor(stats.time / 60)}:
                      {String(Math.floor(stats.time % 60)).padStart(2, "0")} /{" "}
                      {video.duration}
                    </span>
                    <span className="sp" />
                    <span className="qbadge">Auto {displayQuality.name}</span>
                    <Icon name="settings" />
                    <Icon name="full" />
                  </div>
                </div>
              </>
            )}
          </div>
          {playerError && (
            <p className="auth-error" role="alert">
              {playerError}
            </p>
          )}
          <div className="title">{video.title}</div>
          <div className="vrow">
            <ChannelAvatar channel={video.channel} />
            <div>
              <b style={{ fontWeight: 500 }}>{channelName}</b>
              <div style={{ color: "var(--muted)", fontSize: 12.5 }}>
                {isUploaded
                  ? "Creator"
                  : `${12 + videoIndex * 7}.4K subscribers`}
              </div>
            </div>
            {creatorId !== session?.user?.id && (
              <button className="btn primary sm" onClick={handleSubscribe}>
                {subscribed ? "Subscribed" : "Subscribe"}
              </button>
            )}
            <span style={{ flex: 1 }} />
            <button className="btn" onClick={handleLike}>
              <Icon name="thumb" filled={liked} />
              {liked ? "Liked" : "Like"} {likeCount > 0 && `(${likeCount})`}
            </button>
            <button className="btn" onClick={() => toast("Link copied")}>
              <Icon name="share" />
              Share
            </button>
          </div>
          <div className="desc">
            <b>
              {video.views} views · {video.age}
            </b>
            <br />
            {isUploaded
              ? "This uploaded video is streamed from its generated MPEG-DASH manifest."
              : "Streamed over MPEG-DASH. The player fetches segments adaptively; the panel on the right shows how it reacts to network conditions."}
            <div className="tags">
              <span>MPEG-DASH</span>
              <span>manifest.mpd</span>
              <span>4 s segments</span>
              <span>H.264 / AAC</span>
            </div>
          </div>
          <h2 className="sec" style={{ marginTop: 36 }}>
            Up next <small>Recommendation engine placeholder</small>
          </h2>
          {videos.map(
            (item, index) =>
              index !== videoIndex && (
                <div
                  className="upnext"
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`/watch/${String(item.id)}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter")
                      navigate(`/watch/${String(item.id)}`);
                  }}
                >
                  <Thumbnail video={item} />
                  <div>
                    <h5>{item.title}</h5>
                    <p>
                      {channels[item.channel].name}
                      <br />
                      {item.views} views · {item.age}
                    </p>
                  </div>
                </div>
              ),
          )}
        </div>
        <aside>
          <div className="insp-s">
            <div className="insp-h">
              <span>Playback</span>
              <span className="liv">
                <i />
                Monitoring
              </span>
            </div>
            <dl className="kv">
              <div>
                <dt>Quality</dt>
                <dd className="big">{displayQuality.name}</dd>
              </div>
              <div>
                <dt>Bandwidth estimate</dt>
                <dd>
                  {displayEstimate ? Math.round(displayEstimate) : "—"} kbps
                </dd>
              </div>
              <div>
                <dt>Buffer level</dt>
                <dd>
                  {displayBuffer !== null ? displayBuffer.toFixed(1) : "—"} s
                </dd>
              </div>
              {!isUploaded && (
                <>
                  <div>
                    <dt>Quality switches</dt>
                    <dd>{stats.switches}</dd>
                  </div>
                  <div>
                    <dt>Buffering events</dt>
                    <dd>{stats.stalls}</dd>
                  </div>
                </>
              )}
            </dl>
            <div className="seg">
              {qualities.map((item, index) => (
                <div
                  key={item.name}
                  className={`sg ${index === displayQualityIndex ? "on" : ""}`}
                >
                  {item.name}
                  <small>{item.bitrate} kbps</small>
                </div>
              ))}
            </div>
          </div>
          <div className="insp-s">
            <div className="insp-h">
              <span>Throughput</span>
            </div>
            <ThroughputChart
              history={isUploaded ? realHistory : stats.history}
            />
            <div className="legend">
              <span>
                <i style={{ background: "var(--muted)" }} />
                Bandwidth
              </span>
              <span>
                <i style={{ background: "var(--text)", height: 3 }} />
                Bitrate
              </span>
              <span>
                <i style={{ background: "var(--warn)", height: 8 }} />
                Stall
              </span>
            </div>
          </div>
          {!isUploaded ? (
            <>
              <div className="insp-s">
                <div className="insp-h">
                  <span>Network profile</span>
                </div>
                <select
                  className="sel"
                  value={profileKey}
                  onChange={(event) => {
                    setProfileKey(event.target.value);
                  }}
                >
                  <option value="stable">Stable: 5 Mbps, low delay</option>
                  <option value="drop">
                    Bandwidth drop: 5 Mbps to 700 Kbps
                  </option>
                  <option value="recovery">Recovery: 700 Kbps to 3 Mbps</option>
                  <option value="lossy">Delay and packet loss</option>
                </select>
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button
                    className="btn sm"
                    onClick={() => setStats(initialStats())}
                  >
                    <Icon name="refresh" />
                    Restart
                  </button>
                  <button className="btn sm" onClick={() => navigate("/lab")}>
                    Open Network Lab
                  </button>
                </div>
              </div>
              <div className="insp-s">
                <div className="insp-h">
                  <span>Events</span>
                </div>
                <div className="log">
                  {stats.logs.length
                    ? stats.logs.map((item, index) => (
                        <div
                          key={`${item.time}-${index}`}
                          className={
                            { up: "u", down: "d", stall: "s" }[item.type]
                          }
                        >
                          <b>{item.time.toFixed(1).padStart(4, "0")}s</b>
                          {item.message}
                        </div>
                      ))
                    : "Waiting for events"}
                </div>
              </div>
            </>
          ) : (
            <div className="insp-s">
              <div className="insp-h">
                <span>Network</span>
              </div>
              <p className="empty-state">
                This video uses your actual network conditions. To simulate
                different network profiles, open DevTools (F12) → Network tab →
                Throttling dropdown and select a preset (e.g., "Slow 3G").
              </p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
