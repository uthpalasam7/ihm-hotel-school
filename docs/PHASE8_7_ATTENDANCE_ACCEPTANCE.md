# Phase 8.7 — Attendance acceptance

Status: implemented on 28 November 2026 and accepted by the user on 29 November 2026.

## What changed

A new **Attendance** page (`/attendance`) is available to administrators and to
lecturers with current batch assignments. It has three operational views plus
percentages, and shared filters for batch, date range and student.

- **Incomplete sheets** (default view) lists held classes, dated today or earlier
  and not cancelled or rescheduled, whose attendance has not been submitted. Each
  row shows marked versus eligible students and links to the sheet.
- **Absent** and **Late** list saved marks with class, student, batch, late
  minutes or check-in time, remarks, and whether the sheet is a draft or submitted.
- **Attendance %** shows one batch at a time: batch totals and per-student
  Present, Late, Absent, Excused, Not marked and percentage.

The calculation is shown on screen and in the API response:

```text
Attendance % = (Present + Late) ÷ (Present + Late + Absent) × 100   (one decimal place)
```

- Only submitted sheets count (decision 28). Drafts and held but unsubmitted
  classes are excluded and listed as incomplete.
- Excused is excluded from both the numerator and the denominator, and is reported
  separately (assumption 7).
- Cancelled and rescheduled sessions are not counted. They are shown as
  "not counted" next to the batch totals.
- A student with nothing counted shows "No counted marks", not 0%.
- "Not marked" counts submitted classes since enrollment with no saved mark (from
  sheets submitted before the 4 November absent-on-submit change). It never
  lowers a percentage. It is shown only for active enrollments.

No financial information is returned or displayed. Access uses the same branch
and current-assignment rules as Class sessions. A lecturer whose assignment has
ended loses access immediately.

## Phase 8 acceptance criteria (ACCEPTANCE_CRITERIA.md §7)

| Criterion | Evidence |
| --- | --- |
| Lecturer sees only assigned batches | `viewsRequireBranchAndCurrentAssignmentAndScopeLists`; existing sheet/scan tests |
| Sheet lists eligible enrolled students; Mark All Present; Absent/Late/Excused; late details | Existing 8.2–8.3 tests; the new workflow test uses Mark All Present, corrections and Late minutes |
| One record per enrollment and session | V16 unique constraint and existing tests; scan repeat in the workflow |
| Cancelled sessions do not affect percentages | Workflow test: cancelled class appears in `excludedSessionCount` only |
| Historical changes audited | Existing 8.3 correction/submission audit tests |
| Overdue warning shown and never blocks attendance | Existing 8.4 tests; overview views expose no financial fields |
| Camera/USB scan for a selected session, manual marking retained | 8.5/8.6 tests; the workflow test combines a camera scan with manual marks in one class |
| Valid/repeated/revoked/unauthorized scans handled safely; no false success | Existing 8.5/8.6 tests |
| Unscanned students require staff review | Workflow: unscanned students become Absent only through confirmed submission |

The end-to-end workflow test (`fullManualAndScanWorkflowProducesStatedPercentagesAndViews`)
covers one batch with four students and five classes:

- a QR camera scan plus a manual Late mark, followed by confirmed absent-on-submit;
- a Mark All Present class with corrections to Absent and Excused, then submitted;
- a cancelled class;
- a draft-only class;
- a future class.

It asserts batch 50.0% and per-student results of 100.0%, 50.0%, 0.0% and 0.0%.
It also checks the Excused exclusion, the cancelled-session exclusion, the
draft-only class being listed as incomplete, the absent/late rows, the effect of
search and the date range, and that no financial data appears.

## Files changed

Backend:

- `attendance/AttendanceOverviewService.java`, `AttendanceOverviewController.java` (new)
- `attendance/dto/BatchAttendancePercentagesResponse`, `AttendancePercentageRowResponse`,
  `AttendanceRecordRowResponse`, `IncompleteSessionResponse` (new)
- `attendance/AttendanceRepository.java`: specification support and grouped aggregate queries
- `session/SessionService.java`: the batch read scope is extracted as `readableBatch(...)`
  and `listReader(...)` for reuse; session list behaviour is unchanged
