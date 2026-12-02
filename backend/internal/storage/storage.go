package storage

import (
	"context"
	"io"
)

// Storage reads and writes objects using slash-delimited object keys.
type Storage interface {
	Put(ctx context.Context, key string, body io.Reader, size int64, contentType string) error
	Get(ctx context.Context, key string) (Object, error)
	Delete(ctx context.Context, key string) error
}

// Object contains a stream and metadata for a stored object; callers must close Body.
type Object struct {
	Body        io.ReadCloser
	ContentType string
	Size        int64
}
