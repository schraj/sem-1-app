-- Up Migration
-- The bookings. Never deleted by the application: cancelling sets cancelled_at (A12). No foreign keys, so an
-- administrator's removal of a seminar or an account leaves its bookings, as in legacy (DR-03). Only the hash of the
-- cancel token is stored (DR-01).
CREATE TABLE signups (
  id serial PRIMARY KEY,
  seminar_id integer NOT NULL,
  account_id integer NOT NULL,
  name text NOT NULL,
  dietary text NOT NULL DEFAULT '',
  cancel_token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL,
  cancelled_at timestamptz
);
-- A9: at most one active booking per member and seminar, whatever the timing.
CREATE UNIQUE INDEX signups_one_active_idx ON signups (seminar_id, account_id) WHERE cancelled_at IS NULL;
CREATE INDEX signups_seminar_idx ON signups (seminar_id);

-- Down Migration
DROP TABLE signups;
