-- Remove social features
ALTER TABLE users DROP COLUMN subscriber_count;
DROP TABLE subscriptions;
DROP TABLE likes;
ALTER TABLE videos DROP COLUMN view_count;
