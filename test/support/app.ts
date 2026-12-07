// The whole application (Express hosting React Router, server/app.ts) for integration tests of pages, loaded through
// Vite as the development server loads it, against a fresh database. Its modules are Vite's own copies, so a test that
// changes the clock or closes the pool does it through `load()`, never through a direct import.
import type express from "express";
import { createServer, type ViteDevServer } from "vite";
import { freshDb, testEnv, type TestDb } from "./db";

export interface TestApp {
  app: express.Express;
  db: TestDb;
  /** A module as the application sees it (the same instance its pages use). */
  load<T>(path: string): Promise<T>;
  close(): Promise<void>;
}

export async function startApp(extraEnv: Record<string, string> = {}): Promise<TestApp> {
  const db = await freshDb();
  Object.assign(process.env, testEnv(db.url), extraEnv);
  const vite: ViteDevServer = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, logLevel: "error", appType: "custom" });
  const load = <T>(path: string) => vite.ssrLoadModule(path) as Promise<T>;
  const { createApp } = await load<typeof import("../../server/app")>("./server/app.ts");
  return {
    app: createApp(),
    db,
    load,
    async close() {
      const pool = await load<typeof import("../../server/db/pool.server")>("./server/db/pool.server.ts");
      await pool.closeDb();
      await vite.close();
      await db.drop();
    },
  };
}
