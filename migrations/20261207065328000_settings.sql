-- Up Migration
-- The site settings (DR-08): one row per setting, changed by SQL, read on every request.
CREATE TABLE settings (
  name text PRIMARY KEY,
  value text NOT NULL DEFAULT ''
);

-- Down Migration
DROP TABLE settings;
