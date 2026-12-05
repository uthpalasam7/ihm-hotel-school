# Decisions and Assumptions

## Confirmed Decisions

1. Each lecturer has an account.
2. Lecturers see only assigned course batches.
3. Sessions may be created manually.
4. Registration number belongs to the student's enrollment in a batch.
5. NIC is mandatory.
6. The first version includes attendance and student fees.
7. Fee types are registration fee, course fee, and examination fee.
8. Course fee is split across the duration months.
9. The system is accessible through the internet from multiple devices.
10. The interface is English only.
11. All identified attendance and fee reports are required.
12. The architecture supports multiple physical branches from the beginning.
13. The school initially has one branch.
14. Administrator selects the monthly due day for each batch.
15. Partial payments are not allowed.
16. Discounts and waivers are allowed. (Deferred until the school needs them, decision 37.)
17. Examination-fee due date is configurable per batch.
18. Overdue fees show a prominent warning but do not block attendance.
19. Sessions can be automatically generated from weekly schedules.
20. Sessions can also be manually added, cancelled, edited, or rescheduled.
21. Approved 20 September 2026: Phase 6 includes one student-level QR card across
    courses, printable/downloadable as a PDF, with optional card email.
22. Phase 8 includes supervised camera/USB QR attendance for the selected class
    session; manual attendance remains available. Biometric attendance is deferred.
23. Phase 10 includes optional receipt PDF email alongside printing and downloading.
24. Email is staff-triggered to the checked saved student address; missing email
    or delivery failure never blocks enrollment, attendance, or payment.
25. Card replacement revokes the old QR token without changing enrollments or
    attendance history. Card photos remain optional.
26. The roadmap remains 15 phases. These additions are planned, not implemented;
    see [the detailed plan](STUDENT_CARDS_QR_AND_DELIVERY_PLAN.md).
27. User guidance direction confirmed 3 October 2026: reduce repeated developer-led
    training through role-specific in-app Help, clear workflow steps and actionable
    empty/error states, a first-use administrator setup checklist, and short
    illustrated task guides. Use videos only where demonstration adds value.
    Train one school administrator to support staff and onboard new users.
    Prioritize Help, the enrollment guide, and the lecturer attendance guide for
    the proposed pilot after Phase 8; observe staff using test records and improve
    confusing screens or instructions. These are planned additions, not implemented.

28. Phase 8.7 (28 November 2026): an "eligible completed session" for attendance
    percentages is a Scheduled or Completed session whose attendance sheet has been
    submitted. Draft and unsubmitted held sessions are listed as incomplete and not
    counted. Unmarked sessions on historical submitted sheets are shown separately
    and not counted as Absent. The session status is not changed to Completed by
    submission. This can be changed by the project owner. Walkthrough feedback
    (29 November 2026): to make completion visible, Class sessions shows each held
    class's attendance state (submitted or pending), read from the submission time;
    the session status is still not changed.
29. Walkthrough feedback (28 November 2026): a `SUPER_ADMIN` account's assigned
    branches do not grant or limit access, because super administrators can work
    in every branch (AGENTS.md §6). The assignment is kept, still requires at least
    one branch, and is shown on the user form as a display-only "Home branch". It
    decides which branch's Users list shows the account and labels audit entries
    for changes to that account. The Users list still shows only users assigned to
    the selected branch, and its empty state names that branch and reminds a super
    administrator that they keep access to it.
30. Pilot before Phases 9–15 (29 November 2026): after Phase 8 acceptance, the
    system will be piloted with the school's next new batch, mainly for
    attendance. The project owner starts as administrator and hands day-to-day
    administration to the school receptionist (an `ADMIN` account, not
    `SUPER_ADMIN`) a few days later, so the pilot needs in-app Help for both
    lecturers and administrators.
    Overdue warnings stay as built: payments are not recorded until Phase 10, so
    every unpaid charge will show as overdue, and the owner accepts this.
    Hosting will be a rented cloud server. One school domain will serve both a
    planned public landing page (the main address) and this application on a
    subdomain (for example `app.<school-domain>`); the domain is not chosen yet.
    Card and later receipt emails will be sent from an address on that domain
    (for example `noreply@<school-domain>`), with SPF, DKIM and DMARC records set
    so they are not marked as spam.
    Only the deployment work the pilot needs (packaging, backups and restore,
    HTTPS) is brought forward from Phase 15; see the Pilot Track in the
    implementation plan. Paper attendance runs alongside for the first weeks.

31. Pilot extras (29 November 2026): before P.3 the owner asked for a dark theme
    and two small pilot improvements. The theme follows the device setting until
    the user taps the sun/moon button in the header, which switches between light
    and dark and is remembered on that device. Dark keeps the brand (warm charcoal surfaces, brighter gold). Printed
    attendance and the student card preview stay light. Queued next, in order: a
    beep and vibration on card scans, and installing the app on phones
    (home-screen icon and name). A simple daily dashboard (today's classes,
    classes awaiting attendance, recent enrollments) was also agreed and is an
    early slice of Phase 11.

32. Installable app (29 November 2026): staff can add the system to their phone's
    home screen as "IHM School", using the school logo as the icon. This uses a web
    app manifest only, with no service worker or offline cache. A cached copy of the
    app could keep running an old version after an update, and attendance must
    always be saved to the server while online, so offline use is not offered. The
    production server (P.3) must serve `manifest.webmanifest` as
    `application/manifest+json` over HTTPS; phones only offer to install a site
    served over HTTPS.

