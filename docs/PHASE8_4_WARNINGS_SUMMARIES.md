# Phase 8.4 — Overdue warnings and attendance summaries

The attendance sheet shows a **Payment overdue** warning beside a student only
when that enrollment has a positive overdue balance. The amount sums the
enrollment's charges due before today in the configured school time zone,
excluding paid, waived, and cancelled charges. A lecturer sees only this total
and its currency, never charge lines, discounts, waivers, or payment history.
The warning does not change attendance eligibility or disable marking.

The sheet's whole-class summary now breaks eligible saved marks into Present,
Absent, Late, and Excused counts. Like the existing eligible/marked/unmarked
totals, the breakdown is unaffected by roster search and pagination. Historical
marks for currently inactive enrollments remain visible in their rows but are
not counted as eligible marks. Cancelled and rescheduled sessions have zero
operational counts.

The existing attendance-sheet API carries both additions. Overdue amounts are
calculated in one grouped query for the current roster page; the summary uses
a grouped status count. No database migration or new endpoint was needed.
Attendance percentages and broader incomplete-sheet views remain in 8.7.

Verification on 8 October 2026: the full H2 backend suite, 189 frontend tests,
and the frontend production build passed. The focused attendance integration
suite also passed against a fresh disposable PostgreSQL 17 database, removed
after testing. Tests cover due-date boundaries, settled/waived/cancelled and
zero-payable charges, a second enrollment for the same student, lecturer-safe
responses, class-wide counts across search and pagination, inactive historical
marks, and cancelled sessions. The build still reports the existing initial
bundle warning (1.16 MB versus a 1.10 MB warning budget). Commands included
`./mvnw -q test`, the focused PostgreSQL test run, `npm test -- --watch=false`,
`npm run build`, and `git diff --check`.
