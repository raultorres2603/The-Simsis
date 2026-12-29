#!/usr/bin/env bash
# Builds the database again from a backup of a release, in a NEW and empty Supabase project.
# A person runs it (docs/technical/deployment.md, Recovery of the database); no workflow does.
#
#   BACKUP_KEY_FILE=<private key> DATABASE_URL=<session pooler URL> \
#     bash scripts/release/restore-backup.sh <backup.tar.gz.cms>
#
# It needs openssl, tar and psql 17. It refuses a database that already has tables of the game.
set -euo pipefail

backup=${1:?Usage: restore-backup.sh <backup.tar.gz.cms>}
: "${BACKUP_KEY_FILE:?The private key of BACKUP_CERTIFICATE}"
: "${DATABASE_URL:?The URL of the new project}"
posture_check="$(dirname "$0")/../../supabase/checks/security_posture.sql"

folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
openssl cms -decrypt -binary -inform DER -in "$backup" -inkey "$BACKUP_KEY_FILE" -out "$folder/dump.tar.gz"
tar -xzf "$folder/dump.tar.gz" -C "$folder"

sql() { psql --no-psqlrc --quiet --set ON_ERROR_STOP=1 --dbname "$DATABASE_URL" "$@"; }

tables=$(sql -At -c "select count(*) from pg_tables where schemaname = 'public'")
if [ "$tables" != 0 ]; then
  echo "The database has $tables tables in public. Use a new project." >&2
  exit 1
fi

# A new project gives every new table to anon and authenticated, and the backup only holds what was
# granted. Without this the whole world could read the restored tables.
cat > "$folder/closed.sql" <<'SQL'
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
SQL

sql --single-transaction --output /dev/null \
  -f "$folder/closed.sql" -f "$folder/schema.sql" -f "$folder/history_schema.sql" \
  -f "$folder/data.sql" -f "$folder/history_data.sql"

posture=$(sql -At -f "$posture_check")
if [ "$posture" != ok ]; then
  printf 'Restored, but its permissions are wrong. Do not use it:\n%s\n' "$posture" >&2
  exit 1
fi
echo "Restored. Permissions are correct."
