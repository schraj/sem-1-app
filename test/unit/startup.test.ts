// What the application says at start (A6, A8): the configured origin in both modes, and the warning for an https site
// address that no trusted proxy serves.
import { describe, expect, it } from "vitest";
import { readConfig } from "../../server/config/config.server";
import { startupMessages } from "../../server/config/startup.server";

const env = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  SESSION_SECRET: "x".repeat(32),
  SMTP_HOST: "mail.example.org",
};
const cfg = (extra: Record<string, string>) => readConfig({ ...env, ...extra });
const COOKIE_WARNING = /SITE_URL is https and no proxy is trusted \(TRUST_PROXY\): the session cookie may not be set/;

describe("start-up messages", () => {
  it("[A6] warns that the cookie may not be set when the site address is https and no proxy is trusted", () => {
    for (const trust of [{}, { TRUST_PROXY: "" }, { TRUST_PROXY: "0" }] as Array<Record<string, string>>) {
      const { warnings } = startupMessages(cfg({ SITE_URL: "https://seminars.example.org/", ...trust }));
      expect(warnings.join("\n"), JSON.stringify(trust)).toMatch(COOKIE_WARNING);
    }
  });

  it("[A6] gives no cookie warning for an http site address or a trusted proxy", () => {
    const cases: Array<Record<string, string>> = [
      { SITE_URL: "http://localhost:3000/" },
      { SITE_URL: "https://seminars.example.org/", TRUST_PROXY: "1" },
      { SITE_URL: "https://seminars.example.org/", TRUST_PROXY: "10.0.0.5" },
    ];
    for (const c of cases) expect(startupMessages(cfg(c)).warnings, JSON.stringify(c)).toEqual([]);
  });

  it("[A8] names the configured origin at start, in production and in development", () => {
    for (const mode of [{ NODE_ENV: "production" }, { NODE_ENV: "development" }]) {
      const { info } = startupMessages(cfg({ SITE_URL: "https://seminars.example.org/staff/", PORT: "3100", ...mode }));
      expect(info.join("\n"), mode.NODE_ENV).toContain("site address origin https://seminars.example.org");
      expect(info.join("\n"), mode.NODE_ENV).toContain("port 3100");
    }
  });
});
