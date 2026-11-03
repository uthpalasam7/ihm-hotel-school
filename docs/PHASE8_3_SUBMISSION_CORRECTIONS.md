# Phase 8.3 — Submission and corrections

The attendance sheet now shows eligible, marked, and unmarked counts for the
whole class, regardless of roster page or search. Staff can submit from the
class date onward with at least one eligible enrollment. Submission requires
explicit confirmation of the unmarked count, saves remaining unmarked eligible
students as Absent, and stores
`attendanceSubmittedAt` independently of the class session status.

Saved draft marks can be corrected by administrators or currently assigned
lecturers after confirmation. Following submission, only administrators can
correct a saved mark or add a missing one, and a reason is mandatory. Each
correction records old and new values in the audit log while preserving the
original marker and time. Batch locking, branch/assignment access, session and
mark versions, eligibility, and existing session lifecycle safeguards remain
in effect. A correction advances the session version, so a stale review cannot
silently submit changed marks. No new database migration was required.

The screen can be checked at **Class sessions → Open attendance**: save a draft,
correct it, submit with the displayed count, then sign in as an administrator
to review or correct a submitted mark. Phase 8.4 will add overdue warnings and
operational summaries; QR scanning comes later.

Verification on 8 October 2026: the full H2 backend suite and all 188 frontend
tests passed. The attendance and session-lifecycle integration tests also passed
against a fresh disposable PostgreSQL 17 container, which was removed after
testing. The frontend production build passed with an existing initial-bundle
size warning (1.16 MB versus the 1.10 MB warning budget). The live page was
checked at desktop and 390 px mobile widths; the mobile page had no horizontal
overflow. A future class correctly disables final submission while allowing
draft marking and correction. No development attendance record was changed
during the browser check. After the full runs, focused backend and frontend
attendance tests passed again for the final eligibility and no-op correction
adjustments, and the production build passed again.

Commands included `./mvnw -q test`, focused PostgreSQL attendance and session
lifecycle tests, `npm test -- --watch=false`, `npm run build`, and
`git diff --check`. The production build required execution outside the local
filesystem sandbox because the sandboxed process aborted without a compiler
diagnostic; the same build completed successfully outside it.


## Confirmed absence completion — 4 November 2026

At the user's request, submission now asks staff to confirm converting remaining
unmarked eligible students into Absent. The server requires the distinct
`confirmUnmarkedAsAbsent` flag when there are missing marks; the legacy
`confirmUnmarked` flag cannot silently consent to the new behavior.

The existing batch lock covers count/version validation, paged roster processing,
absence inserts, submission timestamp and the audit event. Existing marks stay
unchanged; suspended/future enrollments are skipped. All-Absent classes are
allowed with explicit confirmation; empty rosters and future classes are blocked.
The API returns final counts and the submission audit stores before/after counts
and the number confirmed Absent. An audit failure rolls back the absence rows too.
Administrators can correct generated Absences with a required reason.

This applies to new submissions only. Already submitted historical sheets are not
backfilled; missing marks there still use the administrator correction workflow.
No database migration or existing record modification is required. Phase 8.7
remains the next planned sub-phase.

Validation for the 4 November change:

- Full backend suite: 214 tests, zero failures/errors/skips (`./mvnw -q test`).
- Attendance integration suite: 26 tests passed on H2 and on disposable
  PostgreSQL 17, including a 101-student all-Absent class, old-client rejection,
  actor attribution, eligibility, unchanged existing mark, administrator correction,
  stale requests, scan/manual races, and rollback after an audit failure.
- Frontend: all 205 tests passed (`npm test -- --watch=false`), including explicit
  confirmation text, cancellation, all-Absent submission and the new request flag.
- Production frontend build passed (`npm run build`); existing initial-bundle
  warning remains (1.16 MB versus 1.10 MB).
- Browser confirmation dialog was checked using intercepted synthetic API data;
  it was cancelled without changing local school records.
- `git diff --check` passed. `./stop.sh --apps-only` and `./dev.sh` restarted
  the local app; frontend returned HTTP 200 and backend health reported UP.
- Disposable PostgreSQL container was removed after the passing test run.

Files changed for this follow-up: backend AttendanceWriteService,
AttendanceSubmitRequest and AttendanceFoundationTests; frontend attendance-sheet
component TS/HTML/spec and attendance.service TS/spec; BUSINESS_RULES,
API_SPECIFICATION, UI_REQUIREMENTS, IMPLEMENTATION_PLAN, TESTING_REQUIREMENTS and
this report. No migration or dependency change. No historical attendance was
rewritten. Deploy frontend/backend together because the explicit confirmation
field changed; old requests with missing-mark counts fail safely. Physical scanner
acceptance and Phase 8.7 remain separate work.
