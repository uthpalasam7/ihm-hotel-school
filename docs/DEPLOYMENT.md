# Deployment Guide

How to run IHM Hotel School in production with Docker. The same steps work on
a laptop (for a rehearsal) and on the cloud server (Pilot P.5).

## How it fits together

```
             Internet
                │
                ▼
     ┌─────────────────────┐
     │  frontend           │  nginx + the built Angular files
     │  (ihm-frontend)     │  the only container with a public port
     └─────────┬───────────┘
               │ /api/... and /actuator/health
               ▼
     ┌─────────────────────┐
     │  backend            │  Spring Boot (Java 17 JRE), port 8080
     │  (ihm-backend)      │  inside the Docker network only
     └─────────┬───────────┘
               ▼
     ┌─────────────────────┐
     │  postgres           │  PostgreSQL 17, port 5432
     │  (postgres:17)      │  inside the Docker network only
     └─────────────────────┘
```

Data lives in two Docker volumes outside the containers, so containers can be
replaced at every update without losing anything:

| Volume | Holds |
| --- | --- |
| `ihm-prod_db-data` | The PostgreSQL database |
| `ihm-prod_photos` | Student photos (`/app/data/student-photos` in the backend) |

## Files

| File | Purpose | In git |
| --- | --- | --- |
| `backend/Dockerfile` | Two stages: Maven builds the jar, then a JRE image runs it as the non-root user `ihm` | Yes |
| `backend/.dockerignore` | Keeps `target/`, local photos (`data/`) and logs out of the image | Yes |
| `frontend/Dockerfile` | Two stages: Node runs `npm ci` and `npm run build`, then nginx serves `dist/frontend/browser` | Yes |
| `frontend/.dockerignore` | Keeps `node_modules/`, `dist/` and `.angular/` out of the build | Yes |
| `frontend/nginx.conf` | Serves the app, forwards `/api/` and `/actuator/health` to the backend, falls back to `index.html` for app routes, allows 6 MB uploads, serves the manifest as `application/manifest+json`, caches hashed JS/CSS for a year and never caches `index.html` | Yes |
| `docker-compose.prod.yml` | The three services, start order, health checks, restart policy and volumes. Project name `ihm-prod`, separate from the development stack | Yes |
| `.env.production.example` | The list of production settings with placeholder values | Yes |
| `.env.production` | The real settings and secrets | **Never** (ignored by git) |
| `scripts/backup.sh` | Backs up the database and photos into `backups/<date_time>/` | Yes |
| `scripts/restore.sh` | Restores a backup folder into a Compose project | Yes |
| `backups/` | The backup folders (student personal data) | **Never** (ignored by git) |

## Settings

Copy the template and fill in real values:

```bash
cp .env.production.example .env.production
```

| Setting | Required | Notes |
| --- | --- | --- |
| `IHM_HTTP_PORT` | No (default 80) | Public port. Use 80 on the server; any free port (for example 8088) on a laptop. |
| `IHM_DB_NAME`, `IHM_DB_USERNAME` | Yes | Database name and user. |
| `IHM_DB_PASSWORD` | Yes | Generate with `openssl rand -hex 24`. |
| `IHM_JWT_SECRET` | Yes | Signs sign-in tokens. At least 64 characters: `openssl rand -hex 48`. |
| `IHM_CARD_SECRET` | Yes | Signs student-card QR codes. Generate separately: `openssl rand -hex 48`. |
| `IHM_CARD_CONTACT_LINE` | No | Text printed on cards. |
| `IHM_INITIAL_ADMIN_*` | First start | Creates the first super administrator only when the database has no users. Use a temporary password; it must be changed at first sign-in. |
| `IHM_MAIL_*` | No | SMTP for card email. Leave unset to keep card email off. |

The timezone (`Asia/Colombo`), currency (`LKR`), database address and photo
path are set in `docker-compose.prod.yml` and do not need changing.

Rules for secrets:

- Keep one line per setting as `NAME=value`, with no notes after the value.
- Generate each secret separately; never reuse one value for two settings.
- Store a copy of `IHM_CARD_SECRET` in a password manager. If it changes, every
  printed student card stops scanning.
- Changing `IHM_JWT_SECRET` signs everyone out; nothing else is lost.
- If a required secret is missing, Compose refuses to start (the `:?` checks in
  `docker-compose.prod.yml`) instead of running with a placeholder.

Check the settings before starting:

```bash
git check-ignore .env.production
docker compose -f docker-compose.prod.yml --env-file .env.production config --quiet
```

The first prints `.env.production`; the second prints nothing.

## Commands

Every production command uses the same start:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production <command>
```

Without `--env-file .env.production`, Compose reads the development `.env`
instead and stops with "required variable IHM_CARD_SECRET is missing".

| Task | Command ending |
| --- | --- |
| Build and start everything | `up -d --build` |
| Start again (rebuilds only what changed, from cache) | `up -d` |
| See status | `ps` |
| See backend messages | `logs backend --tail 50` |
| Follow backend messages live | `logs -f backend` |
| Release a backend change only | `up -d --build backend` |
| Release a frontend change only | `up -d --build frontend` |
| Restart one service | `restart backend` |
| Stop and remove the containers (data is kept) | `down` |

> **Never run `down -v`.** The `-v` also deletes the volumes, which erases the
> database and every student photo.

### First start

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production ps
```

