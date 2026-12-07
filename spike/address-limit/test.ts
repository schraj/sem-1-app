import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { RateLimiterPostgres, RateLimiterRes } from 'rate-limiter-flexible';
import { makeApp, makeLimiter, MAX_FAILURES } from './app.ts';

const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:39432/postgres';
const pool = new pg.Pool({ connectionString: DATABASE_URL });

type Resp = { status: number; body: string };
function request(host: string, port: number, path: string, opts: { method?: string; body?: string; localAddress?: string } = {}): Promise<Resp> {
  return new Promise((resolve, reject) => {
    const r = http.request({ host, port, path, method: opts.method ?? 'GET', localAddress: opts.localAddress, agent: false, timeout: 2000,
      headers: opts.body ? { 'content-type': 'application/x-www-form-urlencoded' } : {} }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('data', (c) => (b += c)); res.on('end', () => resolve({ status: res.statusCode!, body: b }));
    });
    r.on('timeout', () => r.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }))); r.on('error', reject); if (opts.body) r.write(opts.body); r.end();
  });
}
function listen(app: http.RequestListener, host: string): Promise<http.Server> {
  return new Promise((resolve, reject) => { const s = http.createServer(app); s.once('error', reject); s.listen(0, host, () => resolve(s)); });
}
const port = (s: http.Server) => (s.address() as AddressInfo).port;
async function tryReq(host: string, p: number, localAddress?: string) {
  try { return (await request(host, p, '/ip', { localAddress })).body; } catch (e) { return `ERROR ${(e as NodeJS.ErrnoException).code ?? e}`; }
}

before(async () => {
  await pool.query('DROP TABLE IF EXISTS sign_in_failures');
  await pool.query(readFileSync(new URL('./migration.sql', import.meta.url), 'utf8'));
});
after(async () => { await pool.end(); });

test('1. req.ip for client addresses without proxy headers', async (t) => {
  const app = makeApp(pool);
  // (a) one dual-stack listener on '::'
  let dual: http.Server | null = null;
  try { dual = await listen(app, '::'); } catch (e) { t.diagnostic(`listen('::') failed: ${(e as Error).message}`); }
  if (dual) {
    const v4 = await tryReq('127.0.0.1', port(dual));
    const v6 = await tryReq('::1', port(dual));
    const v4b = await tryReq('127.0.0.2', port(dual));
    const v4src2 = await tryReq('127.0.0.1', port(dual), '127.0.0.2');
    t.diagnostic(`dual-stack '::' -> via 127.0.0.1: ${v4} | via ::1: ${v6} | to 127.0.0.2: ${v4b} | 127.0.0.1 from local 127.0.0.2: ${v4src2}`);
    dual.close();
  }
  // (b) IPv4-only listener on 0.0.0.0, using a second loopback source address
  const v4only = await listen(app, '0.0.0.0');
  const a = await tryReq('127.0.0.1', port(v4only));
  const b = await tryReq('127.0.0.1', port(v4only), '127.0.0.2');
  t.diagnostic(`'0.0.0.0' -> default source: ${a} | source 127.0.0.2: ${b}`);
  v4only.close();
});

test('2. limiter works with the migration table: consume, get, block', async () => {
  const lim = makeLimiter(pool);
  const key = 'direct-test';
  assert.equal(await lim.get(key), null);
  const r1 = await lim.consume(key);
  assert.equal(r1.consumedPoints, 1);
  assert.equal(r1.remainingPoints, MAX_FAILURES - 1);
  await lim.consume(key, MAX_FAILURES - 1);
  await assert.rejects(lim.consume(key), (e) => e instanceof RateLimiterRes && e.remainingPoints === 0);
  const g = await lim.get(key);
  assert.ok(g && g.consumedPoints > MAX_FAILURES);
  await lim.block('blocked-key', 60);
  const gb = await lim.get('blocked-key');
  assert.ok(gb && gb.msBeforeNext > 55_000 && gb.remainingPoints === 0);
  const rows = await pool.query("SELECT key, points, expire FROM sign_in_failures WHERE key LIKE 'signin:direct-test'");
  assert.equal(rows.rows[0].key, 'signin:direct-test');
  assert.equal(typeof rows.rows[0].expire, 'string'); // bigint comes back as string from pg; the library copes
});

test('3. outage: consume/get reject with a plain Error, not RateLimiterRes', async (t) => {
  const dead = new pg.Pool({ connectionString: 'postgres://postgres:spike@127.0.0.1:39399/postgres', connectionTimeoutMillis: 1000 });
  dead.on('error', () => {});
  const lim = new RateLimiterPostgres({ storeClient: dead, storeType: 'pool', tableName: 'sign_in_failures', tableCreated: true, points: 3, duration: 60 });
  for (const [name, p] of [['consume', lim.consume('x')], ['get', lim.get('x')]] as const) {
    const err = await p.then(() => assert.fail('should reject'), (e) => e);
    t.diagnostic(`${name} rejected with ${err?.constructor?.name}: code=${err?.code} message=${err?.message}`);
    assert.ok(err instanceof Error);
    assert.ok(!(err instanceof RateLimiterRes));
  }
  // and through the route: 503 instead of 401/429
  const s = await listen(makeApp(dead), '127.0.0.1');
  const r = await request('127.0.0.1', port(s), '/login', { method: 'POST', body: 'email=a@example.org&password=wrong' });
  t.diagnostic(`route with dead store -> ${r.status} ${r.body}`);
  assert.equal(r.status, 503);
  s.close(); await dead.end();
});

test('4. one address is refused after N failures; a second address is not; successes consume nothing', async (t) => {
  await pool.query('DELETE FROM sign_in_failures');
  const app = makeApp(pool);
  // Pick two client addresses that work on this host (see test 1).
  let server: http.Server; let A: { host: string; localAddress?: string }; let B: { host: string; localAddress?: string };
  try {
    if (process.env.ADDR_MODE === 'v4alias') throw new Error('forced v4alias');
    server = await listen(app, '::');
    A = { host: '127.0.0.1' }; B = { host: '::1' };
    if ((await tryReq(B.host, port(server))).startsWith('ERROR')) throw new Error('no ::1');
  } catch {
    server = await listen(app, '0.0.0.0');
    A = { host: '127.0.0.1' }; B = { host: '127.0.0.1', localAddress: '127.0.0.2' };
  }
  const p = port(server);
  const ipA = await tryReq(A.host, p, A.localAddress), ipB = await tryReq(B.host, p, B.localAddress);
  t.diagnostic(`addresses used: A=${ipA} B=${ipB}`);
  assert.notEqual(ipA, ipB);
  const login = (who: typeof A, pw: string) => request(who.host, p, '/login', { method: 'POST', localAddress: who.localAddress, body: `email=a@example.org&password=${pw}` });

  // successes do not consume
  for (let i = 0; i < 5; i++) assert.equal((await login(A, 'right')).status, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM sign_in_failures')).rows[0].n, 0);

  for (let i = 0; i < MAX_FAILURES; i++) assert.equal((await login(A, 'wrong')).status, 401, `failure ${i + 1}`);
  assert.equal((await login(A, 'wrong')).status, 429);
  assert.equal((await login(A, 'right')).status, 429, 'correct password refused while blocked');
  assert.equal((await login(B, 'wrong')).status, 401);
  assert.equal((await login(B, 'right')).status, 200);
  const rows = (await pool.query('SELECT key, points, expire FROM sign_in_failures ORDER BY key')).rows;
  t.diagnostic(`rows: ${JSON.stringify(rows)}`);
  server.close();
});
