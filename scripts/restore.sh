#!/usr/bin/env bash
# Restores a backup folder into a Docker project. REPLACES all its data.
# Usage: ./scripts/restore.sh backups/<folder>
# Other project: IHM_RESTORE_PROJECT=ihm-restore IHM_HTTP_PORT=8089 ./scripts/restore.sh ...
set -euo pipefail

BACKUP="${1:?Usage: ./scripts/restore.sh backups/<folder>}"
BACKUP="$(cd "$BACKUP" && pwd)"
cd "$(dirname "$0")/.."

PROJECT="${IHM_RESTORE_PROJECT:-ihm-prod}"

for f in db.dump photos.tar.gz; do
  [[ -s "$BACKUP/$f" ]] || { echo "Missing $BACKUP/$f" >&2; exit 1; }
done

compose() {
  docker compose -p "$PROJECT" -f docker-compose.prod.yml --env-file .env.production "$@"
}

echo "This REPLACES all data in Docker project '$PROJECT' with: $BACKUP"
read -r -p "Type RESTORE to continue: " answer
[[ "$answer" == "RESTORE" ]] || { echo "Cancelled."; exit 1; }

echo "Stopping the app..."
compose stop backend frontend

echo "Starting the database..."
compose up -d --wait postgres

echo "Replacing the database..."
compose exec -T postgres sh -c 'dropdb --force --if-exists -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error' < "$BACKUP/db.dump"

echo "Replacing the photos..."
compose run --rm --no-deps -T --entrypoint sh backend -c 'rm -rf /app/data/student-photos/* && tar -C /app/data -xzf -' < "$BACKUP/photos.tar.gz"

echo "Starting the app..."
compose up -d --wait

echo "Restore OK. Students in the database:"
compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select count(*) from students"'