Containers start in order: `postgres` becomes healthy, then `backend` (Flyway
creates the tables on the first start; allow up to 90 seconds), then
`frontend`. `ps` should show `postgres` and `backend` as `(healthy)` and
`frontend` as `Up`.

Then:

1. Check health: `curl -s http://localhost:<port>/actuator/health` prints
   `{"status":"UP",...}`.
2. Open `http://localhost:<port>` (or the server address), sign in with the
   initial administrator and change the password.

### Releasing an update

1. Pull or copy the new code onto the machine.
2. Run `up -d --build`. Docker rebuilds only what changed: a code-only change
   takes seconds for the backend and about a minute for the frontend; a new
   library takes a few minutes.
3. Check `ps` and the health endpoint.

Flyway applies any new database migrations when the backend starts. Run
`./scripts/backup.sh` before releasing an update that contains migrations.

## Backups and restore

### What is backed up

| Data | Volume | Backup file |
| --- | --- | --- |
| Database | `ihm-prod_db-data` | `db.dump`, from `pg_dump` in custom format |
| Student photos | `ihm-prod_photos` | `photos.tar.gz` |

Student cards are not stored as files. They are rebuilt from the database, the
photos and `IHM_CARD_SECRET`. The secret is not in any backup: keep it in a
password manager. A restore with a different card secret makes every printed
card fail to scan.

`pg_dump` takes a consistent copy while the database keeps running. Never copy
the volume folder of a running database instead: the copy can be broken.

### Take a backup

```bash
./scripts/backup.sh
```

The script:

1. writes `db.dump` and `photos.tar.gz` into a new `backups/<date_time>/` folder,
   readable only by the user who runs it;
2. checks that both files can be read (`pg_restore --list` and `tar -t`);
3. deletes backup folders older than 14 days (change with
   `IHM_BACKUP_KEEP_DAYS=30 ./scripts/backup.sh`).

It ends with `Backup OK: backups/<date_time> (<size>)`. If any step fails, it
prints `BACKUP FAILED` and removes the incomplete folder.

### Restore a backup

> A restore **replaces all data** in the target stack. Take a fresh backup of
> the current data first if it may be needed.

Into the production stack:

```bash
./scripts/restore.sh backups/<date_time>
```

The script asks you to type `RESTORE`. It then:

1. stops the backend and frontend;
2. empties the database and loads `db.dump` (it stops at the first error);
3. replaces the photos with `photos.tar.gz`;
4. starts everything, waits until it is healthy, and prints the number of
   students.

Users, passwords and settings come back as they were at backup time. Anything
changed after the backup is lost.

### Rehearse a restore

Restore into a separate, empty stack to prove a backup works without touching
production:

```bash
IHM_RESTORE_PROJECT=ihm-restore IHM_HTTP_PORT=8089 ./scripts/restore.sh backups/<date_time>
```

Open `http://localhost:8089`, sign in with a real account from the backup, and
check a student, the student's photo and the student card. Then remove the
rehearsal stack:

```bash
docker compose -p ihm-restore -f docker-compose.prod.yml --env-file .env.production down -v
```

Here `-v` is intended: `-p ihm-restore` limits it to the rehearsal copy. Check
that the command says `ihm-restore` before running it.

### Schedule and off-server copy (Pilot P.5)

Backups on the server are lost with the server. On the cloud server (P.5):

1. Run the backup every night with cron (`crontab -e` as the deploy user):

   ```cron
   0 2 * * * /opt/ihm-hotel-school/scripts/backup.sh >> /var/log/ihm-backup.log 2>&1
   ```

   Change `/opt/ihm-hotel-school` to the project folder on the server.
2. Encrypt each new backup folder and copy it to storage outside the server.
   The destination is chosen with the hosting provider.
3. Restore once from that off-server copy into a rehearsal stack.

## Health checks

| Address | Meaning |
| --- | --- |
| `/actuator/health` (through nginx) | Overall status. `UP` when the backend and database are working. |
| `/actuator/health/readiness` (inside the backend) | Used by Docker to mark the backend `(healthy)`. |

Card email is not part of the health status (`management.health.mail.enabled:
false`), because email is optional and an unreachable mail server should not
mark the whole system as down.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `required variable ... is missing` | Add `--env-file .env.production`, or fill in that setting. |
| `lookup registry-1.docker.io: no such host` while building | Docker Desktop lost its network. Restart Docker Desktop and build again. |
| `backend` shows `Restarting` or `unhealthy` | Read `logs backend --tail 50`. Usual causes: wrong database password, or a secret shorter than 64 characters. |
| `frontend` exits with `host not found in upstream "backend"` | The frontend was started on its own. Start the whole stack with `up -d`. |
| `restore.sh` stops with an error from `pg_restore` | The database is left empty or partly loaded. Fix the cause and run the restore again; it starts from an empty database each time. |
| Refreshing a page shows 404 | The `try_files ... /index.html` line is missing from `frontend/nginx.conf`. |
| Photo upload fails for larger photos | `client_max_body_size` in `frontend/nginx.conf` must be at least the backend's `IHM_STUDENT_PHOTO_MAX_REQUEST_SIZE` (6 MB). |

## Not covered yet

- **Nightly backup schedule and off-server copy**: Pilot P.5 (see
  [Schedule and off-server copy](#schedule-and-off-server-copy-pilot-p5)).
- **HTTPS, domain name and server setup**: Pilot P.5. The containers serve plain
  HTTP on one port; on the server, HTTPS is added in front of it. The installable
  app needs HTTPS to install on phones.
