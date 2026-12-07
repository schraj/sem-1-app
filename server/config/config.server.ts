// The only reader of the environment (A35). Read and validated once; the application refuses to start on an invalid
// value (A15), with a message naming the variable. Defaults are the safe values; settings that weaken a protection are
// set only by the E2E and development configurations.
import { isZoneName } from "../time/time.server";

export interface Config {
  databaseUrl: string;
  sessionSecret: string;
  siteUrl: string;
  /** The origin of the configured site address, the only origin a form submission may come from (A8). */
  siteOrigin: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    requireTls: boolean;
    user: string | undefined;
    password: string | undefined;
  };
  maxLoginAttempts: number;
  lockoutMinutes: number;
  signupCloseHour: number;
  signinAddressLimit: number;
  signinAddressWindowMinutes: number;
  signinAddressBlockMinutes: number;
  /** false, a hop count, or a list of proxy addresses (never `true`: that would trust any forwarded address). */
  trustProxy: false | number | string[];
  debug: boolean;
  testRoutes: boolean;
  port: number;
  allowSampleData: boolean;
  /** Values the reference-data script gives settings rows it creates; a row that exists is never changed (A28). */
  referenceSettings: Partial<Record<"site_name" | "contact_email" | "mail_from" | "timezone", string>>;
  production: boolean;
}

/** DR-05: the session secret is at least this long. */
export const MIN_SESSION_SECRET_LENGTH = 32;

export class ConfigError extends Error {}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const v = env[name];
  if (v === undefined || v.trim() === "") throw new ConfigError(`${name} is required`);
  return v;
}

function int(env: Env, name: string, dflt: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return dflt;
  if (!/^\d+$/.test(raw)) throw new ConfigError(`${name} must be a whole number, got "${raw}"`);
  const n = Number(raw);
  if (n < min || n > max) throw new ConfigError(`${name} must be between ${min} and ${max}, got ${n}`);
  return n;
}

function bool(env: Env, name: string, dflt: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw === "") return dflt;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new ConfigError(`${name} must be "true" or "false", got "${raw}"`);
}

function trustProxy(raw: string | undefined): false | number | string[] {
  if (raw === undefined || raw === "") return false;
  if (/^\d+$/.test(raw)) return Number(raw);
  if (raw.trim().toLowerCase() === "true") {
    throw new ConfigError("TRUST_PROXY=true would trust any forwarded address; give a hop count or the proxies' addresses");
  }
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function referenceSettings(env: Env): Config["referenceSettings"] {
  const given: Config["referenceSettings"] = {};
  const names = { site_name: "REFERENCE_SITE_NAME", contact_email: "REFERENCE_CONTACT_EMAIL", mail_from: "REFERENCE_MAIL_FROM", timezone: "REFERENCE_TIMEZONE" } as const;
  for (const [setting, variable] of Object.entries(names) as Array<[keyof typeof names, string]>) {
    const v = env[variable];
    if (v !== undefined && v !== "") given[setting] = v;
  }
  if (given.timezone !== undefined && !isZoneName(given.timezone)) {
    throw new ConfigError(`REFERENCE_TIMEZONE must name a time zone (for example Europe/London), got "${given.timezone}"`);
  }
  return given;
}

export function readConfig(env: Env): Config {
  const sessionSecret = required(env, "SESSION_SECRET");
  if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new ConfigError(`SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters`);
  }
  const siteUrl = required(env, "SITE_URL");
  let siteOrigin: string;
  try {
    const u = new URL(siteUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
    siteOrigin = u.origin;
  } catch {
    throw new ConfigError(`SITE_URL must be an http or https address, got "${siteUrl}"`);
  }
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    sessionSecret,
    siteUrl,
    siteOrigin,
    smtp: {
      host: required(env, "SMTP_HOST"),
      port: int(env, "SMTP_PORT", 587, 1, 65535),
      secure: bool(env, "SMTP_SECURE", false),
      requireTls: bool(env, "SMTP_REQUIRE_TLS", true),
      user: env.SMTP_USER || undefined,
      password: env.SMTP_PASSWORD || undefined,
    },
    maxLoginAttempts: int(env, "MAX_LOGIN_ATTEMPTS", 5, 1, 1000),
    lockoutMinutes: int(env, "LOCKOUT_MINUTES", 15, 1, 100000),
    signupCloseHour: int(env, "SIGNUP_CLOSE_HOUR", 17, 0, 48),
    signinAddressLimit: int(env, "SIGNIN_ADDRESS_LIMIT", 30, 1, 1000000),
    signinAddressWindowMinutes: int(env, "SIGNIN_ADDRESS_WINDOW_MINUTES", 15, 1, 100000),
    signinAddressBlockMinutes: int(env, "SIGNIN_ADDRESS_BLOCK_MINUTES", 15, 1, 100000),
    trustProxy: trustProxy(env.TRUST_PROXY),
    debug: bool(env, "DEBUG", false),
    testRoutes: env.TEST_ROUTES === "on",
    port: int(env, "PORT", 3000, 1, 65535),
    allowSampleData: env.ALLOW_SAMPLE_DATA === "yes",
    referenceSettings: referenceSettings(env),
    production: env.NODE_ENV === "production",
  };
}

let loaded: Config | undefined;

/** The configuration of this process, read from the environment on first use. */
export function config(): Config {
  loaded ??= readConfig(process.env);
  return loaded;
}
