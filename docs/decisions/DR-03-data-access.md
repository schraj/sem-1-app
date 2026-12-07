# DR-03: Data access and schema migrations

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: a.

## Decision

The server talks to PostgreSQL with the `pg` driver through hand-written, parameterised SQL kept in one module per kind of record. The schema changes through plain `.sql` migration files applied by node-pg-migrate.

## Summary

- **Chosen:** `pg` with one pool; about twenty parameterised queries in four repository modules (accounts, seminars, signups, settings); one transaction helper; `.sql` migrations an administrator can read (Q-15).
- **Kept from legacy where an administrator can see it:** no foreign keys, so removing a seminar or account leaves its bookings (S-04.02.02, S-04.03.11); titles sorted byte-wise (S-02.01.02); empty description, time and room allowed.
- **Costs:** row types are hand-written and held by an integration test per query. A seminar date that is not a real date is refused by the database (a regression with a recommendation, #138).
- **Rejected:** (b) Kysely puts a builder layer over about twenty queries, with its schema types hand-written (the same work as hand-written row types) and migrations in TypeScript rather than SQL an administrator reads (the alternative as written used optional code generation; Kysely does not need it); (c) Prisma still needs raw SQL and proposes dropping hand-added indexes; (d) Drizzle's migrator silently skips out-of-order migrations.
- **Revisit if** the queries outgrow four modules.

## Read first in the briefing

§1 "Things in the system" and "Life of each record"; §2 Walkthrough C (administrator).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-03 alternative a: As legacy, hand-written SQL with `pg` and plain `.sql` migrations run by node-pg-migrate

#### What it is
- **Data access:** the `pg` driver (node-postgres) with one `pg.Pool` per server process. Every query is a hand-written,
  parameterised SQL string (`$1, $2`; never string concatenation) in one module per record kind
  (`server/src/db/accounts.ts`, `seminars.ts`, `bookings.ts`, `settings.ts`). Each function declares its own TypeScript
  row type and maps rows to domain objects; routes never hold SQL. A small `withTransaction(fn)` helper (`BEGIN` /
  `COMMIT` / `ROLLBACK` on one pooled client) is the only transaction mechanism. This is how legacy works (PDO with
  prepared statements, SQL in the pages), minus SQL in the pages.
- **Type parsers set once at start:** `date` (OID 1082) returned as the string `YYYY-MM-DD`, not a JS `Date`;
  `timestamptz` as `Date`; `bigint` ids kept as `integer`/`serial` so they arrive as numbers.
- **Schema:** PostgreSQL tables `accounts`, `seminars`, `bookings`, `settings` (legacy's four, same meaning), plus
  whatever the session/limiter decisions need. Rules legacy checks in code become constraints where they protect data:
  a partial unique index `bookings(seminar_id, account_id) WHERE cancelled_at IS NULL` (QR-09); `capacity` default 20
  (S-04.02.01); `seminar_date date` (a real date; see risks); foreign keys from bookings to seminars and accounts.
- **Migrations:** node-pg-migrate with `--migration-file-language sql`: files `migrations/<timestamp>_<name>.sql`
  with `-- Up Migration` / `-- Down Migration` sections, applied in order, each in its own transaction, recorded in
  the `pgmigrations` table, serialised by an advisory lock. Run by `npm run migrate` (locally, in CI before tests, and
  before the server starts); the server never alters the schema itself.
- **Reference data** (QR-19): a separate SQL migration inserts the five settings only. Sample people/seminars/bookings
  are a test-data script (`npm run seed:test`, plain SQL) never run by migrations.
- **Capacity race** (QR-10): booking runs in one transaction: `SELECT ... FROM seminars WHERE id = $1 FOR UPDATE`,
  count active bookings, insert; the row lock serialises bookings per seminar and keeps legacy's "count <= capacity"
  rule exactly. A unique-violation (23505) on the partial index maps to legacy's "already booked" message.

#### How it meets the requirements
- QR-03, QR-04, S-04.02.07: bookings keep name copy, dietary note, `created_at`, `cancelled_at`; there is no `DELETE`.
- QR-09 / S-03.01.12 / B-10: held by the partial unique index, not by timing. QR-10 / B-09 rule kept, race closed by
  the row lock. Both testable with concurrent integration tests against real PostgreSQL.
- QR-05, QR-21: pool connection errors are one error class mapped to the "Database not available" page; health runs
  `SELECT 1`.
- QR-19, Q-14: reference data and test data are separate scripts by construction.
- S-04.02.01-07, Q-15 (administration by database): plain tables and plain SQL keep the README's "change it in the
  database" story readable for an administrator; settings read per request (S-04.02.04) is one query.
- QR-01, S-03.01.05/06: dates as `date` strings avoid driver time-zone shifts; zone arithmetic stays in the app.
- Q-13 (cancel token): an extra column and index in one migration whichever way it is answered.
- Strains: S-04.02.01's "nothing checks the values" (text dates compared as text) cannot be kept with a `date` column;
  that is a deliberate change of storage, to be listed if observable.

#### Costs
- **Build:** low. About 15-20 queries in total; no generator, no schema DSL. Row types written by hand.
- **Run:** one dependency (`pg`) at runtime; node-pg-migrate is a dev/ops dependency. No code generation step.
- **Test:** repository functions get integration tests against a PostgreSQL service container in CI (seconds to start;
  migrations apply in well under a second). No mocking layer. Same container in local Docker.
- **Learn:** a newcomer needs SQL and the `pg` API, both conventional; migrations are readable SQL files. Convention to
  teach: SQL only in `server/src/db/`, always parameters, always `withTransaction` for multi-statement writes.

#### Risks and early signals
- **Row types drift from the schema** (no compile-time check of SQL): a renamed column compiles but fails at run time.
  Signal: repository integration tests fail; require each repository function to have one. A lint rule forbidding
  `pool.query` outside `server/src/db/` keeps SQL in one place.
- **Forgotten transaction or lock** on a new write path. Signal: the concurrent QR-09/QR-10 tests; review checklist.
- **Driver type surprises** (`date` as local-midnight `Date`, `bigint` as string). Signal: unit test at a UTC/London
  boundary (QR-01) fails; parsers set in one place.
- **SQL injection by concatenation.** Signal: lint rule rejecting template literals with interpolation passed to
  `query`.
- **Down migrations untested.** Signal: CI runs up, down, up on an empty database.

#### Cost of reversing it later
Moderate-low. All SQL sits in four small repository modules behind typed functions, so moving to a query builder or
ORM rewrites those modules and their tests only; routes and domain rules do not change. Existing `.sql` migrations
stay valid history (a new tool can baseline from the current schema). Switching migration tools means importing the
`pgmigrations` record or baselining once.

### DR-03 alternative b: Kysely (typed SQL query builder) with Kysely's own migrator

#### What it is
- **Query layer:** `kysely` with its built-in `PostgresDialect` over `pg` (node-postgres) and one `pg.Pool` per process.
  Queries are written in a builder that mirrors SQL (`selectFrom('bookings').where(...)`), typed against one
  `Database` interface (tables `accounts`, `seminars`, `bookings`, `settings`). No entities, no identity map, no lazy
  loading: each query is visible as the SQL it produces (`.compile()` shows it). Raw SQL fragments use Kysely's `sql`
  template tag (parameterised), never string concatenation.
- **Types:** `kysely-codegen` generates the `Database` interface from a migrated local database into one committed file
  (`server/src/db/schema.generated.ts`); CI re-generates it after migrating and fails on any diff, so the types can
  not drift from the schema.
- **Migrations:** Kysely's `Migrator` with `FileMigrationProvider`; one TypeScript file per migration
  (`server/migrations/0001_initial.ts`, ...), each exporting `up` (and `down`), named so they sort in order. Applied
  migrations are recorded in `kysely_migration`; concurrent runs are serialised by `kysely_migration_lock` (Postgres
  advisory lock). Run by `kysely-ctl` (`npm run db:migrate`) locally, in CI before tests, and explicitly by an
  operator; the server does not migrate itself on start.
- **Where data lives:** PostgreSQL only (Docker locally, a `services: postgres` container in CI). Sessions, if stored
  server-side, share the same pool (e.g. `connect-pg-simple` takes a `pg.Pool`).
- **Reference data (QR-19, Q-14):** the five settings rows come from a separate plain TS script (`db:reference`) using
  the same Kysely instance; sample people/seminars/bookings come from a separate `db:test-data` script. Kysely has no
  seeding feature, so both are ordinary scripts, idempotent (`insert ... on conflict do nothing`).
- **Code layout:** all queries live in a few repository modules (`accounts.ts`, `seminars.ts`, `bookings.ts`,
  `settings.ts`); routes never build queries.

#### How it meets the requirements
- **QR-09 / B-10 (one active place per person):** a partial unique index `bookings(seminar_id, account_id) WHERE
  cancelled_at IS NULL`, created in a migration (`createIndex(...).unique().where(...)`); the insert catches the
  unique-violation (`23505`) and answers as legacy's "already booked" path.
- **QR-10 / B-09 (capacity + 1, atomically):** `db.transaction().execute(trx => ...)` locks the seminar row with
  `.forUpdate()`, counts active bookings, inserts; the legacy "at most capacity" comparison is kept as written.
- **QR-03, QR-04:** `cancelled_at` timestamp column, `update` only, no delete in any repository; booking keeps
  `name` copy, `dietary`, `created_at`, `cancelled_at`. QR-02 cut is done in code (characters), column `varchar(200)`.
- **QR-01, S-04.01.x:** seminar date as `date`, start time as `text` (free text as legacy), instants as `timestamptz`;
  `pg` type parsers set once so `date` comes back as a string, not a JS `Date` shifted by the server zone.
- **QR-05, QR-21:** health and the "Database not available" page use `sql\`select 1\`.execute(db)` and the pool's
  connection error; one place maps it.
- **QR-22:** password hash column; hashing itself is outside this decision.
- **S-04.02.01..07, Q-15 (administration by database):** plain tables with readable column names and SQL constraints
  (`not null`, `capacity default 20`, `date` type) so an administrator's `INSERT` works as the README describes; the
  schema is visible as SQL in the migration files. Strain: legacy accepts any text as a date (S-04.02.01), Postgres
  `date` rejects it; that is a stricter database, not a page difference.
- **S-04.02.03 (duplicate emails allowed in legacy):** whether to add a unique index on lower(email) is a schema
  choice the migration makes explicit; either answer is one line.
- **Parity setup:** the test-only route (QR-16) inserts through the same repository functions.

#### Costs
- **Build:** small. Four tables, about 15-25 queries, one initial migration. No model classes to write.
- **Run:** one dependency pair (`kysely`, `pg`) at runtime; `kysely-ctl` and `kysely-codegen` are dev-only. No
  query engine binary, no generation step at start-up. Pool size set in configuration.
- **Test:** integration tests against a real Postgres (Docker locally, CI service container, ~5 s to start); each test
  file migrates a fresh schema or truncates tables. Concurrency tests (QR-09, QR-10) run real parallel transactions.
  CI adds a migrate step (seconds) and the codegen diff check (seconds).
- **Learn:** a newcomer who knows SQL reads the queries directly; the builder's API is SQL-shaped and documented at
  kysely.dev. Typed errors appear at compile time when a column is misnamed. The migrator has few concepts (up, down,
  run to latest).

#### Risks and early signs
- **Kysely is pre-1.0** (0.27/0.28 series); a minor release can break APIs. Early sign: Renovate/npm update PR fails
  typecheck. Mitigation: pin the minor version.
- **Migrator does not checksum applied migrations;** editing an applied file goes unnoticed. Early sign: codegen diff
  check fails in CI against a database migrated from scratch. Mitigation: a lint/CI rule that applied migration files
  are never modified (compare against `main`).
- **Complex types slow the editor/compiler** on very deep queries; unlikely at this size. Sign: tsc time grows.
- **Raw `sql` fragments escape type checks.** Sign: review finds `sql` outside the index/health code; keep a lint rule
  or review convention limiting it.
- **`down` migrations untested.** Sign: none until needed; either test them in CI or declare forward-only.

#### Cost of reversing it later
- **Queries:** confined to the repository modules, so a different data-access library rewrites those files (a day at
  this size) and nothing above them.
- **Schema:** the database itself is plain PostgreSQL with no library-specific columns; only `kysely_migration` and
  `kysely_migration_lock` belong to the tool. Another migrator would need a baseline migration equal to the current
  schema and a one-time step marking it applied; migration files written with Kysely's schema builder would be
  converted to SQL (`.compile()` prints it).
- **Types:** the generated interface is replaced by whatever the new tool generates.

### DR-03 alternative c: Prisma (schema file, generated client, Prisma Migrate)

#### What it is
- **Schema:** one `prisma/schema.prisma` in the server package declares four models, `Account`, `Seminar`, `Booking`,
  `Setting`, mapped with `@@map`/`@map` to snake_case PostgreSQL tables and columns (`accounts`, `seminars`, `signups`
  or `bookings`, `settings`; `failed_logins`, `seminar_date`, `cancelled_at`, ...) so an administrator working in
  `psql` (S-04.02.01-07, Q-15) sees plain names. Types pinned with native attributes: `@db.Date` for the seminar date,
  `@db.Timestamptz` for `created_at`/`cancelled_at`/`last_failed_at`, `@db.VarChar(200)` for the dietary note, `Text`
  for free-text start time; `capacity Int @default(20)` (S-04.02.01).
- **Client:** `@prisma/client` generated by `prisma generate`, using the current TypeScript query compiler with the
  `@prisma/adapter-pg` driver adapter (node-postgres underneath; no separate Rust engine binary). One `PrismaClient`
  per server process, created in one module; route handlers call a small repository layer, never the client directly.
- **Migrations:** Prisma Migrate. `prisma migrate dev` creates timestamped SQL files under `prisma/migrations/`
  (committed, never edited once applied); `prisma migrate deploy` applies them at start-up of a local run, in CI and in
  the test set-up. Each migration is plain SQL a reviewer can read.
- **What Prisma's schema cannot say** is written as raw SQL appended to a migration: the `CHECK (capacity >= 0)` and any
  partial index. To keep `migrate dev` from proposing to drop such objects, the design keeps them few and documents
  each in the schema file as a comment; the concurrency rules (below) do not depend on them.
- **Concurrency (QR-09, QR-10):** booking runs in `prisma.$transaction(async tx => ...)` that first takes
  `SELECT ... FROM seminars WHERE id = $1 FOR UPDATE` through `tx.$queryRaw` (tagged template, parameterised), then
  counts active bookings and the member's own active booking, then inserts. All bookings of one seminar are serialised
  on that row lock; the rule (capacity + 1, one active place per member) is applied once, in one function.
- **Scripts:** `prisma/reference-data.ts` (the five settings only, idempotent upserts; QR-19, Q-14) and
  `prisma/test-data.ts` (the sample people, seminars and bookings of S-04.03.09, dates relative to today in the site
  zone), both run with `tsx`. The test-only routes (QR-16) use the same repository layer.

#### How it meets the requirements
- **S-04.02.01-07, S-04.02.04:** tables stay hand-editable; settings are read per request with one `findMany`.
- **QR-03, QR-04:** `Booking` has `cancelledAt` nullable and no delete path; the client has `delete`, so "no delete" is
  held by a lint rule forbidding `.delete(`/`.deleteMany(` on `booking` outside test-data, plus an integration test.
- **QR-09, QR-10, S-03.01.12, B-10:** row lock inside an interactive transaction, as above. Strain: Prisma's own API has
  no `FOR UPDATE`; it needs one raw query, which is a second way of talking to the database (kept to that one place).
- **QR-01, S-03.01.05/06:** strain. Prisma returns `@db.Date` as a JS `Date` at UTC midnight; code must treat it as a
  calendar date and never pass it through local-time methods. "Today" is computed in the site zone in application code
  and passed as a `YYYY-MM-DD` value; a unit test covers instants where the UTC and London dates differ.
- **QR-02:** column `VarChar(200)` counts characters in PostgreSQL; the cut itself is in application code.
- **QR-05, QR-21:** connection failures surface as `PrismaClientInitializationError` / known error codes (`P1001`);
  one error mapper turns them into the legacy text. Health runs `SELECT 1` with a short timeout.
- **QR-22:** the password column holds a hash; nothing Prisma-specific.
- **QR-08:** Prisma's query logging is left off (it would print parameters such as tokens and dietary notes); a test
  greps the log.

#### Costs
- **Build:** low for the four models and CRUD; the booking transaction and the date handling need care. About a day
  including scripts, error mapping and integration-test set-up.
- **Run:** Node only; `@prisma/client` plus the pg adapter. Connection pool from node-postgres.
- **Test / CI:** `prisma generate` (seconds) before type-check and build in every job; `migrate deploy` against a
  PostgreSQL service container in integration and E2E jobs (a few seconds). `migrate dev` locally needs a shadow
  database (created automatically on the local Docker PostgreSQL). Generated client is not committed, so a forgotten
  `generate` gives type errors; a `postinstall` script runs it.
- **Learn:** Prisma is widely known and well documented; the schema file is the one place to read the data model. A
  newcomer must also learn: the generated client must be regenerated after a schema change; the two raw-SQL places
  (row lock, raw constraints); and that dates come back as UTC-midnight `Date`s.

#### Risks and early signals
- **Drift between schema and hand-added SQL** (`migrate dev` proposing to drop a check or index): shows up the first time
  a second migration is generated; a CI step running `prisma migrate diff --from-migrations --to-schema-datamodel
  --exit-code` against a shadow database catches it on every pull request.
- **Date off by one day** around midnight London/UTC: shows in the QR-01 unit tests and the list integration test at a
  forced clock.
- **Prisma major-version churn** (configuration file, generator and adapter changes between majors): pin exact versions;
  a Renovate/Dependabot pull request failing CI is the signal.
- **Hidden extra queries or transaction time-outs** (interactive transaction default timeout 5 s) under the concurrency
  test: shows in the QR-09/QR-10 integration tests run with many parallel requests.
- **Error text from Prisma leaking to a page** (S-04.01.09 debug switch): the error mapper's tests cover it.

#### Cost of reversing it later
Moderate. The SQL migrations are plain PostgreSQL and the tables are conventional, so the database itself survives a
change of tool unchanged (a new tool would baseline from the current schema). What must be rewritten: the repository
layer (every query, roughly the four models' operations and the booking transaction), the two data scripts, the
test-only routes' data set-up, the error mapper (Prisma error classes and codes), and the CI steps for `generate` and
`migrate`. Because routes reach the database only through the repository layer, nothing above it changes.

### DR-03 alternative d: Drizzle ORM with drizzle-kit migrations

#### What it is
- **Schema in TypeScript.** One file `server/src/db/schema.ts` declares the four tables (`accounts`, `seminars`, `bookings`, `settings`) with `pgTable` from `drizzle-orm/pg-core`. The row types the server code uses come from that file (`typeof bookings.$inferSelect`), so there is one source of truth for column names and types.
- **Queries** are written with Drizzle's SQL-shaped builder (`db.select().from(seminars).where(...)`, `db.insert(bookings).values(...)`) over the `pg` (node-postgres) driver and its `Pool`. Where the builder has no word for something, the same code uses the `sql` template tag (parameterised, not string-joined). All queries live in one data module per feature (sign-in, list, booking, cancel, settings); routes never build queries.
- **Migrations.** `drizzle-kit generate` diffs `schema.ts` against the last snapshot and writes a plain SQL file to `server/drizzle/NNNN_name.sql`, committed and reviewed like code. Hand-written SQL that Drizzle cannot express (for example a column collation) goes into a custom migration (`drizzle-kit generate --custom`). They are applied by a small `npm run db:migrate` script that calls `migrate()` from `drizzle-orm/node-postgres/migrator`, which records applied files in `drizzle.__drizzle_migrations`. The server does not migrate on start; local runs, CI and tests run the script first.
- **Data scripts.** `db:reference` inserts the five settings only (QR-19); `db:sample` loads the test data (accounts with hashed passwords, seminars dated relative to today, bookings) and is never run by `db:reference`. Both use the same Drizzle schema.
- Data lives only in PostgreSQL (local Docker container, a CI service container). Versions of `drizzle-orm` and `drizzle-kit` pinned exactly.

#### How it meets the requirements
- **QR-09** (one active place per member per seminar): a partial unique index `uniqueIndex().on(bookings.accountId, bookings.seminarId).where(sql\`cancelled_at is null\`)`, generated into the migration; the insert catches the unique violation and shows "You already have a place on this seminar." (S-03.01.08). No second mail is sent because the insert fails before the mail.
- **QR-10** (capacity + 1 at most, atomically): the booking runs in `db.transaction()`, locks the seminar row with `.for('update')`, counts active bookings, inserts. The legacy rule (accept while active <= capacity, B-09) is kept in one function.
- **QR-03 / QR-04** (bookings kept, what is stored): `cancelled_at timestamptz` set by an update; no delete query exists in the data modules. Name copied at booking time.
- **QR-01** (one site time zone): `date` columns in Drizzle's `mode: 'string'` so a seminar date stays `YYYY-MM-DD` and is never shifted by a JS `Date`; instants are `timestamptz`; "today" is computed in the site zone and passed as a string parameter.
- **S-02.01.02** (same-day order by title, byte order): `orderBy(seminars.seminarDate, sql\`${seminars.title} collate "C"\`)`, or the collation set on the column in a custom migration.
- **S-04.02.04** (settings read on every request): one `select` from `settings` per request; no cache.
- **S-04.02.01..07, Q-15** (administration in the database): the tables are ordinary PostgreSQL tables with readable names; the migration files are plain SQL an administrator can read; the README gives `psql` commands. Strain: PostgreSQL's `date` type rejects a malformed date that legacy would store as text (S-04.02.01 criterion 4): an administrator-side difference to list.
- **QR-05 / QR-21**: a failed pool connection surfaces as an error the request handler maps to "Database not available. Please try again later."; health runs `db.execute(sql\`select 1\`)`.
- **QR-16**: test-only setup routes insert through the same data modules. **QR-19**: separate reference and sample scripts. **QR-22**: storage of the hash is just a text column.
- **Q-14**: `db:reference` is the answer to "a live copy without sample people".

#### Costs
- **Build:** small. Four tables, about fifteen queries; schema file and first migration in an hour or two. Drizzle needs no code generation step for the client (unlike some ORMs), so no generated client to keep in sync.
- **Run:** one runtime dependency (`drizzle-orm`) plus `pg`; no query engine binary, no extra process. Migration is a separate step before start.
- **Test / CI:** integration tests need a real PostgreSQL (service container, ~10 s start); each test file runs `migrate()` on a fresh schema or truncates tables. A CI step runs `drizzle-kit generate` and fails if it produces a new file (schema and migrations out of step) — seconds. No extra minutes on the legacy job.
- **Learn:** a newcomer who knows SQL reads Drizzle queries almost directly; the builder is close to SQL. They must learn the generate-then-migrate loop, that `schema.ts` and `drizzle/` must change together, and the snapshot files under `drizzle/meta/` (generated; never hand-edited).

#### Risks and what shows each early
- **drizzle-kit is younger and changes between versions** (snapshot format, CLI flags). Early sign: a version bump that makes `generate` want to rewrite old migrations. Mitigation: exact pins; upgrade in its own pull request.
- **Features drizzle-kit does not model** (collation, some partial-index details) may be dropped or diffed wrongly. Early sign: the drift check in CI proposes a migration nobody asked for. Mitigation: put these in custom SQL migrations and test them (integration tests of QR-09 and the list order).
- **Migration and snapshot conflicts** when two branches add migrations at once. Early sign: two `NNNN_` files with the same number on `main`. Mitigation: one work item at a time touches the schema; CI drift check.
- **Date/time handling** if someone uses `mode: 'date'`. Early sign: unit tests of QR-01 at instants where UTC and London dates differ.
- **Unique-violation detection** depends on the `pg` error code `23505`; a wrong mapping would show the cut-off error page. Early sign: the QR-09 concurrency test.

#### Cost of reversing it later
Moderate and contained. The migration history is plain SQL and stays valid: another tool could adopt the existing files (or one baseline dump) and ignore `drizzle.__drizzle_migrations`. The query code is confined to the per-feature data modules (about fifteen functions) and `schema.ts`; routes, pages, specs and drivers do not change. Rewriting those modules in raw `pg` or another library is a day or so, held by the existing integration tests. The row types would move from `$inferSelect` to hand-written or generated types.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-03 attack: data access and schema migrations

Read: `brief.md`; `alts/DR-03-a..d.md`; in the app repository `requirements/requirements.md` (S-02.01.x, S-03.01.x,
S-04.02.x, S-04.03.x, Q-13..Q-15, B-09/B-10) and `docs/quality-requirements.md` (QR-01..QR-24). No legacy source.

#### Findings that hit every alternative

1. **Administrator inserts with a malformed date** (S-04.02.01 crit. 4, Q-15, defects rule). All four store the seminar
   date as `date`; PostgreSQL rejects what legacy stores and then hides or misplaces. a, b and d list it as a strain;
   c does not mention it. It is not a floor item and does not lose data, so under the defects rule it is a
   regression to list with a recommendation, not an allowed difference. **serious** (c: unrecognised).
2. **Removing a seminar or an account** (S-04.02.02 crit. 3, S-04.02.03, S-04.03.11). Legacy leaves the bookings behind
   when a seminar is deleted, and their cancel links then answer "could not be found". a names foreign keys from bookings
   to seminars and accounts. b, c (Prisma relations create FKs by default) and d (if `.references()` is used) almost
   certainly do too. With an FK and no `ON DELETE` rule, the administrator's `DELETE FROM seminars` fails, so the
   observable behaviour changes. None counts this. **serious**: either drop the FK or list a difference.
3. **Same-day order by byte value** (S-02.01.02 crit. 2-3, Q-08). Only d addresses collation (`collate "C"`). a, b and c
   order with the database default. The official `postgres` image defaults to `en_US.utf8`, which puts lower case
   beside upper case and sorts accents near their base letter, so the parity spec for the list diverges. In a and b this
   is a one-word fix that nobody planned. In c, Prisma's `orderBy` has no collation option, so the list query needs a
   *second* raw SQL place. That contradicts c's "kept to that one place" claim and the "same problem one way" rule.
   **serious** for a/b/c.
4. **Duplicate check before capacity check** (S-03.01.08 crit. 3, QR-09). a, b and d lock, count and insert, and rely on
   the partial unique index (23505) for the duplicate. A member who already has a place on a full seminar then gets
   "Sorry, this seminar is full." instead of "You already have a place on this seminar." because the capacity
   refusal comes first. An explicit duplicate query inside the lock is needed, which none of the three describes. c does
   it right: it counts the member's own active booking. **serious** for a/b/d, since as written they fail a criterion.
5. **"First row found" for duplicate emails** (S-04.02.03 crit. 4). PostgreSQL has no stable row order without
   `ORDER BY`. None says the sign-in lookup orders by id. b offers to add a unique index on `lower(email)`, which would
   make an administrator's insert of a duplicate fail, an unlisted change to S-04.02.03. **minor**.
6. **Empty description, time and room** (S-04.02.01 crit. 3). None states nullability. A `NOT NULL` column, which is
   Prisma's default for a non-`?` field and the usual habit, breaks an administrator's insert that omits these fields.
   **minor** (c most exposed).
7. **Sample-data numbering** (S-04.03.09 crit. 4: seminars 1-8, bookings 1-12 after each reset). Serial sequences keep
   counting unless the test-data script uses `TRUNCATE ... RESTART IDENTITY`. None mentions it. **minor**.

#### a: hand-written SQL with `pg` and node-pg-migrate
- Wrong claim: "each [migration] in its own transaction". node-pg-migrate's default is one transaction for the whole run
  (`singleTransaction` true); per-migration needs the flag changed. Harmless here. **minor**.
- QR-19 / S-04.03.08 / Q-14: putting the five settings in a *migration* means they can never be re-applied. An
  administrator who deletes a row cannot restore it by re-running, and the QR-19 test becomes "migrate and count",
  so a separate reference-data script, as QR-19 words it, does not exist. **minor**.
- No compile-time check between SQL and row types. The mitigation it names (one integration test per repository function)
  is real work, but cheap at about 20 queries. **minor**.
- Findings 2, 3 and 4 above; a is the only alternative that states the FK outright. **serious**.

#### b: Kysely and its migrator
- Wrong claim: "Kysely has no seeding feature". `kysely-ctl` has `seed make` / `seed run`. Plain scripts are still a
  valid choice. **minor**.
- The codegen diff check needs a migrated PostgreSQL in the job that type-checks. That makes the "cheap first" lint and
  backend job (CI cost rule 4) depend on a database service, or adds a separate job. Not costed. **minor**.
- Migration files in TypeScript with the schema builder: an administrator (Q-15) reads TS, not SQL. The claim "the
  schema is visible as SQL in the migration files" holds only if every migration uses raw `sql`. **minor**.
- No checksum on applied migrations: acknowledged; the mitigation is an extra CI rule. **minor**.
- Findings 3 and 4 above; finding 5 (proposed email index). **serious**.

#### c: Prisma with Prisma Migrate
- QR-09 is held only by the row lock; there is no unique index, because "the concurrency rules do not depend on
  them". The database does not protect the rule. Any write path that forgets the raw `FOR UPDATE`, or an
  administrator's insert, can create a second active place, and QR-09's test proves only the one path. **serious**.
- Hand-added SQL objects (partial index, CHECK) not in `schema.prisma`: `migrate dev` proposes dropping them in the next
  migration. This is acknowledged, but it is a permanent trap for every newcomer, and the drift check it proposes
  (`migrate diff --from-migrations ... --shadow-database-url`) needs a shadow database in CI too. The flags have changed
  between Prisma majors. **serious**.
- QR-05 / QR-21 error mapping: with a driver adapter (`@prisma/adapter-pg`), connection failures surface as
  adapter/driver errors, not reliably as `PrismaClientInitializationError`/`P1001` as claimed. Needs checking in a
  spike before the "Database not available" mapping is designed. **serious** (claim unverified).
- QR-10 / QR-09 under load: interactive transactions default to `maxWait` 2 s and `timeout` 5 s. Serialising on one row
  lock with many parallel requests can hit `maxWait` and turn a legitimate booking into an error page (QR-07),
  something legacy never does for a merely busy seminar. Acknowledged only as a "signal". **serious**.
- QR-01: `@db.Date` comes back as UTC-midnight `Date`. The rule "never use local-time methods" is held by discipline
  alone. **serious**, because any `toLocaleDateString` in the S-02.01.03 formatting shifts the date for a server in a zone
  west of UTC.
- Three ways to reach the database (client API, `$queryRaw` lock, raw order for finding 3), plus `generate` in every CI
  job and a shadow database: the largest learning and CI surface of the four (economy rule). **minor**.
- Finding 1 is not recognised in c at all.

#### d: Drizzle ORM and drizzle-kit
- Migrator behaviour not counted: `drizzle-orm`'s `migrate()` applies only files whose timestamp is later than the last
  applied one. A migration from a branch created earlier and merged later is **silently skipped** on any database that
  already has a newer one, such as a developer's local database or a kept CI cache. Fresh CI databases hide it. The
  "two `NNNN_` files" signal it names does not catch this. **serious**.
- `migrate()` takes no lock, so concurrent runs are not serialised. Nothing is deployed and nothing runs migrations in
  parallel, so **minor**.
- Collation on a column cannot be declared in `pgTable`. It goes into a custom migration that the snapshot does not
  know about. The drift check then cannot see whether it is still present, so the byte order (S-02.01.02) is held
  only by the list's parity and integration tests. The alternative says this; **minor**.
- `mode: 'string'` for `date` is correct (QR-01). `.for('update')` and partial `uniqueIndex().where()` exist as claimed.
- Finding 4 above. **serious**.

#### Worst finding per alternative
- a: locks, counts and inserts with the duplicate caught only by the index, so a member already booked on a full seminar
  gets "full" (S-03.01.08), and its declared FKs block legacy's seminar deletion (S-04.02.02); serious.
- b: same duplicate-before-capacity ordering failure (S-03.01.08) and database-default collation breaks the byte order of
  the list (S-02.01.02); serious.
- c: QR-09 is held by application discipline only (no unique index), with raw SQL needed in at least two places and
  migrate-dev proposing to drop hand-added objects; serious.
- d: drizzle's migrator silently skips an out-of-order migration from a later-merged branch, and the duplicate check comes
  after the capacity check (S-03.01.08); serious.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Malformed dates by an administrator (S-04.02.01): accepted.** A `date` column refuses what legacy stored and
  misplaced. This is listed in `docs/differences.md` as a regression with the recommendation to keep it (it protects the
  list order and the closing rule); it goes to the owner decisions.
- **Foreign keys block legacy's deletions (S-04.02.02, S-04.03.11): adopted.** No foreign keys from bookings to seminars or
  accounts. The pages already treat a missing seminar or account as legacy does.
- **Byte-order of titles (S-02.01.02): adopted.** The list orders by `title COLLATE "C"`.
- **Duplicate before capacity (S-03.01.08): adopted.** An explicit duplicate query runs under the lock before the count
  (DR-06); the unique index is a second line, not the check.
- **First row for duplicate emails (S-04.02.03): adopted.** The sign-in lookup orders by id.
- **Nullability: adopted.** Description, start time and room are `text NOT NULL DEFAULT ''`, so an insert that omits them
  works. Showing an empty value is what legacy shows.
- **Sample-data numbering (S-04.03.09): adopted.** The test-data script truncates with `RESTART IDENTITY`.
- **node-pg-migrate transaction claim: corrected.** The run uses one transaction for all pending migrations (the tool's
  default); nothing depends on it.
- **Reference data as a migration: rejected.** Reference data is a separate idempotent script (QR-19), not a migration.
- **Operator's design review (PR #141): corrected.** The reason given for rejecting Kysely said it "adds a codegen step". Kysely does not need one: its schema types can be written by hand, and the alternative used `kysely-codegen` only as an option. The rejection now rests on the extra builder layer and the TypeScript migrations. The decision is kept, as the operator agreed.

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141, before approval): the reason for rejecting Kysely corrected: it does not need a code-generation step ("Kysely doesn't require a codegen step: you can write the schema type by hand."); the decision is kept.
- After approval: status line updated to record the operator's approval.
