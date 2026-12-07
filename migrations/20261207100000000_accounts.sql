-- Up Migration
-- Staff accounts, added and changed by an administrator with SQL (S-04.02.03). The address has no unique or case rule,
-- as legacy's; `active` is stored and never read (S-01.01.07). `password_hash` is set by `npm run set-password`.
CREATE TABLE accounts (
  id serial PRIMARY KEY,
  email text NOT NULL,
  password_hash text NOT NULL,
  name text NOT NULL,
  department text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  failed_logins integer NOT NULL DEFAULT 0,
  last_failed timestamptz,
  last_login timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Down Migration
DROP TABLE accounts;
