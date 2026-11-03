# Phase 8.6 — QR scan UI and paper backup

**Status: Complete.** The user confirmed testing and approved completing this
sub-phase on 4 November 2026, after the scanning, printing and attendance
submission follow-ups. This is user acceptance; individual device models and
a per-device test log were not supplied. Earlier pending-check notes below are
historical. School equipment details remain tracked in the Phase 6 rollout
checklist and Phase 14 release review.

**Next: Phase 8.7 — Attendance acceptance:** percentages, absent/late/incomplete
session views and full manual-plus-scan workflow acceptance tests. Phase 8 as a
whole is not yet complete.

The selected class attendance sheet now offers **Scan student cards**. Staff
choose a phone camera or a keyboard-mode USB 2D scanner. The QR reader loads only
when the camera starts. The panel pauses after each decoded card, sends one
session-scoped request, and displays the student identity and restricted overdue
warning only after the server replies. **Scan next** resumes the camera or
restores USB input focus. Already-marked results show the existing status and do
not claim a new save. Manual roster marking remains available.

Scanner tokens stay transient in component memory and request bodies. They are
cleared after a confirmed response or dismissal. If the network result is
uncertain, **Retry save** reuses the token until resolved; the API's duplicate-safe
response prevents overwriting an existing mark. Unknown cards get a generic
message. A 403 closes the panel and clears class details. Camera tracks stop on
mode change, close, and navigation. Camera access needs HTTPS or localhost and
browser permission.

**Print paper roster** opens an authorized, print-friendly view of the selected
class. It loads 100 students per part using the existing attendance-sheet API.
Staff can move through and print all numbered parts before class. The paper
version shows names and registration numbers with blank mark/remarks columns,
and no overdue or payment details. After an outage, staff enter paper marks in
the existing manual workflow and check for already saved records.

No new backend endpoint or migration was added. Physical phone-camera checking
is planned with a real printed or digital card. A physical USB scanner is not
available yet; keyboard-mode behavior is covered by automated tests and its
real-device acceptance remains pending.

## Verification (8 October 2026)

- `npm test -- --watch=false`: 202 tests passed, including request-body privacy,
  camera lifecycle and denial, USB input/Enter/focus, retries and conflicts,
  branch-protected printing, and no financial details on the paper roster.
- `npm run build`: passed with the pre-existing initial bundle budget warning
  (1.16 MB versus 1.10 MB). The QR decoder is in a separate lazy chunk.
- The local app was not running for a live layout check. Desktop/mobile and
  actual phone-card checks remain for the school's hands-on acceptance; physical
  USB acceptance remains pending until a scanner is available.

## Saved attendance print follow-up — 3 November 2026

The attendance sheet now offers **Print saved attendance** alongside **Print
blank paper roster**. Saved printing uses the same branch/assignment-authorized,
100-student paginated roster API, with `mode=saved` retained between parts. It
shows saved Present/Absent/Late/Excused marks, remarks, explicit Unmarked or Not
eligible labels, whole-class totals, and draft/submitted context. Unsaved edits
are not included. Unmarked does not mean Absent. Financial details remain absent
from both print modes. The blank roster remains available for offline marking.

No API or schema change was required. Browser printing continues to use the
existing A4 landscape layout and numbered parts. This is a session print view;
Phase 8.7 percentages and broader reports remain separate work.

Follow-up validation: `npm test -- --watch=false` passed all 203 tests, including
saved statuses/remarks, missing marks, financial privacy, blank cells, preserved
pagination mode and existing authorization coverage. `npm run build` passed
with the existing initial bundle warning (1.16 MB versus 1.10 MB); the first
restricted attempt exited without a diagnostic and the retry succeeded.
`git diff --check` passed. No new migration or backend change. Live browser
print-preview and physical print checks remain to be performed.


## Print layout correction — 4 November 2026

Removed the print page's separate 1100px width limit and automatic outer margins.
The application shell now controls its width and alignment, matching other pages;
the print component adds no outer margin or padding. The attendance-sheet action
reads **Print saved attendance**; only the browser print button reads **Print**. Blank paper roster remains a separate
action. Printed A4 layout and part navigation are unchanged.

## Theme integration — 4 November 2026

The print screen now uses the shared Academics page header, outlined session
and roster cards, `.ihm-data-grid` Material table, and shared status chips.
Back and Print actions sit in the page header; part navigation sits below the
roster. The shell continues to own content width and outer spacing. Print media
hides screen controls and card decoration, retaining the A4 landscape report.
The table scrolls inside its card on phones to preserve printable column layout.

Validation: all 203 frontend tests passed; production build passed with the
existing initial bundle warning; `git diff --check` passed. Browser rendering
was inspected with synthetic intercepted API data at 1440px and checked at
390px (no page overflow); print media hides screen actions. No real student
data was modified. Physical printing remains a manual check. No migration or
backend changes.

## Document preview refinement — 4 November 2026

Replaced the two screen-style cards with one paper document inside the shared
application header and width. Added school logo/report heading and document
footer; statuses use plain text and the table uses printable rules. Print media
retains this document layout while removing app controls and preview framing.
Desktop rendering inspected with synthetic data; 390px had no page overflow.
Print-media checks confirmed hidden actions and zero paper border/padding.

## Print document polish — 4 November 2026

Removed both offline-use and saved-mark instruction paragraphs from the document.
Saved reports retain a short Draft/Submitted label and attendance totals. Header
branding and logo align on the left; batch/course/date/time details align on the
right, stacking at phone widths. Added an explicit table perimeter to preserve
the bottom rule despite Material's last-row cell border reset. Browser inspection
with synthetic data confirmed the perimeter in screen and print media and both
instruction paragraphs absent. No API, business rule or migration changes.
