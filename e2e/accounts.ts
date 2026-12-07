import type { Account } from "./drivers/driver";

/**
 * The sample accounts both applications load (legacy's setup/reset.php at cd6344d; the new application's sample-data
 * script loads the same). Test data only. Legacy has no page that creates an account, so specs sign in as these
 * (#134). Each spec file uses only the accounts given to it here, so no two files share an account's bookings, mails
 * or wrong-password count.
 */
const seeded = {
  anna: { email: "anna.berg@example.org", password: "bergen22", name: "Anna Berg" },
  tom: { email: "tom.okafor@example.org", password: "Lagos1984", name: "Tom Okafor" },
  priya: { email: "priya.shah@example.org", password: "bookworm", name: "Priya Shah" },
  david: { email: "david.mills@example.org", password: "password1", name: "David Mills" },
  helen: { email: "helen.cho@example.org", password: "tulip5", name: "Helen Cho" },
  marek: { email: "marek.nowak@example.org", password: "krakow99", name: "Marek Nowak" },
  sarah: { email: "sarah.jones@example.org", password: "Spring2019", name: "Sarah Jones" },
  li: { email: "li.wei@example.org", password: "quantum7", name: "Li Wei" },
  fiona: { email: "fiona.grant@example.org", password: "fgrant01", name: "Fiona Grant" },
  jamal: { email: "jamal.reid@example.org", password: "reid1966", name: "Jamal Reid" },
  ruth: { email: "ruth.evans@example.org", password: "evans123", name: "Ruth Evans" }, // marked inactive
  oliver: { email: "oliver.brown@example.org", password: "maps4ever", name: "Oliver Brown" },
} satisfies Record<string, Account>;

/**
 * Which spec file may use which account. An account is listed under one file only, except where noted: a shared
 * account is only ever signed in with (a booking it submits is refused, never accepted) and never given a wrong password.
 */
export const accountsFor = {
  "F-01.01": { anna: seeded.anna, oliver: seeded.oliver /* the lock */, marek: seeded.marek /* the count */, ruth: seeded.ruth },
  "F-01.02": { jamal: seeded.jamal },
  "F-01.03": { li: seeded.li },
  "F-02.01": { sarah: seeded.sarah },
  "F-03.01": {
    helen: seeded.helen,
    fiona: seeded.fiona,
    ruth: seeded.ruth /* shared with F-01.01, which only signs in with it */,
    anna: seeded.anna /* shared with F-01.01: signed in with, and refused as a duplicate on Ethics in Fieldwork only */,
  },
  "F-03.02": { priya: seeded.priya },
  "F-03.03": { tom: seeded.tom, david: seeded.david },
  "F-04.01": { sarah: seeded.sarah /* shared with F-02.01 and F-04.03: sign-in only */ },
  "F-04.03": { sarah: seeded.sarah /* shared with F-02.01 and F-04.01: sign-in only */ },
} as const;
