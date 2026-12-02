CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    password_hash text NOT NULL,
    display_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('viewer', 'creator')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_lower_uidx ON users (lower(email));

CREATE TABLE videos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    category text NOT NULL DEFAULT 'Uncategorized',
    status text NOT NULL DEFAULT 'uploading'
        CHECK (status IN ('uploading', 'processing', 'ready', 'failed')),
    original_key text NOT NULL,
    mpd_key text,
    thumb_key text,
    duration_s integer CHECK (duration_s IS NULL OR duration_s >= 0),
    error text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX videos_status_created_at_idx ON videos (status, created_at DESC);
CREATE INDEX videos_owner_id_idx ON videos (owner_id);

CREATE TABLE renditions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    video_id uuid NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    label text NOT NULL CHECK (label IN ('360p', '480p', '720p')),
    bitrate_kbps integer NOT NULL CHECK (bitrate_kbps > 0),
    width integer NOT NULL CHECK (width > 0),
    height integer NOT NULL CHECK (height > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (video_id, label)
);

CREATE TABLE playback_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    video_id uuid NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    user_id uuid REFERENCES users (id) ON DELETE SET NULL,
    network_profile text NOT NULL DEFAULT 'unknown',
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE TABLE playback_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES playback_sessions (id) ON DELETE CASCADE,
    t_ms bigint NOT NULL CHECK (t_ms >= 0),
    kind text NOT NULL CHECK (kind IN ('quality_change', 'stall', 'resume', 'sample')),
    quality integer CHECK (quality IS NULL OR quality >= 0),
    est_bw_kbps real CHECK (est_bw_kbps IS NULL OR est_bw_kbps >= 0),
    buffer_s real CHECK (buffer_s IS NULL OR buffer_s >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX playback_events_session_t_ms_idx ON playback_events (session_id, t_ms);

CREATE TABLE test_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario text NOT NULL,
    bandwidth_kbps integer NOT NULL CHECK (bandwidth_kbps > 0),
    delay_ms integer NOT NULL DEFAULT 0 CHECK (delay_ms >= 0),
    loss_percent numeric(5, 2) NOT NULL DEFAULT 0
        CHECK (loss_percent >= 0 AND loss_percent <= 100),
    avg_bitrate_kbps integer CHECK (avg_bitrate_kbps IS NULL OR avg_bitrate_kbps >= 0),
    switches integer NOT NULL DEFAULT 0 CHECK (switches >= 0),
    stalls integer NOT NULL DEFAULT 0 CHECK (stalls >= 0),
    session_id uuid REFERENCES playback_sessions (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
