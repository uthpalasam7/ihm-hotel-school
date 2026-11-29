/**
 * In-app Help content (Pilot Track P.1, decision 27/30).
 * Wording uses the exact button and screen labels so staff can follow along.
 * Keep it in step with the screens when their labels change.
 */
export type HelpRole = 'SUPER_ADMIN' | 'ADMIN' | 'LECTURER';

export interface HelpFix {
  problem: string;
  fix: string;
}

export interface HelpGuide {
  /** Stable id, used in links such as /help?topic=mark-by-hand. */
  id: string;
  /** Group heading the guide is listed under. */
  group: string;
  title: string;
  summary: string;
  roles: HelpRole[];
  steps?: string[];
  notes?: string[];
  fixes?: HelpFix[];
}

const ALL: HelpRole[] = ['SUPER_ADMIN', 'ADMIN', 'LECTURER'];
const ADMINS: HelpRole[] = ['SUPER_ADMIN', 'ADMIN'];

/** One-line descriptions shown under each group heading. */
export const HELP_GROUP_DESCRIPTIONS: Record<string, string> = {
  'Setting up a new batch': 'Do these once, in this order, before the first class.',
  'Students and enrollment': 'Register students, enroll them and give them their cards.',
  'Classes and attendance': 'Change the timetable and keep attendance complete.',
  'Staff accounts': 'Lecturer accounts and passwords.',
  'Fixing common problems': 'Quick answers for the front desk.',
  'Taking attendance': 'Everything from opening your class to submitting it.',
  'When something goes wrong': 'Quick fixes for the camera, cards and connection.',
  'Checking attendance': 'See how often your students attend.',
};

export interface HelpQuickStep {
  title: string;
  /** Guides that explain this step; more than one means "either way". */
  topics: { id: string; label: string }[];
}

export interface HelpQuickPath {
  title: string;
  roles: HelpRole[];
  steps: HelpQuickStep[];
}

/** The route shown at the top of Help: the first one that matches the user's roles. */
export const HELP_QUICK_PATHS: HelpQuickPath[] = [
  {
    title: 'A new student in 3 steps',
    roles: ADMINS,
    steps: [
      { title: 'Register the student', topics: [{ id: 'register-student', label: 'Show me how' }] },
      { title: 'Enroll them in a batch', topics: [{ id: 'enroll-student', label: 'Show me how' }] },
      { title: 'Give them their card', topics: [{ id: 'student-card', label: 'Show me how' }] },
    ],
  },
  {
    title: 'Your class in 3 steps',
    roles: ALL,
    steps: [
      { title: 'Find your class', topics: [{ id: 'find-class', label: 'Show me how' }] },
      {
        title: 'Mark your students',
        topics: [{ id: 'scan-cards', label: 'Scan cards' }, { id: 'mark-by-hand', label: 'Mark by hand' }],
      },
      { title: 'Submit attendance', topics: [{ id: 'submit-attendance', label: 'Show me how' }] },
    ],
  },
];

