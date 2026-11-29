# UI Requirements

## 1. Design Direction

Use the supplied IHM Hotel School logo and a professional education-management style.

Theme:

- Primary gold: `#B0852C`
- Secondary brown: `#AD6715`
- Charcoal: `#292929`
- Light background: `#FDFDFD`
- Border grey: `#E5E5E5`

Requirements:

- English only
- Responsive desktop, tablet, and mobile layout
- Accessible labels and keyboard navigation
- Visible focus states
- Clear loading, success, empty, warning, and error states
- Avoid large gold background areas
- Use status badges consistently

## 2. Main Layout

Apply the shared spacing and data-grid rules in [UI_STANDARDS.md](UI_STANDARDS.md)
to every new phase. The application shell controls the outer content width.

Desktop:

- Left navigation sidebar
- Header with active branch, user, and logout controls
- Main content area
- Breadcrumbs where useful
- The sidebar and header stay in place; only the main content area scrolls, and a new page opens at the top

Mobile:

- Collapsible navigation drawer
- Compact header that stays at the top while the page scrolls
- Touch-friendly controls
- Tables converted to cards or horizontal scroll where needed

Branch behaviour:

- If the logged-in user has one available branch, select it automatically and show it as read-only text.
- If the logged-in user has multiple available branches, show an active-branch selector in the header.
- Persist the selected branch and restore it only while the user is still authorized for that branch.
- Refresh branch-specific data after the active branch changes.
- Super administrators can switch between active branches.
- The branch selector updates as soon as a branch is created, renamed, activated or deactivated, with no page reload.
- When the Users list is empty with no other filters, name the selected branch and, for a super administrator, say they can still work in it (decision 29).

## 3. Login Page

Include:

- IHM logo
- Username
- Password
- Show/hide password
- Login button
- Validation messages
- Generic authentication error
- Loading state

Do not reveal whether a username exists.

## 4. Navigation by Role

### Administrator

- Dashboard
- Branches
- Users
- Courses
- Batches
- Students
- Enrollments
- Sessions
- Attendance
- Fees
- Payments
- Reports
- Audit, when authorized
- Settings

### Lecturer

- Dashboard
- My Batches
- My Sessions
- Attendance
- Attendance Reports
- Profile

Do not show financial navigation to lecturers.

## 5. Administrator Dashboard

Cards:

- Active students
- Active batches
- Today's sessions
- Today's attendance percentage
- Fees collected this month
- Outstanding amount
- Overdue amount

Sections:

- Students absent today
- Overdue students
- Recent payments
- Upcoming sessions
- Sessions awaiting attendance

Every item should link to a filtered detail page.

## 6. Lecturer Dashboard

Cards:

- Assigned batches
- Today's sessions
- Upcoming sessions
- Sessions awaiting attendance

Sections:

- Frequently absent students
- Attendance percentage by batch

Financial information is limited to overdue warning details on attendance views.

## 7. Course Pages

### Course List

Columns:

- Course name
- Short code
- Status
- Number of batches
- Actions

Features:

- Search
- Status filter
- Add course
- Edit
- Activate/deactivate

### Course Form

Fields:

- Name
- Short code
- Description
- Status

## 8. Batch Pages

### Batch List

Columns:

- Batch number
- Course
- Branch
- Start date
- End date
- Duration
- Status
- Lecturer count
- Student count
- Actions

Filters:

- Branch
- Course
- Status
- Date range
- Search

### Batch Create/Edit Wizard

Step 1: General details

- Branch
- Course
- Duration months
- Status
- Start date
- End date
- Batch number
- Remarks

For new batches, enter only a positive whole batch number. Show the start-date
year and selected course short code as a non-editable prefix, with a preview of
the complete identifier. For example, entering `2` for PB starting in 2026 produces
`2026/PB02`. Pad to at least two digits, normalize redundant leading zeroes, and
retain numbers above 99. Recalculate the preview when the course or start year
changes; do not use today's year as a substitute for an unselected start date.
Missing/invalid inputs cannot produce a savable identifier. Continue submitting
the full batchNumber through the existing API; server authorization, validation,
and global uniqueness constraints remain in force. Editing keeps the existing
full-number field and never regenerates historical numbers from course/date edits.

