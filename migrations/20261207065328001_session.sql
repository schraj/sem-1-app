-- Up Migration
-- Server-side sessions (DR-05), in the columns connect-pg-simple reads and writes; created here, not by the library.
CREATE TABLE session (
  sid text PRIMARY KEY,
  sess jsonb NOT NULL,
  expire timestamptz NOT NULL
);
CREATE INDEX session_expire_idx ON session (expire);

-- Down Migration
DROP TABLE session;
