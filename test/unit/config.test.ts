import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "../../server/config/config.server";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  SESSION_SECRET: "x".repeat(32),
  SITE_URL: "https://seminars.example.org/",
  SMTP_HOST: "mail.example.org",
};

describe("configuration", () => {
  it("[A15] [QR-18] refuses to start without the session secret, the database or the site address", () => {
    for (const name of ["SESSION_SECRET", "DATABASE_URL", "SITE_URL"] as const) {
      const env: Record<string, string | undefined> = { ...valid, [name]: undefined };
      expect(() => readConfig(env), name).toThrow(ConfigError);
    }
  });

  it("[A15] [QR-18] refuses a session secret shorter than DR-05 requires", () => {
    expect(() => readConfig({ ...valid, SESSION_SECRET: "x".repeat(31) })).toThrow(/at least 32/);
  });

  it("[A15] [A4] refuses a proxy setting that would trust any forwarded address", () => {
    expect(() => readConfig({ ...valid, TRUST_PROXY: "true" })).toThrow(ConfigError);
    expect(readConfig({ ...valid, TRUST_PROXY: "1" }).trustProxy).toBe(1);
  });

  it("[A15] [A4] refuses proxy ranges that would trust any forwarded address, alone or together", () => {
    for (const v of [
      "0.0.0.0/0", "::/0", "0.0.0.0/1,128.0.0.0/1", "::/1,8000::/1", "10.0.0.0/7", "2001::/31", "::ffff:0:0/96",
      "::ffff:0.0.0.0/100", "10.0.0.0/255.0.0.0", "all", "10.0.0.1,true", "10.0.0.256", "0x7f000001",
    ]) {
      expect(() => readConfig({ ...valid, TRUST_PROXY: v }), v).toThrow(ConfigError);
    }
    const all = Array.from({ length: 256 }, (_, i) => `${i}.0.0.0/8`).join(",");
    expect(() => readConfig({ ...valid, TRUST_PROXY: all }), "every /8").toThrow(ConfigError);
  });

  it("[A15] [A4] accepts a hop count, the proxies' addresses, narrow ranges and the named sets", () => {
    for (const v of ["10.0.0.1", "10.0.0.0/8", "2001:db8::/32", "::1", "loopback", "loopback, uniquelocal,linklocal", "10.0.0.1, 192.168.0.0/16", "::ffff:10.0.0.0/104"]) {
      expect(readConfig({ ...valid, TRUST_PROXY: v }).trustProxy, v).toEqual(v.split(",").map((s) => s.trim()));
    }
  });

  it("[A15] [A16] [QR-16] [QR-18] defaults to the safe values", () => {
    const c = readConfig(valid);
    expect(c.smtp.requireTls).toBe(true);
    expect(c.testRoutes).toBe(false);
    expect(c.allowSampleData).toBe(false);
    expect(c.trustProxy).toBe(false);
    expect(c.debug).toBe(false);
  });

  it("[A16] [QR-16] switches the test-only routes on only for exactly `on`", () => {
    for (const v of ["ON", "true", "1", "yes", " on"]) expect(readConfig({ ...valid, TEST_ROUTES: v }).testRoutes, v).toBe(false);
    expect(readConfig({ ...valid, TEST_ROUTES: "on" }).testRoutes).toBe(true);
  });

  it("[A15] [QR-18] the example configuration a live install copies weakens nothing", () => {
    const example = readFileSync(".env.example", "utf8");
    for (const v of ["ALLOW_SAMPLE_DATA", "TEST_ROUTES", "SMTP_REQUIRE_TLS", "SIGNIN_ADDRESS_LIMIT", "DEBUG"]) {
      expect(example, v).not.toMatch(new RegExp(`^\\s*${v}=`, "m"));
    }
  });

  it("[A28] reads the reference-data values only from their own variables", () => {
    expect(readConfig(valid).referenceSettings).toEqual({});
    expect(readConfig({ ...valid, REFERENCE_SITE_NAME: "Training", REFERENCE_TIMEZONE: "Europe/Dublin", REFERENCE_MAIL_FROM: "" }).referenceSettings)
      .toEqual({ site_name: "Training", timezone: "Europe/Dublin" });
  });

  it("[A28] refuses a reference time zone that names no zone", () => {
    expect(() => readConfig({ ...valid, REFERENCE_TIMEZONE: "Europe/Lodnon" })).toThrow(/REFERENCE_TIMEZONE must name a time zone/);
  });
});
