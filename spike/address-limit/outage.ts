// Run: node outage.ts  (while it runs, `docker stop <id>` the spike database, then `docker start <id>`)
import pg from 'pg';
import { RateLimiterRes } from 'rate-limiter-flexible';
import { makeLimiter } from './app.ts';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:39432/postgres', connectionTimeoutMillis: 2000 });
const withHandler = process.argv[2] !== 'nohandler';
if (withHandler) pool.on('error', (e) => console.log(`pool 'error' event (idle client): ${(e as any).code} ${e.message}`));
const lim = makeLimiter(pool);
for (let i = 0; i < 25; i++) {
  try { const r = await lim.consume('outage-' + i % 2); console.log(i, 'ok', r.consumedPoints); }
  catch (e) { console.log(i, e instanceof RateLimiterRes ? 'LIMIT RateLimiterRes' : `STORE ERROR ${(e as any)?.constructor?.name} code=${(e as any)?.code} ${(e as Error)?.message}`); }
  await new Promise((r) => setTimeout(r, 1000));
}
await pool.end();
