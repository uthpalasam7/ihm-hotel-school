# Pilot P.4 — Backup and restore

Status: implemented on 5 December 2026 (decision 36). The project owner wrote
and ran the scripts step by step as a guided exercise. The exit check, a
restore into a clean environment, passed on the owner's laptop. The nightly
schedule and the off-server copy move to P.5, because they need the cloud
server and its storage provider.

## Summary

- `scripts/backup.sh` backs up the two production volumes into a new
  `backups/<date_time>/` folder:
  - `db.dump`: the database, from `pg_dump` in custom format, taken while the
    system keeps running;
  - `photos.tar.gz`: the student photos.
- Each backup is checked for readability. Folders older than 14 days are
  deleted, and only the owner can read the files.
- `scripts/restore.sh` restores a backup folder into any Compose project. It
  asks for a typed `RESTORE`, then empties the database and loads the dump,
  replaces the photos, and starts the stack again.
- Student cards are rebuilt from the database, the photos and
  `IHM_CARD_SECRET`, so no card files are backed up. The owner stored the card
  secret in a password manager.

The operating steps are in [Deployment Guide](DEPLOYMENT.md#backups-and-restore).

## Changed files

- `scripts/backup.sh`, `scripts/restore.sh`: new.
- `.gitignore`: ignores `backups/`, because backups contain student personal
  data.
- `docker-compose.prod.yml`: `pull_policy: build` for `backend` and `frontend`.
  Compose no longer tries to download these local-only images from Docker Hub
  and print "pull access denied" before building them.
- `docs/DEPLOYMENT.md`: a "Backups and restore" section, the cron line for the
  server, and a troubleshooting row.
- `docs/DECISIONS_AND_ASSUMPTIONS.md`: decision 36. Open question 9 (backup
  retention) is answered with 14 days for the pilot.
- `docs/IMPLEMENTATION_PLAN.md`, `README.md`: status. The P.5 row now includes
  the backup schedule, the off-server copy and a restore from that copy.

## Verification

On the owner's laptop, 3 and 5 December 2026, with the `ihm-prod` stack running:

- **Manual backup:**
  - `pg_dump` wrote a 92 KB custom-format dump (`PGDMP` header);
  - `pg_restore --list` read 22 tables of data from it;
  - the photo archive held the stored photo (full size and thumbnail).
- **Script backup:** `./scripts/backup.sh` created `backups/2026-12-05_1418/`
  with both files, owner-only permissions (`drwx------`, `-rw-------`) and the
  same photo list as the manual backup.
- **Restore into a clean environment (exit check):**
  - `IHM_RESTORE_PROJECT=ihm-restore IHM_HTTP_PORT=8089 ./scripts/restore.sh
    backups/2026-12-05_1418` ran against a new project with empty volumes;
  - all three containers became healthy, and the script reported 1 student;
  - in the browser on port 8089, the owner signed in with the real account and
    checked the data, the student photo and the student card.
- **Production untouched:** the `ihm-prod` stack and its volumes kept running
  throughout. The rehearsal stack was removed with `down -v` on project
  `ihm-restore` only.
- **Pull warnings:** with `pull_policy: build`, a test service with a local-only
  image builds without a "pull access denied" warning. The production
  Compose file still passes `config --quiet`.
- No application code changed, so the automated test suites were not rerun.

## Not covered

- The nightly cron schedule and the encrypted off-server copy: P.5, on the
  cloud server. The destination depends on the hosting provider (open question
  10). The cron line is already documented.
- A restore from the off-server copy: P.5.
- Backup monitoring and alerts (for example, a warning when a nightly backup
  fails): Phase 15.3.
