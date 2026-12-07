-- Table for rate-limiter-flexible's RateLimiterPostgres (used with tableCreated: true).
-- Column ORDER matters: the library inserts with positional `INSERT INTO t VALUES ($1, $2, $3)`
-- (key, points, expire), and upserts with `ON CONFLICT(key)`, so key must be unique.
CREATE TABLE IF NOT EXISTS sign_in_failures (
  key    varchar(255) PRIMARY KEY,      -- '<keyPrefix>:<key>', e.g. 'signin:::1'
  points integer      NOT NULL DEFAULT 0,
  expire bigint                         -- epoch milliseconds; NULL = never expires
);
CREATE INDEX IF NOT EXISTS sign_in_failures_expire_idx ON sign_in_failures (expire);
