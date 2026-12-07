#!/bin/sh
# Creates the walkthroughs' own accounts and seminars on a copy of the NEW application, as an administrator would
# (README, "Administration"): SQL for the rows, then `npm run set-password` for each account. The same data as
# docs/briefing/walkthrough-data-legacy.sh creates on legacy; everything starts with "sem-1-walk".
# Idempotent: rows that already exist are left alone; the passwords are set again.
#
# Run from the root of the repository, after `npm run migrate` and, on a test copy, `npm run sample-data` (the
# walkthrough also uses legacy's sample seminars, as the legacy walkthrough does after a reset):
#
#   WALK_PASSWORD=<choose one> sh docs/briefing/walkthrough-data-new.sh
#
# DATABASE_URL is taken from the environment, else from .env. The password is not stored in this repository.
set -eu
: "${WALK_PASSWORD:?set WALK_PASSWORD}"

node --env-file-if-exists=.env --input-type=module -e '
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
// Dates are worked out in the site time zone (Europe/London), as the application does.
const today = "(now() AT TIME ZONE '"'"'Europe/London'"'"')::date";
for (const [email, name] of [
  ["sem-1-walk-member@example.org", "sem-1-walk Alex Moreno"],
  ["sem-1-walk-colleague@example.org", "sem-1-walk Sam Lee"],
]) {
  await c.query(
    `INSERT INTO accounts (email, password_hash, name, department)
     SELECT $1::text, $3::text, $2::text, $4::text WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE email = $1::text)`,
    [email, name, "-", "Walkthrough"]);
}
// title, days from today, time, room, capacity, description
for (const [title, days, time, room, capacity, description] of [
  ["sem-1-walk Writing for the Web", 10, "10:00", "Walkthrough Room A", 12, "Plain words for web pages.\nBring a page you look after."],
  ["sem-1-walk Small Group Coaching", 12, "14:00", "Walkthrough Room B", 1, ""],
]) {
  await c.query(
    `INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
     SELECT $1::text, ${today} + $2::int, $3::text, $4::text, $5::int, $6::text
     WHERE NOT EXISTS (SELECT 1 FROM seminars WHERE title = $1::text)`,
    [title, days, time, room, capacity, description]);
}
// The colleague already holds the one place on the small seminar, so the list shows it as Full. The cancel token is
// random and its link is never used in the walkthroughs, so only a hash of random bytes is stored.
await c.query(
  `INSERT INTO signups (seminar_id, account_id, name, dietary, cancel_token_hash, created_at)
   SELECT s.id, a.id, a.name, $3::text, sha256(convert_to(gen_random_uuid()::text, '"'"'UTF8'"'"')), now()
   FROM seminars s, accounts a WHERE s.title = $1::text AND a.email = $2::text
     AND NOT EXISTS (SELECT 1 FROM signups g WHERE g.seminar_id = s.id AND g.account_id = a.id)`,
  ["sem-1-walk Small Group Coaching", "sem-1-walk-colleague@example.org", "sem-1-walk no fish"]);
await c.end();
'

for email in sem-1-walk-member@example.org sem-1-walk-colleague@example.org; do
  printf '%s\n' "$WALK_PASSWORD" | npm run --silent set-password -- "$email"
done
echo "walkthrough data present"
