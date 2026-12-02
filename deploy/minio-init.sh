#!/bin/sh
set -eu

until mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"; do
  echo "Waiting for MinIO..."
  sleep 2
done

mc mb --ignore-existing "local/$MINIO_BUCKET"
mc cors set "local/$MINIO_BUCKET" /init/cors.json
mc cp /dev/null "local/$MINIO_BUCKET/dash/.keep"
mc cp /dev/null "local/$MINIO_BUCKET/thumbs/.keep"
mc anonymous set download "local/$MINIO_BUCKET/dash"
mc anonymous set download "local/$MINIO_BUCKET/thumbs"
