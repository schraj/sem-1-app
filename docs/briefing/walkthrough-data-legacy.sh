#!/bin/sh
# Creates the briefing walkthroughs' own accounts and seminars on the local legacy application (never used by specs).
# Legacy has no page for adding accounts or seminars; its README says an administrator adds them in the database,
# so this script does the same, inside the legacy container. Everything it creates starts with "sem-1-walk".
# Idempotent: rows that already exist are left alone. scripts/reset.sh of the legacy environment removes them.
#
#   WALK_PASSWORD=<choose one> sh docs/briefing/walkthrough-data-legacy.sh
#
# The password is not stored in this repository; the operator's copy of the sign-ins is in an uncommitted file named
# in docs/domain-briefing.md.
set -eu
: "${WALK_PASSWORD:?set WALK_PASSWORD}"
APP_CONTAINER="${APP_CONTAINER:-seminars-app}"
docker exec -e WALK_PASSWORD="$WALK_PASSWORD" "$APP_CONTAINER" php -r '
require "/var/www/html/config.php";
$db = new PDO("sqlite:" . $config["db_file"]);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
date_default_timezone_set("Europe/London");
$pw = getenv("WALK_PASSWORD");
$accounts = array(
  array("sem-1-walk-member@example.org", "sem-1-walk Alex Moreno", "Walkthrough"),
  array("sem-1-walk-colleague@example.org", "sem-1-walk Sam Lee", "Walkthrough"),
);
foreach ($accounts as $a) {
  $st = $db->prepare("SELECT COUNT(*) FROM accounts WHERE email = ?"); $st->execute(array($a[0]));
  if ($st->fetchColumn() == 0) {
    $db->prepare("INSERT INTO accounts (email, password, name, department, active, created_at) VALUES (?, ?, ?, ?, 1, ?)")
       ->execute(array($a[0], $pw, $a[1], $a[2], time()));
  }
}
// title, days from today, time, room, capacity, description
$seminars = array(
  array("sem-1-walk Writing for the Web", 10, "10:00", "Walkthrough Room A", 12, "Plain words for web pages.\nBring a page you look after."),
  array("sem-1-walk Small Group Coaching", 12, "14:00", "Walkthrough Room B", 1, ""),
);
foreach ($seminars as $s) {
  $st = $db->prepare("SELECT COUNT(*) FROM seminars WHERE title = ?"); $st->execute(array($s[0]));
  if ($st->fetchColumn() == 0) {
    $db->prepare("INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description) VALUES (?, ?, ?, ?, ?, ?)")
       ->execute(array($s[0], date("Y-m-d", strtotime("today " . $s[1] . " days")), $s[2], $s[3], $s[4], $s[5]));
  }
}
// the colleague already holds the one place on the small seminar, so the list shows it as Full
$st = $db->prepare("SELECT s.id AS sid, a.id AS aid, a.name FROM seminars s, accounts a WHERE s.title = ? AND a.email = ?");
$st->execute(array("sem-1-walk Small Group Coaching", "sem-1-walk-colleague@example.org"));
$r = $st->fetch(PDO::FETCH_ASSOC);
$st = $db->prepare("SELECT COUNT(*) FROM signups WHERE seminar_id = ? AND account_id = ?"); $st->execute(array($r["sid"], $r["aid"]));
if ($st->fetchColumn() == 0) {
  $db->prepare("INSERT INTO signups (seminar_id, account_id, name, dietary, created_at) VALUES (?, ?, ?, ?, ?)")
     ->execute(array($r["sid"], $r["aid"], $r["name"], "sem-1-walk no fish", time()));
}
echo "walkthrough data present\n";
'
