#!/usr/bin/env bash
# Verify that the latest nightly backup actually restores cleanly into a temporary database.
# Required env: ADMIN_DATABASE_URL (postgres superuser/createdb URL), BACKUP_DIR (default ./backups)

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
if [ -z "${ADMIN_DATABASE_URL:-}" ]; then
  echo "ERROR: ADMIN_DATABASE_URL is not set (e.g., postgresql://postgres:pass@localhost:5432/postgres)." >&2
  exit 1
fi

LATEST_BACKUP="$(ls -1t "$BACKUP_DIR"/saree_ecom_*.sql.gz 2>/dev/null | head -n 1 || true)"
if [ -z "$LATEST_BACKUP" ]; then
  echo "ERROR: No backup files found in $BACKUP_DIR." >&2
  exit 1
fi

TEMP_DB="saree_restore_test_$(date -u +%s)"
ADMIN_PG_URL="${ADMIN_DATABASE_URL/postgresql+asyncpg:\/\//postgresql://}"
TEST_DB_URL="${ADMIN_PG_URL%/*}/${TEMP_DB}"

cleanup() {
  echo "Dropping temporary database $TEMP_DB..."
  psql "$ADMIN_PG_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$TEMP_DB\";" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Testing restore of $LATEST_BACKUP into temporary DB $TEMP_DB..."
psql "$ADMIN_PG_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$TEMP_DB\";"
gunzip -c "$LATEST_BACKUP" | psql "$TEST_DB_URL" -v ON_ERROR_STOP=1 >/dev/null

TABLE_COUNT="$(psql "$TEST_DB_URL" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")"
echo "Restore succeeded! Found ${TABLE_COUNT} public tables in $TEMP_DB."
