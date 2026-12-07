import crypto from "node:crypto";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import { createRequestHandler } from "@react-router/express";
import { RouterContextProvider, type ServerBuild } from "react-router";
import type * as Ctx from "./app/context";

declare module "express-session" {
  interface SessionData { userId: number; visits: number }
}

const PORT = Number(process.env.PORT ?? 39540);
const DEV = process.env.DEV === "1";
const HMR_PORT = 39547; // Vite dev only; its default 24678 is outside the allowed range
const NO_SCRIPTS = process.env.NO_SCRIPTS === "1"; // render without <Scripts/>: no client JS at all
const SLASH_REDIRECT = process.env.SLASH_REDIRECT === "1"; // 308 to the collapsed path instead of rewriting
const CSP_NO_INLINE = process.env.CSP_NO_INLINE === "1"; // script-src 'self' only, no nonce

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:spike@localhost:39532/postgres" });
await db.query(`create table if not exists seminars (id int primary key, title text not null, places int not null);
  create table if not exists bookings (id serial primary key, seminar_id int not null, name text not null, ref text not null);
  insert into seminars values (1, 'Intro to SQL', 10), (2, 'Advanced Pottery', 5) on conflict do nothing;`);

const app = express();
app.disable("x-powered-by");

// 1. security headers (and the per-request nonce)
app.use((req, res, next) => {
  const nonce = crypto.randomBytes(16).toString("base64");
  res.locals.cspNonce = nonce;
  const scriptSrc = CSP_NO_INLINE ? "'self'" : `'self' 'nonce-${nonce}'`;
  res.setHeader("Content-Security-Policy",
    `default-src 'self'; script-src ${scriptSrc}; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'${DEV ? `; connect-src 'self' ws://localhost:${HMR_PORT}` : ""}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
});

// 2. collapse repeated slashes. The RR adapter builds its URL from req.originalUrl, so rewrite both.
app.use((req, res, next) => {
  const fix = (u: string) => { const i = u.indexOf("?"); const p = i < 0 ? u : u.slice(0, i); return p.replace(/\/{2,}/g, "/") + (i < 0 ? "" : u.slice(i)); };
  if (SLASH_REDIRECT && fix(req.originalUrl) !== req.originalUrl) return res.redirect(308, fix(req.originalUrl));
  req.url = fix(req.url);
  req.originalUrl = fix(req.originalUrl);
  next();
});

// 3. session on PostgreSQL
const PgStore = connectPgSimple(session);
app.use(session({
  store: new PgStore({ pool: db, createTableIfMissing: true }),
  name: "sid",
  secret: "spike-only-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax" },
}));

let build: () => Promise<ServerBuild>;
if (DEV) {
  const vite = await import("vite");
  const server = await vite.createServer({ server: { middlewareMode: true, hmr: { port: HMR_PORT } } });
  app.use(server.middlewares);
  build = () => server.ssrLoadModule("virtual:react-router/server-build") as Promise<ServerBuild>;
} else {
  const dir = process.env.BUILD_DIR ?? "build";
  app.use("/assets", express.static(`${dir}/client/assets`, { immutable: true, maxAge: "1y" }));
  app.use(express.static(`${dir}/client`, { maxAge: "1h" }));
  const mod = await import(`./${dir}/server/index.js`);
  build = async () => mod as unknown as ServerBuild;
}

// The context keys must be the SAME objects the built app uses: take them from the build (entry.server re-exports them),
// not from a second copy of app/context.ts imported here.
const { sessionContext, dbContext, renderContext } = (await build()).entry.module as unknown as typeof Ctx;

// 4. React Router last. The body is NOT parsed by Express: RR reads the raw stream.
app.all("/{*splat}", createRequestHandler({
  build,
  getLoadContext: (req, res) => new RouterContextProvider(new Map<any, unknown>([
    [dbContext, db],
    [renderContext, { cspNonce: res.locals.cspNonce as string, noScripts: NO_SCRIPTS }],
    [sessionContext, {
      userId: () => req.session?.userId,
      id: () => req.session?.id,
      noteVisit: () => { req.session.visits = (req.session.visits ?? 0) + 1; },
      // closures over req: after regenerate()/destroy() req.session is a new object / undefined
      signIn: (userId: number) => new Promise<void>((ok, ko) => req.session.regenerate((err) => {
        if (err) return ko(err);
        req.session.userId = userId;
        ok();
      })),
      signOut: () => new Promise<void>((ok, ko) => req.session.destroy((err) => {
        if (err) return ko(err);
        res.clearCookie("sid");
        ok();
      })),
    }],
  ])),
}));

app.listen(PORT, () => console.log(`listening on ${PORT} dev=${DEV} noScripts=${NO_SCRIPTS} cspNoInline=${CSP_NO_INLINE} slashRedirect=${SLASH_REDIRECT}`));