Duration and status appear before the start/end date row. For new batches, a
valid start date and positive whole-month duration automatically suggest an
inclusive end date. Use the day before the corresponding day N months later;
if that end day exceeds the target month's length, use its final day.
Examples: 1 July + 6 months → 31 December; 15 July + 6 months → 14 January;
31 January + 1 month → 28 February (29 in a leap year).

The end date remains editable. Changing it manually stops automatic updates;
"Use calculated end date" explicitly restores them. Loading an existing batch
preserves its saved end date, including when its start date or duration changes,
until that action is selected. Invalid/missing inputs clear only automatically
calculated dates. Existing date-order validation still applies. Adjusting the end
date does not change duration, fee-installment count, or examination due date.
All dates in the batch wizard accept typed DD/MM/YYYY values as well as calendar
selection. Reject invalid dates instead of interpreting them as US month/day dates
or rolling them into the next month.

Step 2: Fee plan

- Registration fee
- Total course fee
- Examination fee
- Monthly due day
- Examination due date
- Installment preview

Step 3: Schedule

- Regular or manual mode
- Weekly patterns for regular mode
- Session preview
- Excluded dates

Step 4: Lecturer assignments

- Select one or more lecturers
- Assignment dates

Step 5: Review and save

Do not generate student charges until enrollment.

## 9. Student Pages

### Student List

In Phase 5, show Photo, Full name, NIC, Contact number, Status, and Actions.
Active-enrollment counts and registration-number search begin in Phase 6 when
enrollment data exists.

Columns:

- Photo thumbnail
- Full name
- NIC
- Contact number
- Active enrollments
- Status
- Actions

Search by:

- Name
- NIC
- Contact number
- Registration number

### Student Form

Fields:

- Full name
- NIC with uppercase alphanumeric input
- Contact number as exactly 10 digits
- Alternative contact as exactly 10 digits when provided
- Email
- Address
- Date of birth
- Gender dropdown with Male, Female, Other, and Not specified options
- Photo
- Remarks

When NIC matches an existing student:

- Block duplicate creation
- Show the existing student
- Offer to open the record or create a new enrollment

### Student Profile

Phase 5 provides the Overview and photo-management content. Enrollment,
Attendance, Fees and payments, and Audit summary tabs are added only when their
underlying product phases are implemented.

Tabs:

- Overview
- Enrollments
- Attendance
- Fees and payments, administrator only
- Documents or photo
- Audit summary, authorized users only

### Student Card — Phase 6 implementation in progress

Provide administrator-only card actions from the student profile and successful
enrollment confirmation: Issue card, Preview, Print, Download PDF, Email PDF, and
Cancel/Replace card. Show the active card and issuance/replacement history. Require
confirmation and a reason for cancellation/replacement; explain that the old QR
will stop working. Reprinting retains the current credential.

