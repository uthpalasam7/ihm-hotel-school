# Pilot P.2 — Administrator guidance

Status: implemented on 29 November 2026. Awaiting the exit check: the
receptionist does the listed tasks from Help alone while the owner watches
(decision 30, Pilot Track P.2).

## Summary

The Help page (`/help`) now has an administrator section, shown only to `ADMIN`
and `SUPER_ADMIN` users. It uses the same design as the lecturer guide (P.1):
numbered step trail, on-screen labels as button-like chips, "Good to know" tips
and problem/fix lists.

Administrators see, in this order:

- **A new student in 3 steps** (top route): Register the student, Enroll them in
  a batch, Give them their card
- **Setting up a new batch:** First-time setup checklist; Create a batch; Set the
  weekly timetable
- **Students and enrollment:** Register a new student; Enroll a student in a
  batch; Give a student their card (issue, print, email, replace)
- **Classes and attendance:** Add, change or cancel a class; Check that
  attendance is complete; Correct submitted attendance
- **Staff accounts:** Create a lecturer account; Reset a password
- **Fixing common problems:** existing student found, batch not selectable when
  enrolling, card email not received, lecturer cannot see a class, "Add session"
  greyed out, every student shown as payment overdue
- Then the lecturer attendance guides from P.1, because administrators also
  mark attendance

Lecturers still see only the attendance guides and the "Your class in 3 steps"
route. The route shown is the first one in `HELP_QUICK_PATHS` that matches the
user's roles.

Every step uses labels copied from the current screens (students, enrollment,
student card, batches, weekly schedule, class sessions, users, attendance
sheet).

## Changed files

- `frontend/src/app/help/help-content.ts`: 12 administrator guides, group
  descriptions, and role-based quick paths (`HELP_QUICK_PATHS` replaces
  `HELP_QUICK_PATH`)
- `frontend/src/app/help/help-page.component.{ts,html}`: picks the quick path by
  role and shows its title
- `frontend/src/app/help/help-page.component.spec.ts`: 2 new tests

No backend change, migration or dependency change.

## Verification (29 November 2026)

- Frontend: 238 tests passed, no unhandled errors, exit code 0.
- Live check as super administrator: "A new student in 3 steps" at the top;
  the eight groups in the stated order; `?topic=setup-checklist` opens and
  scrolls to the checklist with label chips and tips.

## Assumptions and limitations

- The receptionist is expected to have the `ADMIN` role. Administrator guides do
  not cover branch or administrator-account management (super administrator
  only).
- Payments are not covered; they are not recorded until Phase 10.
- Not yet checked with the receptionist; that is the P.2 exit check.

## Correction (29 November 2026)

"Create a batch" listed the lecturer step before the schedule step. The batch form
runs General, Fees, Schedule, Lecturers, Review; the guide now follows that order
and names "Continue to schedule", "Continue to lecturers" and "Review batch".

## Next

P.3 — Production packaging: production Dockerfiles and compose stack, and the
environment-variable guide.
