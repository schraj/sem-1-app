// The site settings, read on every request (A27): a change made by SQL shows on the next page without a restart.
import { readSettingRows } from "../db/settings.server";

export interface Settings {
  siteName: string;
  contactEmail: string;
  mailFrom: string;
  timezone: string;
  waitlistEnabled: string;
}

/** A missing row reads as empty text, as legacy's get_setting() returns an empty string. */
export async function loadSettings(): Promise<Settings> {
  const byName = new Map((await readSettingRows()).map((r) => [r.name, r.value]));
  const get = (name: string) => byName.get(name) ?? "";
  return {
    siteName: get("site_name"),
    contactEmail: get("contact_email"),
    mailFrom: get("mail_from"),
    timezone: get("timezone"),
    waitlistEnabled: get("waitlist_enabled"),
  };
}
