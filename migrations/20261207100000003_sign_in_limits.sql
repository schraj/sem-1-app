-- Up Migration
-- Failed sign-ins per client address (DR-10), in the columns rate-limiter-flexible's RateLimiterPostgres reads and
-- writes with tableCreated: true (spike S2); created here, not by the library.
CREATE TABLE sign_in_limits (
  key varchar(255) PRIMARY KEY,
  points integer NOT NULL DEFAULT 0,
  expire bigint
);

-- Down Migration
DROP TABLE sign_in_limits;
