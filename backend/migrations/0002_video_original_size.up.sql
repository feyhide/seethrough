ALTER TABLE videos
    ADD COLUMN original_size_bytes bigint NOT NULL DEFAULT 0
        CHECK (original_size_bytes >= 0);
