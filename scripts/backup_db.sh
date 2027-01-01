#!/usr/bin/env bash
# Daily PostgreSQL backup script with automatic retention pruning.
# Schedule via cron (e.g., 0 2 * * * /path/to/scripts/backup_db.sh)
# Required env: DATABASE_URL (postgresql://...), BACKUP_DIR (default ./backups), RETENTION_DAYS (default 14)

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/saree_ecom_${TIMESTAMP}.sql.gz"

# Strip SQLAlchemy asyncpg driver prefix if present
PG_URL="${DATABASE_URL/postgresql+asyncpg:\/\//postgresql://}"

echo "Creating compressed backup: $OUT_FILE"
pg_dump "$PG_URL" | gzip > "$OUT_FILE"

echo "Pruning backups older than ${RETENTION_DAYS} days in $BACKUP_DIR"
find "$BACKUP_DIR" -name "saree_ecom_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "Backup complete: $OUT_FILE"
