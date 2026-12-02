package storage

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"io"
	"os"
	"path"
	"strings"
	"testing"
	"time"

	"seethrough/backend/internal/config"
)

func TestS3PutAndGet(t *testing.T) {
	if os.Getenv("SEETHROUGH_STORAGE_TESTS") != "true" {
		t.Skip("set SEETHROUGH_STORAGE_TESTS=true to run against MinIO or S3")
	}
	cfg, err := config.LoadS3()
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	store, err := NewS3(ctx, cfg)
	if err != nil {
		t.Fatalf("create S3 store: %v", err)
	}

	randomID := make([]byte, 16)
	if _, err := rand.Read(randomID); err != nil {
		t.Fatalf("generate object key: %v", err)
	}
	key := path.Join("originals", ".storage-test-"+hex.EncodeToString(randomID))
	defer func() {
		cleanupCtx, cancelCleanup := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancelCleanup()
		if err := store.Delete(cleanupCtx, key); err != nil {
			t.Errorf("delete test object: %v", err)
		}
	}()

	want := "storage integration test"
	if err := store.Put(ctx, key, strings.NewReader(want), int64(len(want)), "text/plain"); err != nil {
		t.Fatalf("put test object: %v", err)
	}
	got, err := store.Get(ctx, key)
	if err != nil {
		t.Fatalf("get test object: %v", err)
	}
	defer got.Body.Close()
	data, err := io.ReadAll(got.Body)
	if err != nil {
		t.Fatalf("read test object: %v", err)
	}
	if string(data) != want || got.ContentType != "text/plain" || got.Size != int64(len(want)) {
		t.Fatalf("got body=%q contentType=%q size=%d", data, got.ContentType, got.Size)
	}
}
