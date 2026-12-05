#!/usr/bin/env bash
# Backs up the production database and student photos into backups/<date_time>/.
# Run from anywhere: ./scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."
umask 077

KEEP_DAYS="${IHM_BACKUP_KEEP_DAYS:-14}"
DEST="backups/$(date +%Y-%m-%d_%H%M)"

compose() {
  docker compose -f docker-compose.prod.yml --env-file .env.production "$@"
}

mkdir -p "$DEST"
trap 'echo "BACKUP FAILED. Removing incomplete $DEST" >&2; rm -rf "$DEST"' ERR

echo "Database -> $DEST/db.dump"
compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DEST/db.dump"

echo "Photos   -> $DEST/photos.tar.gz"
compose exec -T backend tar -C /app/data -czf - student-photos > "$DEST/photos.tar.gz"

echo "Checking the backup can be read..."
compose exec -T postgres pg_restore --list < "$DEST/db.dump" > /dev/null
tar -tzf "$DEST/photos.tar.gz" > /dev/null

echo "Removing backups older than $KEEP_DAYS days..."
find backups -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +"$KEEP_DAYS" -exec rm -rf {} +

echo "Backup OK: $DEST ($(du -sh "$DEST" | cut -f1))"