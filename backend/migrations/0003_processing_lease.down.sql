DROP INDEX IF EXISTS videos_processing_queue_idx;

ALTER TABLE videos
    DROP COLUMN processing_started_at;