33. Daily dashboard (29 November 2026): the dashboard opens with a greeting and
    today's date and a week strip (today and the next six days, one gold bar
    per class), then "Today's classes" as a full-width band of class cards (each shows Submitted,
    In class now, Take attendance, Later today, or Cancelled/Rescheduled and links
    to its attendance sheet), three equal-height lists side by side: "Coming up"
    (the next five classes after today), "Waiting for attendance" (earlier classes not yet
    submitted, oldest first, five shown with the total), and, for administrators
    only, "New enrollments" (the five most recently added). The workspace
    shortcuts stay below. It reuses existing scoped endpoints (sessions list,
    incomplete-sessions report, enrollments list), so lecturers see only their
    assigned classes and no financial data. This is an early slice of Phase 11:
    the count cards, finance figures and database aggregations in Phase 11 are
    still to come.

34. Inactive branch assignments (30 November 2026): deactivating a branch does
    not remove existing user assignments to it. When a user's branches are
    replaced, a branch the user already holds may stay even if it is now
    inactive; only newly added branches must be active. The user form lists such
    assignments marked "Inactive" so an administrator can see and untick them,
    and an unticked inactive branch cannot be re-added.

35. Production packaging (3 December 2026): production runs as three Docker
    containers from `docker-compose.prod.yml` (project `ihm-prod`): nginx
    serving the built frontend and forwarding `/api/` to the backend, the
    Spring Boot backend as a non-root user, and PostgreSQL 17. Only nginx has a
    public port. The database and student photos live in named volumes. Real
    settings live in an untracked `.env.production`, and Compose refuses to
    start without the required secrets. The mail server is left out of the
    health status, because card email is optional. See
    [Deployment Guide](DEPLOYMENT.md).
36. Backups and restore (5 December 2026): `scripts/backup.sh` writes a
    `pg_dump` custom-format dump of the database and a tar archive of the
    student photos into a dated folder under `backups/`, checks that both can
    be read, and deletes folders older than 14 days (`IHM_BACKUP_KEEP_DAYS`).
    This answers open question 9 for the pilot. `scripts/restore.sh` replaces
    all data in a chosen Compose project and asks for typed confirmation.
    Student cards are not backed up as files; they are rebuilt from the
    database, the photos and `IHM_CARD_SECRET`, which is kept in the owner's
    password manager and never in a backup. The nightly schedule and the
    encrypted off-server copy are set up on the cloud server in P.5, because the
    storage destination depends on the hosting provider (open question 10).
37. Discounts and waivers deferred (5 December 2026): the school does not give
    discounts or waivers today, so Phase 9 and the discounts/waivers report
    in 12.7 are built only when the school needs them. The rules in AGENTS.md
    §19 stay as the design for that time. Every charge already stores a
    discount and waiver amount of 0, so nothing changes for charges or
    payments. After the pilot, work continues with Phase 10. Approved by the
    project owner.
38. Hosting and domain (5 December 2026): the pilot runs on one DigitalOcean
    Droplet in the Bangalore region (4 GB memory, 2 vCPU, about USD 24 a
    month), the closest region to Sri Lanka. 2 GB is too small to run and
    build the stack. The school registers a `.lk` domain in its own name with
    the LK Domain Registry, and the app is served on a subdomain such as
    `app.<domain>.lk`. Off-server backups go to low-cost object storage chosen
    in P.5. Hosting outside Sri Lanka is allowed under the Personal Data
    Protection Act when the data stays protected (HTTPS, encrypted off-server
    backups, staff-only access); the school confirms this before full use.
    Answers open question 10.

## Technical Decisions

1. Angular frontend.
2. Java 17 Spring Boot backend.
3. PostgreSQL database.
4. Flyway migrations.
5. JWT access and refresh tokens.
6. Docker Compose for local infrastructure.
7. LKR as initial currency.
8. Asia/Colombo as initial display timezone.
9. UTC timestamp storage.
10. Student-photo storage behind an abstraction.
11. In Phase 3, `ADMIN` users may manage lecturer accounts only within their assigned branches. `SUPER_ADMIN` remains responsible for branch management and for creating or changing `ADMIN` and `SUPER_ADMIN` accounts.
12. Student is a global identity record. Branch and lecturer scope is derived
    from enrollments beginning in Phase 6; Phase 5 Student Management is
    available to `SUPER_ADMIN` and `ADMIN` only.
13. Initial student-photo support accepts JPEG and PNG up to 5 MiB, re-encodes
    uploads, stores them behind an abstraction, and generates a thumbnail.

## Initial Business Assumptions

These assumptions may be changed by the project owner:

1. Registration fee is due on the enrollment date.
2. The first course installment uses the chosen due day in the batch start month.
3. When that due day falls before the batch start date, the first installment is due on the batch start date.
4. Later installments use the selected day in following months.
5. When a selected day does not exist, the due date is the month's final day.
6. Any installment rounding remainder is applied to the final installment.
7. Excused attendance is excluded from both the numerator and denominator in the first attendance-percentage calculation.
8. A payment may settle several full charges in one transaction.
9. Receipt numbering includes branch, year, and a server-generated sequence.
10. Lecturers may see only the overdue indicator and total overdue amount.

## Questions to Revisit Before Production

1. Should administrators require a second approver for large discounts or waivers?
2. Should a lecturer be allowed to create sessions or only administrators?
3. Should attendance be editable by lecturers after submission, or require administrator approval?
4. Is there a maximum number of days after which attendance is locked?
5. Should registration fee be required before final enrollment activation?
6. Are cheque payments considered completed immediately or after clearance?
7. What official legal receipt format is required?
8. What student-photo retention rules are required?
9. What backup retention period is required? (Pilot: 14 days, decision 36.)
10. Which cloud or hosting provider will be used? (Pilot: DigitalOcean, Bangalore, decision 38.)
11. What school contact details, card artwork, and printing arrangement will be used?
12. Which email provider and sender account will deliver documents, with what retry
    limits and retention policy?
13. Which staff phones/browsers and USB QR scanners will be supported after testing?
