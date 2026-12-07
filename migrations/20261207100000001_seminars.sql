-- Up Migration
-- The seminars, added by an administrator with SQL (S-04.02.01). The date is a real date (#138); the start time is
-- free text shown as stored.
CREATE TABLE seminars (
  id serial PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  seminar_date date NOT NULL,
  start_time text NOT NULL DEFAULT '',
  room text NOT NULL DEFAULT '',
  capacity integer NOT NULL DEFAULT 20
);

-- Down Migration
DROP TABLE seminars;
