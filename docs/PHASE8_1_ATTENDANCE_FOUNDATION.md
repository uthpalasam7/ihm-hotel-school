# Phase 8.1 — Attendance foundation

Implemented 7 October 2026. The new V16 migration stores one attendance row per
enrollment and class session, with original and latest staff actor, UTC audit
times, status, optional check-in/late details, remarks and optimistic version.
The unique constraint rejects duplicates. Composite foreign keys using the
stored batch ID reject an enrollment/session pair from different batches.

`GET /api/v1/sessions/{sessionId}/attendance-sheet?page=0&size=20` returns
the authorized session and a student-name-ordered page of enrollments. It
shows all enrollments, including inactive ones with saved historical marks.
Only currently ACTIVE enrollments dated no later than the session are eligible
for new attendance. SCHEDULED and COMPLETED sessions are eligible; CANCELLED
and RESCHEDULED sessions are not. The response gives a stable eligibility
reason, available photo thumbnail URL, and saved attendance, with no financial
fields. The thumbnail endpoint is scoped to the session and enrollment, checks
the same current branch/batch authorization, and returns only a thumbnail.

Session edit, cancellation and rescheduling now check for any saved attendance
under the existing shared batch lock. Even a draft row blocks those changes
until the confirmed, audited correction workflow is added in 8.3. Phase 8.1
introduces no public attendance write endpoint or frontend attendance screen.
Phase 8.2 will use the shared eligibility rules when adding manual writes and
will test attendance-versus-cancellation races with that write path.

Verification: the full H2 backend suite passed (192 tests), including four new
attendance-foundation tests; the backend package built. The V16 migration and
the attendance-foundation plus Phase 7 session-lifecycle tests passed against
an isolated, temporary PostgreSQL 17 container. Tests cover pagination,
eligibility and historical rows, authorized and unauthorized lecturers and
branches, thumbnail access, duplicate and cross-batch constraints, and saved
draft protection. The PostgreSQL container and its temporary data were removed
after testing. No development data was modified.

Commands: `./mvnw -q test`, `./mvnw -q -DskipTests package`, targeted H2 and
PostgreSQL test runs, and `git diff --check`. No frontend files or tests changed;
the frontend screen starts in 8.2.
