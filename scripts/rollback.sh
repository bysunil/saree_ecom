#!/usr/bin/env bash
# One-command rollback to the previous commit/release and restart services.
# Usage: ./scripts/rollback.sh [target_git_ref]   (defaults to HEAD~1)
# Optional env: RUN_DB_DOWNGRADE=1 to also run `alembic downgrade -1`

set -euo pipefail

TARGET_REF="${1:-HEAD~1}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

echo "Current commit: $(git rev-parse --short HEAD)"
echo "Rolling back to: $TARGET_REF ($(git rev-parse --short "$TARGET_REF"))"

git checkout "$TARGET_REF"

if [ "${RUN_DB_DOWNGRADE:-0}" = "1" ]; then
  echo "Running Alembic downgrade -1..."
  (cd backend && alembic downgrade -1)
fi

if [ -f "$COMPOSE_FILE" ]; then
  echo "Rebuilding and restarting services using $COMPOSE_FILE..."
  docker compose -f "$COMPOSE_FILE" up -d --build
fi

echo "Rollback complete! Running health check..."
sleep 3
curl -fsS http://localhost:8000/health || echo "WARNING: Health check did not respond on localhost:8000/health"
