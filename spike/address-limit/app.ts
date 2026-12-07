// Minimal "login protection" pattern: only failures consume points.
import express from 'express';
import type { Pool } from 'pg';
import { RateLimiterPostgres, RateLimiterRes } from 'rate-limiter-flexible';

export const MAX_FAILURES = 3;
export const BLOCK_SECONDS = 15 * 60;

export function makeLimiter(pool: Pool) {
  return new RateLimiterPostgres({
    storeClient: pool,
    storeType: 'pool',
    tableName: 'sign_in_failures',
    tableCreated: true,          // our migration owns the table
    keyPrefix: 'signin',
    points: MAX_FAILURES,        // failures allowed per window
    duration: 15 * 60,           // window, seconds
  });
}

export function makeApp(pool: Pool) {
  const limiter = makeLimiter(pool);
  const app = express();          // 'trust proxy' is off by default
  app.use(express.urlencoded({ extended: false }));

  app.get('/ip', (req, res) => { res.type('text').send(req.ip); });

  app.post('/login', async (req, res, next) => {
    const key = req.ip ?? 'unknown';
    try {
      // 1. Refuse before checking the password if the address is already over the limit.
      const state = await limiter.get(key);
      if (state !== null && state.consumedPoints >= MAX_FAILURES) {
        res.set('Retry-After', String(Math.ceil(state.msBeforeNext / 1000)));
        return void res.status(429).send('too many attempts');
      }
      // 2. Verify credentials (stub).
      const ok = req.body.email === 'a@example.org' && req.body.password === 'right';
      if (ok) return void res.status(200).send('signed in');   // success consumes nothing
      // 3. Failure: consume one point. Over the limit => RateLimiterRes rejection.
      try {
        const after = await limiter.consume(key);
        // Nth failure: start a fixed lockout measured from this failure, not from the first.
        if (after.remainingPoints === 0) await limiter.block(key, BLOCK_SECONDS);
      } catch (rej) {
        // Only reachable in a race (two failures in flight past the limit): still a wrong password.
        if (!(rej instanceof RateLimiterRes)) throw rej; // store error -> outage path
      }
      return void res.status(401).send('wrong email or password');
    } catch (err) {
      next(err); // store unreachable: Error, not RateLimiterRes
    }
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(503).send('service unavailable: ' + (err instanceof Error ? err.constructor.name : typeof err));
  });
  return app;
}
