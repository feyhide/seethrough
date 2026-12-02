package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path"
	"strings"

	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"

	"seethrough/backend/internal/config"
)

// ErrInvalidObjectKey indicates a key is not a safe slash-delimited object path.
var ErrInvalidObjectKey = errors.New("invalid object key")

type s3API interface {
	PutObject(context.Context, *s3.PutObjectInput, ...func(*s3.Options)) (*s3.PutObjectOutput, error)
	GetObject(context.Context, *s3.GetObjectInput, ...func(*s3.Options)) (*s3.GetObjectOutput, error)
	DeleteObject(context.Context, *s3.DeleteObjectInput, ...func(*s3.Options)) (*s3.DeleteObjectOutput, error)
}

// S3Store stores objects in an S3-compatible bucket.
type S3Store struct {
	client s3API
	bucket string
}

// NewS3 creates an S3-compatible store for AWS S3 or MinIO.
func NewS3(ctx context.Context, cfg config.S3) (*S3Store, error) {
	if cfg.Bucket == "" {
		return nil, fmt.Errorf("S3_BUCKET must be set")
	}
	if (cfg.AccessKeyID == "") != (cfg.SecretAccessKey == "") {
		return nil, fmt.Errorf("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must either both be set or both be empty")
	}
	if cfg.Region == "" {
		cfg.Region = "us-east-1"
	}
	loadOptions := []func(*awsconfig.LoadOptions) error{awsconfig.WithRegion(cfg.Region)}
	if cfg.AccessKeyID != "" {
		provider := credentials.NewStaticCredentialsProvider(cfg.AccessKeyID, cfg.SecretAccessKey, "")
		loadOptions = append(loadOptions, awsconfig.WithCredentialsProvider(provider))
	}
	sdkConfig, err := awsconfig.LoadDefaultConfig(ctx, loadOptions...)
	if err != nil {
		return nil, fmt.Errorf("load S3 config: %w", err)
	}
	client := s3.NewFromConfig(sdkConfig, func(options *s3.Options) {
		if cfg.Endpoint != "" {
			options.BaseEndpoint = &cfg.Endpoint
		}
		options.UsePathStyle = cfg.UsePathStyle
	})
	return &S3Store{client: client, bucket: cfg.Bucket}, nil
}

// Put writes a stream to the configured bucket with its content type.
func (s *S3Store) Put(ctx context.Context, key string, body io.Reader, size int64, contentType string) error {
	if err := validateObjectKey(key); err != nil {
		return err
	}
	if size < 0 || body == nil || strings.TrimSpace(contentType) == "" {
		return fmt.Errorf("put object: size, body, and content type are required")
	}
	contentType = strings.TrimSpace(contentType)
	_, err := s.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:        &s.bucket,
		Key:           &key,
		Body:          body,
		ContentLength: &size,
		ContentType:   &contentType,
	})
	if err != nil {
		return fmt.Errorf("put object %q: %w", key, err)
	}
	return nil
}

// Get opens an object stream and returns its stored content type and size.
func (s *S3Store) Get(ctx context.Context, key string) (Object, error) {
	if err := validateObjectKey(key); err != nil {
		return Object{}, err
	}
	result, err := s.client.GetObject(ctx, &s3.GetObjectInput{Bucket: &s.bucket, Key: &key})
	if err != nil {
		return Object{}, fmt.Errorf("get object %q: %w", key, err)
	}
	contentType := ""
	if result.ContentType != nil {
		contentType = *result.ContentType
	}
	size := int64(0)
	if result.ContentLength != nil {
		size = *result.ContentLength
	}
	return Object{Body: result.Body, ContentType: contentType, Size: size}, nil
}

// Delete removes an object from the configured bucket.
func (s *S3Store) Delete(ctx context.Context, key string) error {
	if err := validateObjectKey(key); err != nil {
		return err
	}
	if _, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: &s.bucket, Key: &key}); err != nil {
		return fmt.Errorf("delete object %q: %w", key, err)
	}
	return nil
}

func validateObjectKey(key string) error {
	if key == "" || strings.ContainsRune(key, '\\') || strings.ContainsRune(key, '\x00') || path.IsAbs(key) || path.Clean(key) != key {
		return ErrInvalidObjectKey
	}
	for _, segment := range strings.Split(key, "/") {
		if segment == "." || segment == ".." {
			return ErrInvalidObjectKey
		}
	}
	return nil
}
