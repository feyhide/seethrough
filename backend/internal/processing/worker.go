package processing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"mime"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"seethrough/backend/internal/storage"
	"seethrough/backend/internal/videos"
)

const (
	queuePollInterval = 5 * time.Second
	jobTimeout        = 2 * time.Hour
)

var renditions = []videos.Rendition{
	{Label: "360p", BitrateKbps: 800, Height: 360},
	{Label: "480p", BitrateKbps: 1400, Height: 480},
	{Label: "720p", BitrateKbps: 2800, Height: 720},
}

// Repository contains the persistence operations used by the worker.
type Repository interface {
	videos.ProcessingRepository
}

// Worker claims uploaded files, builds MPEG-DASH outputs, and stores the outputs.
type Worker struct {
	repository Repository
	storage    storage.Storage
	ffmpegPath string
	ffprobePath string
	tempDir    string
}

// NewWorker constructs a processing worker.
func NewWorker(repository Repository, objectStorage storage.Storage, ffmpegPath, ffprobePath, tempDir string) *Worker {
	return &Worker{
		repository: repository,
		storage: objectStorage,
		ffmpegPath: ffmpegPath,
		ffprobePath: ffprobePath,
		tempDir: tempDir,
	}
}

// Run polls Postgres for available jobs until its context is canceled.
func (w *Worker) Run(ctx context.Context) error {
	slog.Info("video processing worker started", "ffmpeg", w.ffmpegPath, "ffprobe", w.ffprobePath)
	for ctx.Err() == nil {
		job, claimed, err := w.repository.ClaimNext(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			slog.Error("claim video processing job", "error", err)
			if !wait(ctx, queuePollInterval) {
				break
			}
			continue
		}
		if !claimed {
			if !wait(ctx, queuePollInterval) {
				break
			}
			continue
		}

		jobCtx, cancel := context.WithTimeout(ctx, jobTimeout)
		err = w.process(jobCtx, job)
		cancel()
		if err == nil {
			slog.Info("video processing complete", "video_id", job.ID)
			continue
		}
		if ctx.Err() != nil {
			cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
			if releaseErr := w.repository.ReleaseClaim(cleanupCtx, job.ID); releaseErr != nil {
				slog.Error("release interrupted video job", "video_id", job.ID, "error", releaseErr)
			}
			cleanupCancel()
			break
		}
		slog.Error("process video", "video_id", job.ID, "error", err)
		failureCtx, failureCancel := context.WithTimeout(context.Background(), 10*time.Second)
		if markErr := w.repository.MarkFailed(failureCtx, job.ID, limitError(err.Error(), 1000)); markErr != nil {
			slog.Error("mark video failed", "video_id", job.ID, "error", markErr)
		}
		failureCancel()
	}
	slog.Info("video processing worker stopped")
	return nil
}

func (w *Worker) process(ctx context.Context, job videos.ProcessingJob) error {
	workDir, err := os.MkdirTemp(w.tempDir, "seethrough-video-")
	if err != nil {
		return fmt.Errorf("create work directory: %w", err)
	}
	defer os.RemoveAll(workDir)

	sourcePath := filepath.Join(workDir, "source.mp4")
	if err := w.downloadSource(ctx, job, sourcePath); err != nil {
		return err
	}
	probe, err := w.probe(ctx, sourcePath)
	if err != nil {
		return err
	}
	dashDir := filepath.Join(workDir, "dash")
	if err := os.Mkdir(dashDir, 0o700); err != nil {
		return fmt.Errorf("create DASH output directory: %w", err)
	}
	if err := w.transcodeToDirectory(ctx, sourcePath, dashDir, probe.HasAudio); err != nil {
		return err
	}
	thumbnailPath := filepath.Join(workDir, "thumbnail.jpg")
	if err := w.makeThumbnail(ctx, sourcePath, thumbnailPath); err != nil {
		return err
	}

	dashKey := fmt.Sprintf("videos/%s/dash/manifest.mpd", job.ID)
	thumbnailKey := fmt.Sprintf("videos/%s/thumbnail.jpg", job.ID)
	keys, err := w.uploadOutputs(ctx, job.ID, dashDir, thumbnailPath)
	if err != nil {
		w.deleteObjects(ctx, keys)
		return err
	}
	keys = append(keys, thumbnailKey)

	metadata := make([]videos.Rendition, 0, len(renditions))
	for _, rendition := range renditions {
		width := int(math.Round(float64(probe.Width)*float64(rendition.Height)/float64(probe.Height)/2) * 2)
		if width < 2 {
			width = 2
		}
		metadata = append(metadata, videos.Rendition{
			Label: rendition.Label,
			BitrateKbps: rendition.BitrateKbps,
			Width: width,
			Height: rendition.Height,
		})
	}
	duration := int(math.Round(probe.Duration))
	if duration < 1 {
		duration = 1
	}
	if err := w.repository.MarkReady(ctx, job.ID, dashKey, thumbnailKey, duration, metadata); err != nil {
		w.deleteObjects(ctx, keys)
		return fmt.Errorf("save completed DASH metadata: %w", err)
	}
	return nil
}