Use the two-sided wallet-card design in the
[card and delivery plan](STUDENT_CARDS_QR_AND_DELIVERY_PLAN.md#card-design-and-handover):
logo, school name, Student ID label, student name, optional photo, human-readable
identifier, large QR, and school contact/return instructions. Keep photos optional
and exclude NIC, address, financial data, and batch registration numbers.

Use the stored full-size student photo for the card preview and printable PDF;
the list thumbnail is too small for an enlarged card portrait. Show the portrait
as a square crop in both the on-screen and printable card fronts.
Print/PDF handover is the default; offer optional email after staff check the saved
student address. Show absent-address, unconfigured-service, queued, provider-accepted,
and failed/retry states accurately. Card rendering/email failures must leave the
successful enrollment visible and allow retry without enrolling again.

### Lecturer Batch Roster — implemented in Phase 6

Lecturers can open Batches and view students only in currently assigned batches.
The roster shows student name, registration number, enrollment date, and status.
It provides no edit controls, NIC, contact details, remarks, or fee information.
Administrators retain their full student and enrollment management screens.

## 10. Enrollment Pages

The enrollment list follows the shared filter-card pattern: registration number,
student, or batch text search; enrollment status; `Apply filters`; and `Reset`.
The active branch comes from the shell. A student or batch link can scope the list;
Reset retains that scope and `Show all` removes it.

### Enrollment Form

- Search or create student
- Select branch
- Select course batch
- Enrollment date
- Remarks
- Fee summary
- Generated-charge preview
- Confirmation

After save, show:

- Registration number
- Enrollment details
- Generated charges
- Student card issuance or access to the existing student-level card (Phase 6)

### Batch Student List

Columns:

- Registration number
- Photo
- Student name
- NIC
- Contact number
- Enrollment status
- Attendance percentage
- Payment status badge for administrators
- Overdue warning for lecturers
- Actions

## 11. Session Pages

### Session Calendar/List

Views:

- Calendar
- List

Filters:

- Branch
- Batch
- Lecturer
- Date range
- Status
- Attendance state

### Session Generation

For regular schedules:

1. Show weekly patterns.
2. Select generation date range.
3. Optionally exclude dates.
4. Preview proposed sessions.
5. Show duplicates and conflicts.
6. Confirm generation.

Phase 7.5 implements this as an admin-only batch schedule page, linked from
regular batches. Weekly patterns use the shared Material grid on desktop and
cards on mobile. Pattern create/edit uses a reactive dialog with weekday,
start/end times, optional lecturer and classroom, and active/inactive status.
An active pattern can be deactivated after confirmation; saved sessions remain.
The preview accepts at most 366 inclusive days within the batch and optional
excluded dates. It shows new, kept and conflicting rows before the admin confirms
generation. Conflict, empty and expired previews cannot be submitted; editing a
pattern, changing the range or changing exclusions requires a fresh preview.
Dates entered in the form use DD/MM/YYYY. Manual and retired batches explain why
generation is unavailable. Phase 7.6 adds the admin Class sessions page: a
bounded month grid and server-paginated list for the active branch, with batch,
lecturer, date and status filters. Staff can create one-off sessions in either
schedule mode and edit, cancel or reschedule eligible sessions. Cancellation and
rescheduling require reasons; a replacement links to its original. A month too
large for the calendar shows a prompt to narrow the batch or use the list rather
than an incomplete calendar. Phase 7.7 opens the same Class sessions page to
lecturers, limited by backend authorization to currently assigned batches.
Lecturers can manage eligible scheduled sessions in those batches, including
co-taught and unassigned classes. The Batches menu and dashboard link to the
page; weekly-pattern editing and generation stay administrator-only. If an
assignment is revoked while the page is open, clear inaccessible details and
show the access error.

Each held class shows its attendance state on the calendar, in the list
(Attendance column, mobile cards) and in the session details: "✓ Attendance
submitted" (green) once its sheet is submitted, or "Attendance pending" (amber)
for a class dated today or earlier that is not yet submitted. The calendar uses
the short labels "✓ Submitted" and "Pending" with a matching coloured edge.
Future, cancelled and rescheduled classes show no attendance state. The state is
read from the sheet's submission time, not from the session status (decision 28).
Filtering by attendance state is not implemented yet.

### Session Form

Fields:

- Batch
- Date
- Start time
- End time
- Lecturer
- Topic
- Classroom
- Remarks

Actions:

- Save
- Cancel session
- Reschedule
- Open attendance

Cancellation requires a reason.

## 12. Attendance Screen

Phase 8.2 provides the class-session link, searchable paginated roster,
individual draft marking, and whole-class Mark All Present. Phase 8.3 adds
whole-class counts, final submission, confirmed draft corrections, and
administrator-only corrections after submission. Unsaved new marks remain
while paging or searching and trigger a leave warning. Overdue warnings and
QR controls remain later Phase 8 work.

Header:

- Course
- Batch
- Session date and time
- Lecturer
- Topic
- Attendance completion status

Toolbar:

- Mark all present
- Reset unsaved changes
- Save draft
- Submit attendance
- Search student

Student row/card:

- Photo
- Registration number
- Name
- Status selector
- Check-in time when Late
- Late minutes when Late
- Remarks
- Overdue warning when applicable

Overdue warning:

- Clear red or amber badge
- Text: `Payment overdue`
- Total overdue amount
- Does not disable attendance controls

Submission:

- Confirm before changing a saved mark
- Show whole-class status counts and require explicit confirmation to mark remaining unmarked eligible students as Absent and submit; preserve existing marks
- Require at least one eligible enrollment, the class date to have arrived, and no unsaved edits; allow an explicitly confirmed all-Absent class
- Require an administrator reason for corrections after submission
- Display success confirmation

### Attendance overview — Phase 8.7

`/attendance` (navigation: **Attendance**) is available to administrators and
lecturers; lecturers see only currently assigned batches. Shared filters: batch,
date range and, for mark views, student name or registration number. Views:

- **Incomplete sheets** (default): held classes, today or earlier, that are not
  cancelled or rescheduled and not yet submitted, oldest first, with marked versus
  eligible counts and an Open attendance link.
- **Absent** and **Late**: saved marks with class, student, batch, late minutes or
  check-in time, remarks, and whether the sheet is a draft or submitted.
- **Attendance %**: requires a batch. Shows batch totals, submitted / awaiting /
  cancelled-or-rescheduled session counts, and per-student Present, Late, Absent,
  Excused, Not marked and percentage. The calculation rule is always shown.

No financial information appears in any view.

### QR Scanning — Phase 8.6

Add Scan student cards to the selected session's attendance sheet. Keep its batch,
date, time, and lecturer visible. Offer staff-camera and USB QR scanner input, plus
manual marking for forgotten cards or failed scans. Explain camera permission and
provide a useful fallback if denied or unsupported.

Show name and available photo to the supervising staff member. Announce successful
server-confirmed saves, Already marked, unrecognized/revoked card, ineligible/wrong
batch, cancelled session, and save failures without disclosing unauthorized data.
Restore scanner input focus after each result and support keyboard operation.
Do not rely on sound or color alone.

The scanner pauses after each server result for staff to check identity, then
continues on Scan next. A separate print view shows up to 100 students per
numbered part for advance paper backup and omits financial details. The phone
camera must use HTTPS or localhost; physical USB verification is pending.

Scans save Present with check-in time; staff review Late/Absent/Excused through
existing controls. Repeat scans do not overwrite recorded statuses. Unscanned
students stay unmarked until review, and final submission includes saved scans.
Overdue warnings remain staff-only and do not disable scanning. Both scheduling
modes use this same workflow. Never display success before server confirmation.

## 13. Fee and Charge Pages

### Enrollment Fee Account

Summary:

- Total original fees
- Discounts
- Waivers
- Paid
- Outstanding
- Overdue

Charge table:

- Type
- Description
- Due date
- Original amount
- Adjustment
- Payable amount
- Status
- Actions

Actions for administrators:

- Apply discount
- Apply waiver
- Record payment
- View receipt

### Discount/Waiver Dialog

- Type
- Fixed amount or percentage
- Calculated result
- Reason
- Approver
- Confirmation

## 14. Payment Screen

Workflow:

1. Select student enrollment.
2. Display unpaid charges.
3. Select one or more full charges.
4. System calculates total.
5. Select payment method.
6. Enter reference when applicable.
7. Add remarks.
8. Confirm.
9. Generate receipt.

Do not provide an amount field that permits partial payment.

### Receipt Screen

Include:

- IHM logo
- Branch
- Receipt number
- Student
- Registration number
- Batch and course
- Payment date
- Payment method
- Settled charges
- Total
- Received by
- Print button
- PDF download
- Email PDF action for authorized administrators (planned Phase 10)
- Saved student recipient shown for checking before send; missing-address and
  unconfigured-service explanations with print/download still available
- Delivery status and audited retry/resend; provider acceptance is not confirmed delivery

Sending failures leave the successful payment and receipt visible. Retry delivery
without posting another payment or allocating another receipt number. Show voided
receipt status clearly and do not resend a stale PDF that hides a void.

## 15. Reports UI

Common report controls:

- Branch
- Course
- Batch
- Student
- Lecturer where relevant
- Date range
- Status
- Search
- Apply filters
- Reset
- Export PDF
- Export Excel
- Print

Show active filters in exported reports.

## 16. Status Presentation

Recommended badge meanings:

- Active / Paid / Present: success
- Due / Late / Warning: warning
- Overdue / Absent / Cancelled: danger
- Upcoming / Excused / Draft: neutral or info
- Completed: success or charcoal

Do not rely on color alone. Include readable text and icons where appropriate.

## 17. Confirmation and Error Behaviour

Require confirmation for:

- Session cancellation
- Session rescheduling when attendance exists
- Attendance overwrite
- Enrollment cancellation
- Applying waivers
- Payment submission
- Payment voiding
- User deactivation

Errors should explain:

- What failed
- Which field needs correction
- Whether the action can be retried

Never show raw stack traces.

### Attendance printing

Attendance sheets provide separate **Print saved attendance** and **Print blank
paper roster** actions. Saved printing shows persisted statuses, remarks, missing
marks, draft/submitted context and whole-class counts. Unmarked students must
not be labelled Absent. Both modes exclude financial data and load at most 100
students per numbered part; staff print each part separately. The print table
retains horizontal scrolling on narrow screens to preserve column alignment.

## 18. Help

Pilot P.1 adds a Help page (`/help`) for every role, last in the side menu. It
opens with a three-step class-day route (find, mark, submit) linking to the
guides. Guides are grouped by task with a one-line description, open on tap, and
show numbered steps as a joined trail. On-screen labels written in curly quotes
appear as button-like chips; tips sit in a "Good to know" box; problems use an
amber edge with the fix below. Keep guide text to about 68 characters per line. A link with `?topic=<id>` opens that guide and scrolls it into view.
Screens link to the relevant guide where staff are likely to need it: the
attendance sheet ("How to take attendance") and the card scanner ("Scanning
problems?"). Help never shows fee amounts. Content lives in
`frontend/src/app/help/help-content.ts` and must be updated when a referenced
label changes. Pilot P.2 adds administrator guides, shown only to `ADMIN` and
`SUPER_ADMIN` users ahead of the attendance guides, with "A new student in 3
steps" as their top route. Each role sees the first route in `HELP_QUICK_PATHS`
that matches it.

## 19. Scan feedback

After each card scan the scanner plays a short generated tone and vibrates
(decision 31): a rising two-note chirp when the mark is saved, one soft note when
the student was already marked, and a low buzz when there is a problem (card not
readable, not valid for this class, class closed, or save not confirmed).
Vibration works on Android; iPhones ignore it. A **Sound on / Sound off** button
in the scanner turns the tones off on that device; vibration continues. Audio is
unlocked by the tap that starts scanning, because phones block sound until the
user taps.

## 20. Installable app

Staff can add the system to a phone or computer home screen (decision 32). It
opens full screen as "IHM School" with the school logo as its icon, a charcoal
status bar and the light page colour while loading. Icons are in
`public/icons/`, including padded "maskable" versions so Android's round crop
keeps the whole logo. There is no offline mode: the app still needs internet.
The Help guide "Add the app to your phone" gives the Android (Chrome) and
iPhone (Safari) steps.

## 21. Daily dashboard

The dashboard (decision 33) is the first page after sign-in. It shows:

- A greeting with the user's first name, today's date and the active branch.
- A week strip beside the greeting: today (in charcoal) and the next six days,
  each with its date and one gold bar per class (a number when there are more
  than four). Cancelled and rescheduled classes are not counted.
- **Today's classes**: a full-width band of class cards in start-time order.
  The cards share the width, so one class or six always fill the row; a wide
  card lays out in one line. Each shows its time, batch, course, room and (for
  administrators) lecturer, plus one state: Submitted, In class now, Take
  attendance, Later today, or Cancelled / Rescheduled, with a matching colour on
  its left edge. Every class except cancelled ones opens its attendance sheet.
- Below it, three lists side by side at equal height, each with at most five
  rows and its link at the bottom (two lists for lecturers, who have no
  enrollments; they stack on narrower screens):
- **Coming up**: the next five classes after today, with a link to the
  timetable.
- **Waiting for attendance**: earlier classes whose attendance was not
  submitted, oldest first, five at a time with the total and a link to the
  Attendance page.
- **New enrollments** (administrators only): the five most recently added, each
  opening the enrollment.
- The role-based workspace shortcuts below.

All dashboard panels share the gold top edge of the workspace cards. Each
panel loads on its own, with its own loading text, empty message and error
with "Try again". The page reloads when the active branch changes. Count cards
and finance figures from §5 and §6 come in Phase 11.