- `test/.../attendance/AttendanceOverviewTests.java` (new, 4 tests)

Frontend:

- `attendance/attendance-overview.component.{ts,html,scss,spec.ts}` (new)
- `attendance/attendance.models.ts`, `attendance.service.ts`, `attendance.service.spec.ts`
- `app.routes.ts` (`/attendance`), `dashboard/shell.component.ts` (Attendance navigation item)
- `dashboard/shell.component.spec.ts`: the lecturer navigation now expects
  Attendance, as AGENTS.md §6 lets lecturers mark and view attendance for assigned batches

Docs: IMPLEMENTATION_PLAN, README, BUSINESS_RULES, UI_REQUIREMENTS, API_SPECIFICATION,
DECISIONS_AND_ASSUMPTIONS (decision 28), and this report.

No database migration was needed. No dependency changes were made.

## Verification (28 November 2026)

- Backend full suite: 218 tests, 0 failures, 0 errors, 0 skipped (`./mvnw -q test`, H2).
  - A first run with the root `.env` loaded failed in `EnrollmentControllerTests`.
    The SMTP settings in `.env` make the "no sender configured" test receive 202
    instead of 503, and its leftover rows then broke that class's cleanup.
  - That failure is unrelated to this phase and existed before it. Run the suite
    without the `IHM_MAIL_*` variables, or make that test independent of the
    environment.
- Focused `AttendanceOverviewTests`: 4/4 passed.
- Frontend: 214 tests passed (`npm test -- --watch=false`), including 9 new tests; 215 after the live-check fix.
- Production build passed (`npm run build`). The existing initial-bundle warning
  is unchanged at 1.16 MB against the 1.10 MB budget, because the new page is lazy-loaded.

Live check (28 November 2026). The local app was started with `./dev.sh`, the
user signed in as the super administrator in their own Chrome, and the page was
reviewed read-only. No records were changed.

- All four views loaded. The local data had one batch (2026/CK04) with two
  students and one submitted class with one Present mark, so the Incomplete,
  Absent and Late views were correctly empty.
- Attendance % showed the batch at 100.0%, Uthpala Samarakoon at 100.0%, and
  Kasun Samarakoon as "No counted marks" with 1 not marked. This matches the
  database.
- The phone-width layout (about 600 px, Chrome's minimum window) showed
  readable student cards with no clipped content.

Two issues found and fixed during the live check:

1. The calculation note was missing the shared guidance icon and wrapper, so its
   heading was squeezed into a narrow column. The markup now matches the shared
   `.ihm-guidance` pattern.
2. Picking a batch suggestion before pressing **Apply filters** showed "No students
   in this batch". Results and the "Select a batch" prompt now follow the applied
   batch only. A regression test was added.

After the fixes, all 215 frontend tests passed and the production build passed.

Not verified: the suite was not run against PostgreSQL. The new JPQL avoids
nullable-parameter checks: open-ended date ranges use fixed bounds.

## Assumptions and remaining limitations

- Submitting a sheet does not change the session status to Completed. Submission
  (`attendanceSubmittedAt`) is the completion signal used here.
- The per-student attendance-percentage column on the Batch students page
  (UI_REQUIREMENTS §10) is not added. `GET /students/{id}/attendance` and
  `GET /enrollments/{id}/attendance-summary` remain unimplemented.
- PDF and Excel export and the full attendance report catalogue remain Phase 12 work.
- Pilot guidance (decision 27: in-app Help, enrollment and lecturer guides) is still planned work.

## Acceptance (29 November 2026)

The user completed a full walkthrough of every implemented feature with each role
(super administrator, administrator, lecturer) and accepted Phase 8. Walkthrough
feedback was fixed and committed separately:

- `7b9affc`: branch picker refreshes after branch changes; clearer empty Users
  list; super admin "Home branch" label (decision 29)
- `b0df038`: side menu and header stay fixed; only page content scrolls
- `4e7093b`: batch filters open as a searchable dropdown; session details scroll
  into view and back
- `b578dba`: side menu order matches UI_REQUIREMENTS §4
- `2314ed9`: Attendance is highlighted in the menu on attendance sheets
- `4a6db7c`: Class sessions shows each held class's attendance state