func (w *Worker) downloadSource(ctx context.Context, job videos.ProcessingJob, destination string) error {
	object, err := w.storage.Get(ctx, job.OriginalKey)
	if err != nil {
		return fmt.Errorf("read original from object storage: %w", err)
	}
	defer object.Body.Close()

	file, err := os.OpenFile(destination, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return fmt.Errorf("create source file: %w", err)
	}
	copied, copyErr := io.Copy(file, object.Body)
	closeErr := file.Close()
	if copyErr != nil {
		return fmt.Errorf("download original: %w", copyErr)
	}
	if closeErr != nil {
		return fmt.Errorf("close source file: %w", closeErr)
	}
	if copied != job.OriginalSize {
		return fmt.Errorf("source size mismatch: database records %d bytes, downloaded %d", job.OriginalSize, copied)
	}
	return nil
}

type probeResult struct {
	Format struct {
		Duration string `json:"duration"`
	} `json:"format"`
	Streams []struct {
		CodecType string `json:"codec_type"`
		Width     int    `json:"width"`
		Height    int    `json:"height"`
	} `json:"streams"`
}

type sourceInfo struct {
	Width, Height int
	Duration      float64
	HasAudio      bool
}

func (w *Worker) probe(ctx context.Context, sourcePath string) (sourceInfo, error) {
	command := exec.CommandContext(ctx, w.ffprobePath,
		"-v", "error",
		"-show_entries", "format=duration:stream=codec_type,width,height",
		"-of", "json", sourcePath,
	)
	output, err := command.CombinedOutput()
	if err != nil {
		return sourceInfo{}, fmt.Errorf("inspect MP4 with ffprobe: %w", commandError(err, command, string(output)))
	}
	var result probeResult
	if err := json.Unmarshal(output, &result); err != nil {
		return sourceInfo{}, fmt.Errorf("decode ffprobe output: %w", err)
	}
	duration, err := strconv.ParseFloat(result.Format.Duration, 64)
	if err != nil || duration <= 0 || math.IsInf(duration, 0) || math.IsNaN(duration) {
		return sourceInfo{}, errors.New("video has an invalid or missing duration")
	}
	info := sourceInfo{Duration: duration}
	for _, stream := range result.Streams {
		switch stream.CodecType {
		case "video":
			if info.Width == 0 && stream.Width > 0 && stream.Height > 0 {
				info.Width, info.Height = stream.Width, stream.Height
			}
		case "audio":
			info.HasAudio = true
		}
	}
	if info.Width == 0 || info.Height == 0 {
		return sourceInfo{}, errors.New("MP4 does not contain a video stream")
	}
	return info, nil
}

func (w *Worker) transcodeToDirectory(ctx context.Context, sourcePath, outputDir string, hasAudio bool) error {
	filter := "[0:v:0]split=3[v360src][v480src][v720src];" +
		"[v360src]scale=-2:360[v360];" +
		"[v480src]scale=-2:480[v480];" +
		"[v720src]scale=-2:720[v720]"
	args := []string{"-hide_banner", "-loglevel", "error", "-y", "-i", sourcePath, "-filter_complex", filter,
		"-map", "[v360]", "-map", "[v480]", "-map", "[v720]"}
	adaptationSets := "id=0,streams=v"
	if hasAudio {
		args = append(args, "-map", "0:a:0", "-c:a", "aac", "-b:a", "128k")
		adaptationSets += " id=1,streams=a"
	}
	args = append(args,
		"-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
		"-b:v:0", "800k", "-b:v:1", "1400k", "-b:v:2", "2800k",
		"-g", "48", "-keyint_min", "48", "-sc_threshold", "0",
		"-force_key_frames", "expr:gte(t,n_forced*4)",
		"-f", "dash", "-seg_duration", "4", "-use_template", "1", "-use_timeline", "1",
		"-init_seg_name", "init-stream$RepresentationID$.m4s",
		"-media_seg_name", "chunk-stream$RepresentationID$-$Number%05d$.m4s",
		"-adaptation_sets", adaptationSets,
		filepath.Join(outputDir, "manifest.mpd"),
	)
	command := exec.CommandContext(ctx, w.ffmpegPath, args...)
	if output, err := command.CombinedOutput(); err != nil {
		return fmt.Errorf("transcode MP4 with ffmpeg: %w", commandError(err, command, string(output)))
	}
	return nil
}

