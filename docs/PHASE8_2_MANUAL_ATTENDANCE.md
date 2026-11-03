# Phase 8.2 — Manual attendance marking

Implemented 7 October 2026. Administrators and currently assigned lecturers can
open a class session's attendance roster from **Class sessions**. The new page
shows session details, a server-paginated roster, name/registration search,
scoped photo thumbnails, eligibility reasons, saved marks, and reactive controls
for Present, Absent, Late, and Excused. Check-in time, late minutes, and remarks
are optional where the status permits them. Unsaved edits remain while paging or
searching, and navigation away asks for confirmation. Saved marks are read-only
until Phase 8.3.

`PUT /api/v1/sessions/{id}/attendance` creates draft records in one transaction.
It takes the batch lock, checks the active branch and current lecturer assignment,
reloads the session, checks attendance eligibility, then rechecks every enrollment.
Identical retries preserve the original mark and audit fields; a different
saved mark returns 409. Duplicate IDs, cross-batch or ineligible enrollments,
invalid late details, cancelled/rescheduled sessions, and submitted sheets are
rejected. `POST /api/v1/sessions/{id}/attendance/mark-all-present` uses the same
checks and writes every eligible unmarked student in the whole class, regardless
of roster search or page. It skips existing and ineligible rows and reports the
counts. The UI requires confirmation and resolves pending manual edits first.

Verification: `AttendanceFoundationTests` passed on H2 and disposable PostgreSQL
17, including all statuses, validation/rollback, retry, role and branch access,
whole-class pagination, and a save-versus-cancel race. The full backend test suite
and frontend suite passed. `npm run build` passed with the existing initial-bundle
size warning. A separate disposable PostgreSQL backend and Angular server were
used for live desktop and 390px mobile checks. A Late mark with check-in,
minutes, and remarks was saved through the browser and displayed as a read-only
draft; the isolated services and data were removed after verification.

No Phase 8.2 migration was needed; Phase 8.1's V16 table is used. Submission,
corrections, overdue warnings, and QR scanning remain later Phase 8 work.
