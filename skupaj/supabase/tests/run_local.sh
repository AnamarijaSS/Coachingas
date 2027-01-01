#!/usr/bin/env bash
# Zažene PostgreSQL v Dockerju, uveljavi migracije in požene teste baze.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
NAME=nestalong-test-db
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:16-alpine >/dev/null
export PGPASSWORD=test
for i in $(seq 1 30); do pg_isready -h localhost -p 54329 -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
PSQL="psql -h localhost -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f "$DIR/local_stubs.sql"
$PSQL -f "$DIR/../migrations/20261206000001_init.sql"
$PSQL -f "$DIR/../migrations/20261216000001_ai_obvestila.sql"
$PSQL -f "$DIR/../migrations/20261216000002_soglasja_cron.sql"
$PSQL -f "$DIR/../migrations/20261217000001_paketi_manj_stika.sql"
$PSQL -f "$DIR/../migrations/20261229000001_pravice_tabel.sql"
$PSQL -f "$DIR/../migrations/20261230000001_obiski.sql"
$PSQL -f "$DIR/../migrations/20261230000002_urnik_od_zacetka.sql"
$PSQL -f "$DIR/../migrations/20261230000003_eposta_obvestila.sql"
$PSQL -f "$DIR/../migrations/20261230000004_sklanjanje.sql"
$PSQL -f "$DIR/../migrations/20261230000005_solske_obveznosti.sql"
$PSQL -f "$DIR/../migrations/20261230000006_prevoz_obvestilo.sql"
$PSQL -f "$DIR/../migrations/20261230000007_prejem_odnos.sql"
$PSQL -f "$DIR/../migrations/20261230000008_ocenjevanje.sql"
$PSQL -f "$DIR/../migrations/20261230000009_delez_po_dogovoru.sql"
$PSQL -f "$DIR/../migrations/20261230000010_dogovor_razdelitve.sql"
$PSQL -f "$DIR/../migrations/20261230000011_opomnik_dogodki.sql"
$PSQL -f "$DIR/../migrations/20261230000012_koledar_naroc.sql"
$PSQL -f "$DIR/../migrations/20261230000013_dejavnost_odpoved.sql"
$PSQL -f "$DIR/../migrations/20261230000014_stalni_voznik.sql"
$PSQL -f "$DIR/../migrations/20261230000015_zivo_stanje.sql"
$PSQL -f "$DIR/../migrations/20270101000001_izbris_racuna.sql"
$PSQL -t -f "$DIR/db_test.sql" 2>&1 | grep -E "NOTICE|ERROR|FATAL" | sed "s/^.*NOTICE:  //"
echo "Vsi testi baze so uspeli."
docker rm -f "$NAME" >/dev/null
