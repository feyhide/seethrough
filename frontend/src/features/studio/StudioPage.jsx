import { useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { listVideos, retryVideo, uploadVideo } from "../../lib/api/videos.js";
import { validateVideoFile } from "../../lib/validation/video.js";
import { uploadSteps, videos } from "../../data/catalog.js";
import Icon from "../../components/ui/Icon.jsx";
import { Thumbnail } from "../../components/ui/Brand.jsx";

function toRows(items) {
  return items.map((item, index) => ({
    ...item,
    videoIndex: index % videos.length,
    uploaded: new Date(item.created_at).toLocaleDateString(),
  }));
}

export default function StudioPage() {
  const navigate = useNavigate();
  const { session, toast, requestAuth } = useOutletContext();
  const [rows, setRows] = useState([]);
  const [pipeline, setPipeline] = useState("Waiting for upload");
  const [completedSteps, setCompletedSteps] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingVideoId, setProcessingVideoId] = useState(null);
  const [retryingVideoId, setRetryingVideoId] = useState(null);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    let requestPending = false;
    if (!session?.token) {
      setRows([]);
      setLoading(false);
      setError("Sign in with a creator account to manage uploads.");
      return () => {
        active = false;
      };
    }

    setLoading(true);
    async function refreshLibrary() {
      if (requestPending) return;
      requestPending = true;
      try {
        const items = await listVideos(session.token);
        if (!active) return;
        setRows(toRows(items));
        setError("");
        const processed = items.find((item) => item.id === processingVideoId);
        if (processed?.status === "ready") {
          setCompletedSteps(uploadSteps.length);
          setPipeline("Ready to stream");
          setProcessingVideoId(null);
          toast(`${processed.title} is ready to stream.`);
        } else if (processed?.status === "failed") {
          setCompletedSteps(3);
          setPipeline("Processing failed");
          setError(
            processed.error ||
              "Video processing failed. Upload the file again to retry.",
          );
          setProcessingVideoId(null);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        requestPending = false;
        if (active) setLoading(false);
      }
    }
    void refreshLibrary();
    const poll = window.setInterval(() => {
      void refreshLibrary();
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, [session, processingVideoId, toast]);

  async function handleUpload(file) {
    if (!file) return;
    if (!session?.token) {
      requestAuth("in");
      return;
    }
    if (session.user.role !== "creator") {
      toast("A creator account is required to upload videos.");
      return;
    }

    const validationError = await validateVideoFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError("");
    setPipeline(file.name);
    setCompletedSteps(-1);
    try {
      const createdVideo = await uploadVideo(
        session.token,
        file,
        setUploadProgress,
      );
      setRows((current) => [
        ...toRows([createdVideo]),
        ...current.filter((row) => row.id !== createdVideo.id),
      ]);
      setCompletedSteps(3);
      setProcessingVideoId(createdVideo.id);
      setPipeline("Original stored · transcoding");
      toast("Upload saved. Creating adaptive streams now.");
    } catch (requestError) {
      setError(requestError.message);
      setPipeline("Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleRetry(video) {
    if (!session?.token || !canUpload || retryingVideoId) return;
    setRetryingVideoId(video.id);
    setError("");
    try {
      await retryVideo(session.token, video.id);
      setRows((current) =>
        current.map((row) =>
          row.id === video.id
            ? { ...row, status: "processing", error: "" }
            : row,
        ),
      );
      setCompletedSteps(3);
      setProcessingVideoId(video.id);
      setPipeline(`${video.title} · retrying transcode`);
      toast("Transcoding queued again.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRetryingVideoId(null);
    }
  }

  function handleDownloadMPD(video) {
    if (!video.mpd_key) return;
    const mpdUrl = `/api/playback/${video.id}/assets/manifest.mpd`;
    const link = document.createElement("a");
    link.href = mpdUrl;
    link.download = `${video.title.replace(/[^a-z0-9]/gi, "_")}.mpd`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const canUpload = session?.user?.role === "creator";
  const total = rows.length;
  const ready = rows.filter((row) => row.status === "ready").length;
  const processing = rows.filter(
    (row) => row.status === "processing" || row.status === "uploading",
  ).length;
  const failed = rows.filter((row) => row.status === "failed").length;

  function chooseFile() {
    if (!session) requestAuth("in");
    else if (canUpload) inputRef.current?.click();
    else toast("A creator account is required to upload videos.");
  }

  function dropFile(event) {
    event.preventDefault();
    void handleUpload(event.dataTransfer.files[0]);
  }

  return (
    <section className="view on">
      <div className="page-h">
        <div className="eyebrow" style={{ marginBottom: 14 }}>
          Studio
        </div>
        <h1>Your videos</h1>
        <p>
          Upload MP4 originals to your account and create adaptive streams for
          playback.
        </p>
      </div>
      <div className="kpis">
        <div className="kpi">
          <label>Total</label>
          <b>{total}</b>
        </div>
        <div className="kpi">
          <label>Ready</label>
          <b>{ready}</b>
        </div>
        <div className="kpi">
          <label>Processing</label>
          <b>{processing}</b>
        </div>
        <div className="kpi">
          <label>Failed</label>
          <b>{failed}</b>
        </div>
      </div>
      <div className="studio-top">
        <button
          className="drop"
          disabled={uploading}
          onClick={chooseFile}
          onDragOver={(event) => event.preventDefault()}
          onDrop={dropFile}
        >
          <Icon name="upload" />
          <h3>
            {uploading
              ? `Uploading your video… ${uploadProgress}%`
              : "Drag an MP4 here, or click to browse"}
          </h3>
          <p>
            {canUpload
              ? "Stores the original MP4, then creates 360p, 480p and 720p MPEG-DASH renditions."
              : session
                ? "A creator account is required to upload videos."
                : "Sign in with a creator account to upload videos."}
          </p>
          {uploading && (
            <div className="upload-track">
              <i style={{ width: `${uploadProgress}%` }} />
            </div>
          )}
          <div className="tags">
            <span>.mp4</span>
            <span>up to 2 GB</span>
            <span>stored in S3</span>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,.mp4"
            hidden
            onChange={(event) => {
              void handleUpload(event.target.files[0]);
              event.target.value = "";
            }}
          />
        </button>
        <div>
          <div className="insp-h">
            <span>Processing pipeline</span>
            <span style={{ textTransform: "none", letterSpacing: 0 }}>
              {pipeline}
            </span>
          </div>
          <div className="steps">
            {uploadSteps.map((text, index) => (
              <div
                key={text}
                className={`step ${index < completedSteps ? "done" : index === 3 && processingVideoId ? "run" : index === 3 && completedSteps < 4 ? "blocked" : index === completedSteps ? "run" : ""}`}
              >
                <i>
                  {index < completedSteps
                    ? "✓"
                    : index === 3 && completedSteps < 4
                      ? "—"
                      : String(index + 1).padStart(2, "0")}
                </i>
                {text}
              </div>
            ))}
          </div>
        </div>
      </div>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <h2 className="sec">Library</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Video</th>
              <th>Status</th>
              <th>Renditions</th>
              <th>Uploaded</th>
              <th>Views</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <div className="tcell">
                    <Thumbnail video={videos[row.videoIndex]} bare />
                    <span>
                      {row.status === "ready" ? (
                        <button
                          type="button"
                          className="studio-watch-link"
                          onClick={() => navigate(`/watch/${row.id}`)}
                        >
                          {row.title}
                        </button>
                      ) : (
                        row.title
                      )}
                      {row.status === "failed" && (
                        <small className="studio-row-error">
                          {row.error ||
                            "Video processing failed. Retry processing or upload the file again."}
                        </small>
                      )}
                    </span>
                  </div>
                </td>
                <td>
                  <span
                    className={`st ${row.status === "ready" ? "ok" : row.status === "failed" ? "bad" : "warn"}`}
                  >
                    <i />
                    {row.status === "ready"
                      ? "Ready"
                      : row.status === "failed"
                        ? "Failed"
                        : "Transcoding"}
                  </span>
                </td>
                <td className="m">
                  {row.status === "processing"
                    ? "Creating streams"
                    : row.status === "ready"
                      ? "360 · 480 · 720"
                      : "—"}
                </td>
                <td className="m" style={{ color: "var(--muted)" }}>
                  {row.uploaded}
                </td>
                <td className="m">{row.view_count || 0}</td>
                <td>
                  {row.status === "ready" && row.mpd_key && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => handleDownloadMPD(row)}
                    >
                      Download MPD
                    </button>
                  )}
                  {row.status === "failed" && canUpload && (
                    <button
                      type="button"
                      className="btn sm"
                      disabled={Boolean(retryingVideoId)}
                      onClick={() => void handleRetry(row)}
                    >
                      {retryingVideoId === row.id ? "Retrying…" : "Retry"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="empty-state">Loading your library…</p>}
        {!loading && rows.length === 0 && !error && (
          <p className="empty-state">Your uploaded videos will appear here.</p>
        )}
      </div>
    </section>
  );
}
