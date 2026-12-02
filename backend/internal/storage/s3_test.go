package storage

import (
	"errors"
	"testing"
)

func TestValidateObjectKey(t *testing.T) {
	tests := []struct {
		name    string
		key     string
		wantErr bool
	}{
		{name: "nested key", key: "dash/video/manifest.mpd"},
		{name: "key with spaces", key: "originals/my video.mp4"},
		{name: "empty", key: "", wantErr: true},
		{name: "absolute", key: "/originals/video.mp4", wantErr: true},
		{name: "parent segment", key: "../secret", wantErr: true},
		{name: "parent in path", key: "dash/../secret", wantErr: true},
		{name: "backslash", key: `dash\\video.mp4`, wantErr: true},
		{name: "repeated separator", key: "dash//video.mp4", wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			err := validateObjectKey(test.key)
			if test.wantErr && !errors.Is(err, ErrInvalidObjectKey) {
				t.Fatalf("validateObjectKey(%q) error = %v, want ErrInvalidObjectKey", test.key, err)
			}
			if !test.wantErr && err != nil {
				t.Fatalf("validateObjectKey(%q) error = %v", test.key, err)
			}
		})
	}
}
