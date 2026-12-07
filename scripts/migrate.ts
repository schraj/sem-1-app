// Applies pending migrations (migrations/*.sql) to the configured database.
import { runner } from "node-pg-migrate";
import { config } from "../server/config/config.server";

const applied = await runner({
  databaseUrl: config().databaseUrl,
  dir: "migrations",
  migrationsTable: "pgmigrations",
  direction: "up",
  count: Infinity,
  log: (msg) => console.log(msg),
});
console.log(`migrations applied: ${applied.length}`);
