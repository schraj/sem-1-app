#!/bin/sh
# Runs one SQL statement against the local legacy application's database, the way its README says an
# administrator maintains seminars, accounts and settings (there are no administration pages). Prints result rows.
#   sh docs/briefing/legacy-sql.sh "SELECT title, seminar_date FROM seminars"
set -eu
docker exec -e SQL="$1" "${APP_CONTAINER:-seminars-app}" php -r '
$db = new PDO("sqlite:/var/lib/seminars/seminars.db");
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$st = $db->query(getenv("SQL"));
if ($st->columnCount() == 0) { echo $st->rowCount(), " row(s) changed\n"; exit; }
foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) echo implode(" | ", array_map("strval", $r)), "\n";
'
