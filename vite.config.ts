import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

// The server build's entry is server/app.ts (the Express middleware and React Router's handler), so the server code
// and the pages share one module graph: one database pool, one set of context keys.
export default defineConfig({
  environments: { ssr: { build: { rollupOptions: { input: "./server/app.ts" } } } },
  plugins: [reactRouter()],
});