func (w *Worker) makeThumbnail(ctx context.Context, sourcePath, destination string) error {
	command := exec.CommandContext(ctx, w.ffmpegPath,
		"-hide_banner", "-loglevel", "error", "-y", "-ss", "0", "-i", sourcePath,
		"-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "2", destination,
	)
	if output, err := command.CombinedOutput(); err != nil {
		return fmt.Errorf("generate thumbnail with ffmpeg: %w", commandError(err, command, string(output)))
	}
	return nil
}

func (w *Worker) uploadOutputs(ctx context.Context, videoID, dashDir, thumbnailPath string) ([]string, error) {
	entries, err := os.ReadDir(dashDir)
	if err != nil {
		return nil, fmt.Errorf("read DASH output: %w", err)
	}
	keys := make([]string, 0, len(entries)+1)
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := filepath.Base(entry.Name())
		if name != entry.Name() || strings.ContainsAny(name, "\\/\x00") {
			return keys, fmt.Errorf("ffmpeg produced an unsafe output name")
		}
		contentType := outputContentType(name)
		key := fmt.Sprintf("videos/%s/dash/%s", videoID, name)
		if err := w.uploadFile(ctx, key, filepath.Join(dashDir, name), contentType); err != nil {
			return keys, err
		}
		keys = append(keys, key)
	}
	mpdKey := fmt.Sprintf("videos/%s/dash/manifest.mpd", videoID)
	if !contains(keys, mpdKey) {
		return keys, errors.New("ffmpeg did not create a DASH manifest")
	}
	thumbnailKey := fmt.Sprintf("videos/%s/thumbnail.jpg", videoID)
	if err := w.uploadFile(ctx, thumbnailKey, thumbnailPath, "image/jpeg"); err != nil {
		return keys, err
	}
	return keys, nil
}

func (w *Worker) uploadFile(ctx context.Context, key, filePath, contentType string) error {
	file, err := os.Open(filePath)
	if err != nil {
		return fmt.Errorf("open generated asset: %w", err)
	}
	info, err := file.Stat()
	if err != nil {
		_ = file.Close()
		return fmt.Errorf("stat generated asset: %w", err)
	}
	putErr := w.storage.Put(ctx, key, file, info.Size(), contentType)
	closeErr := file.Close()
	if putErr != nil {
		return fmt.Errorf("store generated asset %s: %w", key, putErr)
	}
	if closeErr != nil {
		return fmt.Errorf("close generated asset %s: %w", key, closeErr)
	}
	return nil
}

func (w *Worker) deleteObjects(_ context.Context, keys []string) {
	cleanupCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	for _, key := range keys {
		if err := w.storage.Delete(cleanupCtx, key); err != nil {
			slog.Warn("remove incomplete processing output", "key", key, "error", err)
		}
	}
}

func outputContentType(name string) string {
	switch filepath.Ext(name) {
	case ".mpd":
		return "application/dash+xml"
	case ".m4s":
		return "video/iso.segment"
	case ".mp4":
		return "video/mp4"
	default:
		return mime.TypeByExtension(filepath.Ext(name))
	}
}

func commandError(err error, command *exec.Cmd, output ...string) error {
	message := strings.TrimSpace(strings.Join(output, "\n"))
	if message == "" {
		return fmt.Errorf("%s: %w", command.Path, err)
	}
	return fmt.Errorf("%s: %w: %s", command.Path, err, limitError(message, 2000))
}

func limitError(message string, limit int) string {
	message = strings.ToValidUTF8(message, "�")
	runes := []rune(message)
	if len(runes) <= limit {
		return message
	}
	return string(runes[:limit])
}

func contains(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}

func wait(ctx context.Context, duration time.Duration) bool {
	timer := time.NewTimer(duration)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
