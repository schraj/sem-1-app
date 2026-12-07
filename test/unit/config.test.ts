import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "../../server/config/config.server";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  SESSION_SECRET: "x".repeat(32),
  SITE_URL: "https://seminars.example.org/",
  SMTP_HOST: "mail.example.org",
};

describe("configuration", () => {
  it("[A15] refuses to start without the session secret, the database or the site address", () => {
    for (const name of ["SESSION_SECRET", "DATABASE_URL", "SITE_URL"] as const) {
      const env: Record<string, string | undefined> = { ...valid, [name]: undefined };
      expect(() => readConfig(env), name).toThrow(ConfigError);
    }
  });

  it("[A15] refuses a session secret shorter than DR-05 requires", () => {
    expect(() => readConfig({ ...valid, SESSION_SECRET: "x".repeat(31) })).toThrow(/at least 32/);
  });

  it("[A15] [A4] refuses a proxy setting that would trust any forwarded address", () => {
    expect(() => readConfig({ ...valid, TRUST_PROXY: "true" })).toThrow(ConfigError);
    expect(readConfig({ ...valid, TRUST_PROXY: "1" }).trustProxy).toBe(1);
  });

  it("[A15] [A16] defaults to the safe values", () => {
    const c = readConfig(valid);
    expect(c.smtp.requireTls).toBe(true);
    expect(c.testRoutes).toBe(false);
    expect(c.allowSampleData).toBe(false);
    expect(c.trustProxy).toBe(false);
    expect(c.debug).toBe(false);
  });

  it("[A16] switches the test-only routes on only for exactly `on`", () => {
    for (const v of ["ON", "true", "1", "yes", " on"]) expect(readConfig({ ...valid, TEST_ROUTES: v }).testRoutes, v).toBe(false);
    expect(readConfig({ ...valid, TEST_ROUTES: "on" }).testRoutes).toBe(true);
  });
});
