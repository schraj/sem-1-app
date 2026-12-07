// TEST COPIES ONLY. Empties the settings, accounts, seminars and bookings and loads legacy's sample data in their
// place (setup/reset.php at cd6344d of the legacy code; S-04.03.08, S-04.03.09): the same settings, people,
// passwords, seminars dated from today in Europe/London, and bookings, numbered from 1 again. Refuses to run unless
// ALLOW_SAMPLE_DATA=yes. The passwords below are sample sign-ins, also published in the legacy code.
import { hashPassword } from "../server/auth/password.server";
import { newCancelToken } from "../server/cancel/token.server";
import { config } from "../server/config/config.server";
import { closeDb } from "../server/db/pool.server";
import { replaceWithSampleData } from "../server/db/sampleData.server";
import { SHIPPED_SETTINGS } from "../server/settings/settings.server";
import { addDays, nowPlusDays, plusSeconds, today } from "../server/time/time.server";

if (!config().allowSampleData) {
  console.error("sample-data: refused. It deletes every account, seminar, booking and setting; set ALLOW_SAMPLE_DATA=yes on a test copy only.");
  process.exit(1);
}

/** Legacy's reset always uses this zone, whatever the setting was. */
const ZONE = "Europe/London";

// email, password, name, department, active
const ACCOUNTS: Array<[string, string, string, string, boolean]> = [
  ["anna.berg@example.org", "bergen22", "Anna Berg", "Finance", true],
  ["tom.okafor@example.org", "Lagos1984", "Tom Okafor", "Estates", true],
  ["priya.shah@example.org", "bookworm", "Priya Shah", "Library", true],
  ["david.mills@example.org", "password1", "David Mills", "IT Services", true],
  ["helen.cho@example.org", "tulip5", "Helen Cho", "Research Office", true],
  ["marek.nowak@example.org", "krakow99", "Marek Nowak", "Chemistry", true],
  ["sarah.jones@example.org", "Spring2019", "Sarah Jones", "Human Resources", true],
  ["li.wei@example.org", "quantum7", "Li Wei", "Physics", true],
  ["fiona.grant@example.org", "fgrant01", "Fiona Grant", "Student Services", true],
  ["jamal.reid@example.org", "reid1966", "Jamal Reid", "History", true],
  ["ruth.evans@example.org", "evans123", "Ruth Evans", "Admissions", false],
  ["oliver.brown@example.org", "maps4ever", "Oliver Brown", "Geography", true],
];

// title, days from today, time, room, capacity, description
const SEMINARS: Array<[string, number, string, string, number, string]> = [
  ["Statistics Refresher", 14, "10:00", "Maths Building 1.05", 20, "A gentle run through the basics for anyone who has to read or present figures."],
  ["Writing Grant Proposals", -14, "14:00", "Library Seminar Room", 15, ""],
  ["Ethics in Fieldwork", 7, "13:30", "Arts Tower 4.12", 4, "Small group discussion. Please bring a case from your own work if you have one."],
  ["Introduction to Research Data Management", 0, "09:30", "Library Seminar Room", 25, "Storing, sharing and archiving research data."],
  ["Spreadsheet Basics", -2, "10:00", "IT Training Room", 12, ""],
  ["Presenting with Confidence", 1, "14:00", "Main Hall Room 2", 16, "Practical session, you will give a short talk."],
  ["Copyright for Teaching", 7, "15:00", "Library Seminar Room", 30, "What you can and cannot put on the course pages."],
  ["Open Access Publishing", 30, "11:00", "Library Seminar Room", 25, ""],
];

// seminar number, account number, dietary note, cancelled
const SIGNUPS: Array<[number, number, string, boolean]> = [
  [5, 2, "", false],
  [5, 6, "", true],
  [2, 9, "Vegetarian", false],
  [3, 1, "", false],
  [3, 2, "No nuts please", false],
  [3, 3, "", false],
  [3, 4, "Vegan", false],
  [4, 7, "", false],
  [4, 8, "Gluten free", false],
  [1, 1, "", false],
  [1, 5, "", false],
  [8, 3, "", false],
];

const accountsCreated = nowPlusDays(ZONE, -400);
const bookingsMade = nowPlusDays(ZONE, -20);
const todayInZone = today(ZONE);

await replaceWithSampleData({
  settings: SHIPPED_SETTINGS,
  accounts: await Promise.all(
    ACCOUNTS.map(async ([email, password, name, department, active]) => ({
      email, passwordHash: await hashPassword(password), name, department, active, createdAt: accountsCreated,
    })),
  ),
  seminars: SEMINARS.map(([title, days, startTime, room, capacity, description]) => ({
    title, date: addDays(todayInZone, days), startTime, room, capacity, description,
  })),
  // Sample bookings were never mailed, so nobody holds their cancel tokens; each still gets one, as every booking does.
  signups: SIGNUPS.map(([seminarId, accountId, dietary, cancelled]) => ({
    seminarId, accountId, name: ACCOUNTS[accountId - 1]![2], dietary, cancelTokenHash: newCancelToken().hash,
    createdAt: bookingsMade, cancelledAt: cancelled ? plusSeconds(bookingsMade, 86400) : null,
  })),
});
await closeDb();
console.log(`sample data loaded: ${Object.keys(SHIPPED_SETTINGS).length} settings, ${ACCOUNTS.length} accounts, ${SEMINARS.length} seminars, ${SIGNUPS.length} bookings`);
