-- Add view count to videos table
ALTER TABLE videos ADD COLUMN view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0);

-- Create likes table
CREATE TABLE likes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    video_id uuid NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, video_id)
);

CREATE INDEX likes_user_id_idx ON likes (user_id);
CREATE INDEX likes_video_id_idx ON likes (video_id);

-- Create subscriptions table
CREATE TABLE subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subscriber_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    creator_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (subscriber_id, creator_id),
    CHECK (subscriber_id != creator_id)
);

CREATE INDEX subscriptions_subscriber_id_idx ON subscriptions (subscriber_id);
CREATE INDEX subscriptions_creator_id_idx ON subscriptions (creator_id);

-- Add subscriber count to users table
ALTER TABLE users ADD COLUMN subscriber_count integer NOT NULL DEFAULT 0 CHECK (subscriber_count >= 0);
