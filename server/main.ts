// Starts the application. Production serves the build (build/server/index.js exports the app); development runs the
// same app through Vite, with live reload.
import { fileURLToPath } from "node:url";
import express from "express";
import { config } from "./config/config.server";
import { startupMessages } from "./config/startup.server";
import { relayWarningAtStart } from "./mail/relayHealth.server";

const cfg = config();
const messages = startupMessages(cfg);
const announce = () => {
  for (const line of messages.info) console.log(line);
  for (const line of messages.warnings) console.warn(line);
};

if (cfg.production) {
  const build = new URL("../build/", import.meta.url);
  const { createApp } = (await import(new URL("server/index.js", build).href)) as typeof import("./app");
  const app = createApp({ staticDir: fileURLToPath(new URL("client/", build)) });
  app.listen(cfg.port, announce);
} else {
  const HMR_PORT = 24678;
  const vite = await import("vite");
  const server = await vite.createServer({ server: { middlewareMode: true, hmr: { port: HMR_PORT } } });
  const host = express();
  host.use(server.middlewares);
  // One app per loaded version of server/app.ts: a code change reloads the module and builds a new app.
  const apps = new WeakMap<object, express.Express>();
  host.use(async (req, res, next) => {
    try {
      const mod = (await server.ssrLoadModule("./server/app.ts")) as typeof import("./app");
      let app = apps.get(mod);
      if (!app) apps.set(mod, (app = mod.createApp({ devServerConnect: `ws://localhost:${HMR_PORT}` })));
      app(req, res, next);
    } catch (err) {
      next(err);
    }
  });
  host.listen(cfg.port, announce);
}

// A24: say at start when the relay offers authentication and no credentials are configured.
void relayWarningAtStart(cfg.smtp).then((warning) => warning && console.warn(warning));
