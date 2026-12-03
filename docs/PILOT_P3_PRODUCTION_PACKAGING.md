# Pilot P.3 — Production packaging

Status: implemented on 3 December 2026 (decision 35). The project owner built
the files step by step as a guided exercise. The exit check was run on the
owner's laptop with a separate, empty production stack. It will be repeated on
the cloud server in P.5.

## Summary

The system now runs as three Docker containers started by one Compose file:

- `frontend`: nginx serving the built Angular app. It is the only container with
  a public port.
- `backend`: the Spring Boot jar on a Java 17 JRE, running as a non-root user.
- `postgres`: PostgreSQL 17.

The database and student photos are kept in named volumes, so containers can be
replaced without data loss. Real settings live in `.env.production`, which git
ignores. A template, `.env.production.example`, lists every setting. Compose
refuses to start when a required secret is missing.

The full operating guide is [Deployment Guide](DEPLOYMENT.md).

## Changed files

- `backend/Dockerfile`, `backend/.dockerignore`: two-stage image (Maven build,
  then JRE runtime). Dependencies are cached in their own layer, and the image
  runs as user `ihm`.
- `frontend/Dockerfile`, `frontend/.dockerignore`: two-stage image (`npm ci` and
  `npm run build`, then `nginx:1.27-alpine`), about 52 MB.
- `frontend/nginx.conf`:
  - forwards `/api/` and `/actuator/health` to `backend:8080`;
  - SPA fallback to `index.html`;
  - 6 MB upload limit, matching the photo request limit;
  - `application/manifest+json` for the manifest;
  - one-year immutable caching for hashed JS/CSS, `no-cache` for `index.html`;
  - gzip on, and the nginx version is hidden.
- `docker-compose.prod.yml`:
  - project name `ihm-prod`, separate from the development stack and its
    database volume;
  - health-checked start order (postgres, then backend, then frontend);
  - `restart: unless-stopped`;
  - volumes `db-data` and `photos`;
  - only the frontend publishes a port (`IHM_HTTP_PORT`, default 80).
- `.env.production.example`: the production settings template.
- `.gitignore`: ignores `.env.production`.
- `backend/src/main/resources/application.yml`: the mail server is no longer part
  of the health status (`management.health.mail.enabled: false`). Without this,
  `/actuator/health` reported `DOWN` whenever card email was not configured,
  although the system worked.
- `docs/DEPLOYMENT.md`: the operating guide.

## Verification

On the owner's laptop, with an empty `ihm-prod` stack, 3 December 2026:

- **Images and start-up:**
  - both images built from the Dockerfiles: backend 389 MB, frontend 52 MB;
  - all three services started in order, with postgres and backend healthy;
  - Flyway created the schema, and the initial super administrator was created
    with a required password change.
- **Settings checks:**
  - `config --quiet` with an empty env file fails with
    `required variable IHM_DB_NAME is missing`;
  - with `.env.production`, it passes;
  - `git check-ignore .env.production` confirms the real file is ignored.
- **Through nginx on port 8088:**
  - `/` and a deep link (`/students/12`) return the app (200, `text/html`);
  - `/manifest.webmanifest` is served as `application/manifest+json`;
  - `/api/v1/branches` without a token returns 401;
  - `/actuator/health` returns `UP` after the mail health fix;
  - the backend port 8080 is not reachable from the host.
- **Owner checks in the browser:**
  - sign-in, password change and navigation;
  - creating a branch and a student, and uploading a photo.
- **Restart test:** `down` followed by `up -d` kept all data (2 branches,
  1 student, 1 user, 2 photo files).
- **Release test:** a backend-only change, released with
  `up -d --build backend`, rebuilt only the backend in about 13 seconds. The
  database kept running.
- **Automated tests:** all 219 backend tests (`./mvnw test`) pass. One test
  expects card email to be unconfigured, so it fails when the shell has loaded a
  local `.env` with `IHM_MAIL_HOST` set. Run the tests without the local mail
  settings.

## Not covered

- Backups of the two volumes: P.4.
- HTTPS, the domain, server setup and remote log access: P.5. Installing the app
  on phones needs HTTPS.
- A run on a second, truly clean machine. The laptop run used fresh volumes and
  a separate project; the cloud server in P.5 is the first clean-machine run.
