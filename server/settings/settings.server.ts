// The site settings, read on every request (A27): a change made by SQL shows on the next page without a restart.
import { readSettingRows } from "../db/settings.server";

/** The settings as shipped: legacy's sample values (setup/reset.php:28-34 at cd6344d), the reference data (A28). */
export const SHIPPED_SETTINGS: Readonly<Record<string, string>> = {
  site_name: "Staff Development Seminars",
  contact_email: "staffdev@example.org",
  mail_from: "Staff Development <staffdev@example.org>",
  timezone: "Europe/London",
  waitlist_enabled: "0",
};

export interface Settings {
  siteName: string;
  contactEmail: string;
  mailFrom: string;
  /** The `timezone` row as stored, or `null` when there is none: the two lead to different zones (time/siteZone). */
  timezone: string | null;
  waitlistEnabled: string;
}

/** A missing row reads as empty text, as legacy's get_setting() returns an empty string; the time zone apart. */
export async function loadSettings(): Promise<Settings> {
  const byName = new Map((await readSettingRows()).map((r) => [r.name, r.value]));
  const get = (name: string) => byName.get(name) ?? "";
  return {
    siteName: get("site_name"),
    contactEmail: get("contact_email"),
    mailFrom: get("mail_from"),
    timezone: byName.get("timezone") ?? null,
    waitlistEnabled: get("waitlist_enabled"),
  };
}