export const HELP_GUIDES: HelpGuide[] = [
  // Administrator guides (Pilot P.2). Listed first so the front desk sees its own work first.
  {
    id: 'setup-checklist',
    group: 'Setting up a new batch',
    title: 'First-time setup checklist',
    summary: 'Everything a new batch needs, in the right order.',
    roles: ADMINS,
    steps: [
      'Course: open “Courses” and check the course is there. If not, tap “Add course”, enter its name and short code, then “Save course”.',
      'Lecturers: open “Users” and create an account for each new lecturer.',
      'Batch: open “Batches”, tap “Add batch”, add the fee plan and choose its lecturers, then “Save batch”.',
      'Classes: set the batch’s weekly timetable and generate the classes.',
      'Students: register each student, then enroll them in the batch.',
      'Cards: issue each student’s card, then print it or email it.',
      'Check: open “Class sessions” and make sure the dates, times and lecturers are right before the first class.',
    ],
    notes: [
      'Each step has its own guide below.',
      'A batch needs a fee plan before anyone can be enrolled in it.',
    ],
  },
  {
    id: 'create-batch',
    group: 'Setting up a new batch',
    title: 'Create a batch',
    summary: 'Add a new intake of a course, with its fees and lecturers.',
    roles: ADMINS,
    steps: [
      'Open “Batches” and tap “Add batch”.',
      'Choose the course and enter the batch number, start date and end date. Tap “Continue to fees”.',
      'Enter the registration fee, the course fee with its installments, and the examination fee. Tap “Continue to schedule”.',
      'Choose “Regular weekly schedule” for a fixed timetable, or “Manual sessions” to add classes one by one. Tap “Continue to lecturers”.',
      'Tick the lecturers who teach this batch. You can add them later. Tap “Review batch”.',
      'Check the summary and tap “Save batch”.',
    ],
    notes: [
      'Fees are saved for each student when they enroll. Changing the batch fees later does not change what enrolled students owe.',
      'To add or remove a lecturer later, open the batch and choose “Edit batch”.',
    ],
  },
  {
    id: 'weekly-schedule',
    group: 'Setting up a new batch',
    title: 'Set the weekly timetable',
    summary: 'Create all the classes of a batch from its weekly times.',
    roles: ADMINS,
    steps: [
      'Open “Batches”, open the batch’s actions and choose “Weekly schedule”.',
      'Tap “Add pattern”. Choose the weekday, the start and end time and the lecturer, then tap “Save pattern”. Add one pattern for each weekly class.',
      'Choose the “From date” and “To date”. Add public holidays under “Exclude a date”.',
      'Tap “Preview sessions” and check the dates.',
      'Tap “Generate sessions”. The classes now appear in “Class sessions”.',
    ],
    notes: [
      'Generating again never creates the same class twice.',
      'Changing a pattern later does not change classes that were already generated. Edit those in “Class sessions”.',
    ],
  },
  {
    id: 'register-student',
    group: 'Students and enrollment',
    title: 'Register a new student',
    summary: 'Add a student once. They can then join any batch.',
    roles: ADMINS,
    steps: [
      'Open “Students” and tap “Add student”.',
      'Enter the full name, NIC, contact number and address.',
      'Add the email address if the student wants their card by email. A photo is optional but is shown when cards are scanned.',
      'Tap “Create student”.',
    ],
    notes: [
      'If “Existing student found” appears, the NIC is already registered. Tap “Open profile” and use that student. Do not create a second record.',
      'To change details or the photo later, open the student and tap “Edit student”.',
    ],
  },
  {
    id: 'enroll-student',
    group: 'Students and enrollment',
    title: 'Enroll a student in a batch',
    summary: 'Join a registered student to a batch and create their fees.',
    roles: ADMINS,
    steps: [
      'Open the student’s profile and tap “Enroll in a batch”. You can also open “Enrollments” and tap “Enroll student”.',
      'Choose the batch. Only active or upcoming batches with a fee plan can be chosen.',
      'Check the enrollment date, then tap “Preview charges”.',
      'Check the fees and due dates, then tap “Confirm enrollment”. The registration number is created.',
    ],
    notes: [
      'Confirming creates the student’s fees. It does not record a payment.',
      'To see the fees later, open “Enrollments” and tap “View enrollment”.',
    ],
  },
  {
    id: 'student-card',
    group: 'Students and enrollment',
    title: 'Give a student their card',
    summary: 'Issue, print or email the QR card used for attendance.',
    roles: ADMINS,
    steps: [
      'Open the student’s profile and tap “Student card”.',
      'Tap “Issue student card”.',
      'Tap “Print PDF” to print it, or “Email card PDF” to send it to the student’s saved email.',
      'Lost or damaged card: tap “Replace card”, then “Issue replacement card”. The old card stops working at once.',
    ],
    notes: [
      'One card works for all of the student’s batches.',
      'Print at actual wallet-card size and test the QR with a phone or scanner.',
      'An email marked “Accepted” has left the system. It does not prove the student received it.',
    ],
  },
  {
    id: 'change-class',
    group: 'Classes and attendance',
    title: 'Add, change or cancel a class',
    summary: 'Handle extra classes, new times and cancellations.',
    roles: ADMINS,
    steps: [
      'Open “Class sessions” and choose the batch in the “Batch” filter.',
      'Extra class: tap “Add session”, enter the date and times, then “Save session”.',
      'New time or lecturer: tap the class on the calendar, then “Edit”.',
      'Move to another day: tap “Reschedule”, choose the new date, give a reason, then “Reschedule session”.',
      'Cancel: tap “Cancel session” and give a reason.',
    ],
    notes: [
      'Rescheduled and cancelled classes stay in the history with their reason.',
      'A class cannot be changed once its attendance is submitted.',
    ],
  },
  {
    id: 'incomplete-attendance',
    group: 'Classes and attendance',
    title: 'Check that attendance is complete',
    summary: 'Find classes whose attendance has not been submitted.',
    roles: ADMINS,
    steps: [
      'Open “Attendance”. “Incomplete sheets” lists every class that took place but is not submitted.',
      'Remind the lecturer, or tap “Open sheet” and finish it yourself.',
    ],
    notes: [
      'On the “Class sessions” calendar, “Pending” shows the same classes.',
    ],
  },
  {
    id: 'correct-attendance',
    group: 'Classes and attendance',
    title: 'Correct submitted attendance',
    summary: 'Change a mark after the lecturer has submitted.',
    roles: ADMINS,
    steps: [
      'Open the class’s attendance sheet.',
      'Tap “Correct” next to the student, or “Add missing mark” if they have no mark.',
      'Choose the right status and tap “Review correction”.',
      'Enter the “Reason for correction” and tap “Save correction”.',
    ],
    notes: [
      'Every correction is recorded with your name, the time and the reason.',
    ],
  },
  {
    id: 'create-lecturer',
    group: 'Staff accounts',
    title: 'Create a lecturer account',
    summary: 'Give a new lecturer their sign-in.',
    roles: ADMINS,
    steps: [
      'Open “Users” and tap “Add user”.',
      'Enter the full name, a username and their contact details.',
      'Tick the Lecturer role and the branch.',
      'Leave “Temporary password” blank to create one automatically, then tap “Create user”.',
      'Tap “Copy password” and give it to the lecturer in person or by private message. It is shown only once.',
      'Add the lecturer to their batch: open the batch and choose “Edit batch”.',
    ],
    notes: [
      'The lecturer chooses their own password the first time they sign in.',
      'Each person needs their own account. Never share one.',
    ],
  },
  {
    id: 'reset-password',
    group: 'Staff accounts',
    title: 'Reset a password',
    summary: 'Help a lecturer who cannot sign in.',
    roles: ADMINS,
    steps: [
      'Open “Users” and find the person.',
      'Open their actions and tap “Reset password”.',
      'Tap “Copy password” and give it to them privately. They choose a new password when they sign in.',
    ],
    notes: [
      'When someone leaves, tap “Deactivate” instead of deleting them. Their history is kept.',
    ],
  },
  {
    id: 'admin-problems',
    group: 'Fixing common problems',
    title: 'Front desk problems',
    summary: 'What to do when something does not work as expected.',
    roles: ADMINS,
    fixes: [
      {
        problem: '“Existing student found” when adding a student',
        fix: 'The NIC is already registered. Tap “Open profile” and enroll that student. Do not create a second record.',
      },
      {
        problem: 'The batch cannot be chosen when enrolling',
        fix: 'The batch needs a fee plan and must be active or upcoming. Open the batch, tap “Edit batch” and add the fees.',
      },
      {
        problem: 'A card email did not arrive',
        fix: 'Check the email address on the student’s profile and ask them to look in spam. Tap “Refresh status”, then send it again if needed. You can always print the card instead.',
      },
      {
        problem: 'A lecturer cannot see their class',
        fix: 'Open the batch, tap “Edit batch” and check they are assigned for that date. Lecturers only see batches they are assigned to.',
      },
      {
        problem: '“Add session” is greyed out',
        fix: 'Choose a batch in the “Batch” filter first. Only active or upcoming batches can get new classes.',
      },
      {
        problem: 'Every student shows “Payment overdue”',
        fix: 'Payments are not recorded in the system yet, so every unpaid fee shows as overdue. This is expected during the pilot.',
      },
    ],
  },

  // Attendance guides (Pilot P.1), for everyone who marks attendance.
  {
    id: 'first-sign-in',
    group: 'Taking attendance',
    title: 'Before your first class',
    summary: 'Sign in, set your own password and get your phone ready.',
    roles: ALL,
    steps: [
      'Open the school system address your administrator gave you. Use Chrome or Safari on your phone.',
      'Sign in with the username and temporary password from your administrator.',
      'You will be asked to choose a new password. Choose one only you know.',
      'Add the app to your phone’s home screen so you can open it quickly in class. “Add the app to your phone” shows how.',
      'The first time you scan cards, your phone asks to use the camera. Choose “Allow”.',
    ],
    notes: [
      'You only see the batches and classes you are assigned to. If a class is missing, ask your administrator to check your assignment.',
    ],
  },
  {
    id: 'install-app',
    group: 'Taking attendance',
    title: 'Add the app to your phone',
    summary: 'Put the school icon on your home screen and open the system like any other app.',
    roles: ALL,
    steps: [
      'Open the school system address and sign in once.',
      'On Android, use Chrome: tap the menu “⋮” at the top right, then “Add to home screen” and “Install”.',
      'On iPhone, use Safari: tap the Share button at the bottom, then “Add to Home Screen” and “Add”.',
      'Find the “IHM School” icon on your home screen and tap it to open the system.',
    ],
    notes: [
      'It opens full screen, without the browser address bar. It still needs internet.',
      'Updates arrive by themselves. You never need to reinstall.',
      'To remove it, press and hold the icon and choose “Remove” or “Uninstall”.',
    ],
  },
  {
    id: 'find-class',
    group: 'Taking attendance',
    title: 'Find your class',
    summary: 'Open the attendance sheet for the class you are teaching.',
    roles: ALL,
    steps: [
      'Open “Class sessions” from the menu. Today is highlighted on the calendar.',
      'Tap your class in the calendar. Its details open at the top.',
      'Tap “Open attendance”.',
    ],
    notes: [
      'Another way: open “Attendance” from the menu. “Incomplete sheets” lists every class that has taken place but is not submitted yet. Tap “Open sheet”.',
      'On the calendar, “Pending” means the class has taken place but attendance is not submitted. “✓ Submitted” means it is done.',
    ],
  },
  {
    id: 'scan-cards',
    group: 'Taking attendance',
    title: 'Mark attendance by scanning cards',
    summary: 'Scan each student’s QR card with your phone camera or a USB scanner.',
    roles: ALL,
    steps: [
      'On the attendance sheet, tap “Scan student cards”.',
      'Choose “Phone camera”, then tap “Start camera”. (With a USB scanner, choose “USB scanner”, click the input box, then scan.)',
      'Hold the student’s card so the QR code fills the camera box.',
      'Check that the name and photo on screen match the student in front of you. It shows “Present draft saved”.',
      'Tap “Scan next” for the next student.',
      'When everyone has scanned, tap “Close scanner”. Then submit attendance.',
    ],
    notes: [
      'Listen for the beep: a rising chirp means saved, one soft note means already marked, and a low buzz means look at the screen. Turn it off with “Sound on” in the scanner.',
      'Cards can be scanned only on the day of the class.',
      'If a student is already marked, the scan shows “Already marked” and does not change the mark.',
      'A student who does not scan is not marked automatically. You decide at submission.',
    ],
  },
  {
    id: 'mark-by-hand',
    group: 'Taking attendance',
    title: 'Mark attendance by hand',
    summary: 'Mark the class without scanning, or fix the few students who did not scan.',
    roles: ALL,
    steps: [
      'Quickest way: tap “Mark All Present”, confirm, then change only the students who are absent or late.',
      'To mark one student, choose Present, Absent, Late or Excused next to their name.',
      'For Late, enter the check-in time or the minutes late.',
      'For Excused (for example a medical letter), add a short note in “Remarks”.',
      'Tap “Save draft” to save your marks. You can come back and continue later.',
    ],
    notes: [
      'Use “Search students” to find a student by name or registration number.',
      'Present and Late count as attended. Excused is not counted for or against the student.',
    ],
  },
  {
    id: 'submit-attendance',
    group: 'Taking attendance',
    title: 'Submit attendance',
    summary: 'Finish the class so it counts in attendance percentages.',
    roles: ALL,
    steps: [
      'Check the counts at the top: Present, Absent, Late, Excused and Unmarked.',
      'Tap “Submit attendance”.',
      'If some students are still unmarked, the system asks to mark them Absent. Check the list first, then tap “Mark absent and submit”.',
      'The class now shows “✓ Submitted” on the Class sessions calendar.',
    ],
    notes: [
      'Submit on the day of the class or later, never before.',
      'Only submitted classes count in attendance percentages.',
      'After you submit, only an administrator can change a mark. Tell them which student and why.',
    ],
  },
  {
    id: 'fix-mistake',
    group: 'Taking attendance',
    title: 'Fix a mistake',
    summary: 'Change a mark you saved by mistake.',
    roles: ALL,
    steps: [
      'Before submitting: tap “Correct” next to the student, choose the right status, then tap “Review correction” and confirm.',
      'After submitting: ask an administrator to correct it. They must give a reason, and the change is recorded.',
    ],
  },
  {
    id: 'attendance-problems',
    group: 'When something goes wrong',
    title: 'Scanning and connection problems',
    summary: 'What to do when the camera, a card or the internet does not work.',
    roles: ALL,
    fixes: [
      {
        problem: '“Camera permission was denied”',
        fix: 'Allow the camera for this site in your browser settings and try again. Or mark the class by hand.',
      },
      {
        problem: '“Camera could not start” or the camera stays black',
        fix: 'Close other apps that use the camera, then tap “Start camera” again. Or use a USB scanner or mark by hand.',
      },
      {
        problem: 'A student forgot their card, or it will not scan',
        fix: 'Close the scanner and mark that student by hand on the roster.',
      },
      {
        problem: '“Card is not valid for this class”',
        fix: 'Check that you opened the right class. The card may belong to another batch or be replaced. Mark the student by hand and tell the office.',
      },
      {
        problem: '“Could not confirm whether attendance was saved”',
        fix: 'Tap “Retry save”. If it was already saved, the existing mark is shown and nothing changes.',
      },
      {
        problem: 'No internet in the classroom',
        fix: 'Take attendance on paper. Before class, “Print blank paper roster” gives you a ready list. Enter the marks by hand when you are back online, then submit.',
      },
    ],
  },
  {
    id: 'payment-warning',
    group: 'When something goes wrong',
    title: '“Payment overdue” on a student',
    summary: 'What the orange payment label on the sheet means.',
    roles: ALL,
    notes: [
      'It tells you the student has fees past their due date. It is for information only.',
      'It never stops you marking or scanning the student. Mark attendance as normal.',
      'Do not discuss the amount in class. Send the student to the office if needed.',
    ],
  },
  {
    id: 'attendance-percentages',
    group: 'Checking attendance',
    title: 'See attendance percentages',
    summary: 'Check how often each student attends a batch.',
    roles: ALL,
    steps: [
      'Open “Attendance” from the menu and tap “Attendance %”.',
      'Choose the batch, then tap “Apply filters”.',
      'The batch total is at the top. Each student’s percentage is listed below.',
    ],
    notes: [
      'Attendance % = (Present + Late) ÷ (Present + Late + Absent) × 100.',
      'Use “Absent” and “Late” on the same page to see who missed or came late to classes.',
    ],
  },
];
