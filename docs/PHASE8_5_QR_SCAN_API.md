# Phase 8.5 — QR attendance scan API

Authenticated staff send a card token to a selected class session using
`POST /api/v1/sessions/{sessionId}/attendance/scans`. The server checks the
session's branch and lecturer assignment before resolving the token. It then
locks the student and rechecks the card, so replacement and a scan cannot both
accept the old token after replacement. Only the selected batch's currently
eligible enrollment is used. New scans require the class date in the school
time zone and an unsubmitted SCHEDULED or COMPLETED session.

A successful new scan saves one `PRESENT` draft with server check-in time,
original staff actor/time, and `QR_CAMERA` or `QR_USB_SCANNER` capture source.
V17 backfills existing attendance as `MANUAL`; future manual marks remain
`MANUAL`. The capture method comes from the client and is not proof of which
physical device was used. Repeat scans/ return `ALREADY_MARKED` with the saved
status and never overwrite Late, Absent, Excused, or Present. A repeat remains
read-only after submission or the class date. Corrections and final submission
still use the Phase 8.3 workflow.

Responses contain minimal student identity, an authorized thumbnail URL if
available, the enrollment-specific overdue warning, and minimal mark details.
Unknown, revoked, or wrong-batch cards receive a generic error without student
details. The token is only accepted in the request body and is not returned.
The authenticated camera/USB interface and real-device checks belong to 8.6.

## Verification (8 October 2026)
`-`
- `./mvnw -q test` passed on H2, including the 25 attendance foundation and scan tests.
- The same 25 focused tests passed on disposable PostgreSQL 17, which applied and validated all 17 Flyway migrations. The database check rejects invalid capture sources.
- `npm test -- --watch=false` passed (189 tests), and `npm run build` passed. The build reports the existing initial-bundle budget warning (1.16 MB versus 1.10 MB).
- Scan tests cover the selected enrollment across two batches, authorized lecturer response fields, date and status rules, retries, card revocation/replacement, access changes, and races with manual marking, submission, cancellation, and replacement.
