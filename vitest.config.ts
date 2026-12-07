import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests of the Express layer (server/app.ts) never reach React Router; its build is a stub there.
    alias: { "virtual:react-router/server-build": fileURLToPath(new URL("./test/support/server-build.stub.ts", import.meta.url)) },
  },
  test: { include: ["test/**/*.test.ts"], environment: "node", pool: "forks" },
});
