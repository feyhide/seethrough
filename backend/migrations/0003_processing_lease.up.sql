ALTER TABLE videos
    ADD COLUMN processing_started_at timestamptz;

CREATE INDEX videos_processing_queue_idx
    ON videos (created_at ASC)
    WHERE status = 'processing';
