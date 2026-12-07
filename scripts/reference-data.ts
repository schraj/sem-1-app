// Inserts the site settings rows that are missing, with the shipped values or those the environment gives
// (REFERENCE_SITE_NAME, REFERENCE_CONTACT_EMAIL, REFERENCE_MAIL_FROM, REFERENCE_TIMEZONE). It never changes a row
// that exists and never creates an account, a seminar or a booking (A28, QR-19).
import { config } from "../server/config/config.server";
import { closeDb } from "../server/db/pool.server";
import { insertMissingSettings } from "../server/db/settings.server";
import { SHIPPED_SETTINGS } from "../server/settings/settings.server";

const inserted = await insertMissingSettings({ ...SHIPPED_SETTINGS, ...config().referenceSettings });
await closeDb();
console.log(inserted.length ? `settings created: ${inserted.join(", ")}` : "settings: all present, nothing changed");
