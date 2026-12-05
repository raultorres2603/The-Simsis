#!/bin/sh
# Local-only bootstrap: wait for Postgres, apply the local auth shim, apply
# unapplied Supabase migrations in lexical order, then verify the result.
#
# This script is not a deployment tool. It runs against the pinned local
# Postgres container and the local auth shim, never against Supabase production.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
LOCAL_DIR=${LOCAL_DIR:-"$SCRIPT_DIR"}
MIGRATIONS_DIR=${MIGRATIONS_DIR:-"$SCRIPT_DIR/../migrations"}

POSTGRES_HOST=${POSTGRES_HOST:-db}
POSTGRES_PORT=${POSTGRES_PORT:-5432}
POSTGRES_USER=${POSTGRES_USER:-simsis}
POSTGRES_DB=${POSTGRES_DB:-the_simsis}
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be supplied by Compose at runtime}"

export PGPASSWORD="$POSTGRES_PASSWORD"

psql_db() {
  psql \
    --no-password \
    --host "$POSTGRES_HOST" \
    --port "$POSTGRES_PORT" \
    --username "$POSTGRES_USER" \
    --dbname "$POSTGRES_DB" \
    --set ON_ERROR_STOP=1 \
    "$@"
}

echo "Waiting for PostgreSQL at ${POSTGRES_HOST}:${POSTGRES_PORT}..."
attempt=1
until pg_isready --quiet \
  --host "$POSTGRES_HOST" \
  --port "$POSTGRES_PORT" \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB"; do
  if [ "$attempt" -ge 60 ]; then
    echo "PostgreSQL did not become ready in time." >&2
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 2
done

echo "Applying local-only auth shim (never deploy supabase/local/)..."
psql_db --file "$LOCAL_DIR/00_auth_shim.sql"

for migration in "$MIGRATIONS_DIR"/*.sql; do
  [ -f "$migration" ] || continue

  version=$(basename "$migration" .sql)
  applied=$(
    psql_db --tuples-only --no-align --file - --set version="$version" <<'SQL'
select 1 from public.local_schema_migrations where version = :'version' limit 1;
SQL
  )

  if [ "$applied" = "1" ]; then
    echo "Skipping already applied migration: ${version}"
    continue
  fi

  echo "Applying migration in one transaction: ${version}"
  {
    cat "$migration"
    printf "\ninsert into public.local_schema_migrations (version) values (:'version');\n"
  } | psql_db --single-transaction --file - --set version="$version"
done

echo "Running local schema and RLS verification..."
psql_db --file "$LOCAL_DIR/verify.sql"

echo "Local database bootstrap complete."
