// The mail-relay half of health (A20, A24, DR-07): the relay checked as sending would reach it, the result reused
// for at most RELAY_CHECK_REUSE_S seconds so that frequent probes do not open a session (and log in) each time.
import { config } from "../config/config.server";
import { now, secondsSince } from "../time/time.server";
import { verifyRelay } from "./transport.server";

/** DR-07: the longest time a relay check's result is reused, in seconds. */
export const RELAY_CHECK_REUSE_S = 30;

let last: { at: Date; ok: boolean } | undefined;
let running: Promise<boolean> | undefined;

/** Whether the relay can be reached (and accepts the configured credentials, or offers no login when none are set). */
export async function relayReachable(): Promise<boolean> {
  if (last) {
    const age = secondsSince(last.at);
    if (age >= 0 && age < RELAY_CHECK_REUSE_S) return last.ok;
  }
  // Probes that arrive while a check runs share it: one connection, one result.
  running ??= (async () => {
    const at = now();
    const ok = await verifyRelay(config().smtp).then(
      () => true,
      () => false,
    );
    last = { at, ok };
    running = undefined;
    return ok;
  })();
  return running;
}

/**
 * A24: the warning logged at start when the relay offers authentication and no credentials are configured; nothing
 * when the relay is fine or cannot be reached (health reports that).
 */
export async function relayWarningAtStart(smtp: ReturnType<typeof config>["smtp"] = config().smtp): Promise<string | undefined> {
  try {
    await verifyRelay(smtp);
    return undefined;
  } catch (err) {
    if ((err as { code?: unknown }).code !== "ENOAUTH") return undefined;
    return "warning: the mail relay offers authentication but SMTP_USER and SMTP_PASSWORD are not set; /health reports unhealthy until they are";
  }
}
