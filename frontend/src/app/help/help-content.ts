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

/** One-line descriptions shown under each group heading. */
export const HELP_GROUP_DESCRIPTIONS: Record<string, string> = {
  'Taking attendance': 'Everything from opening your class to submitting it.',
  'When something goes wrong': 'Quick fixes for the camera, cards and connection.',
  'Checking attendance': 'See how often your students attend.',
};

export interface HelpQuickStep {
  title: string;
  /** Guides that explain this step; more than one means "either way". */
  topics: { id: string; label: string }[];
}

/** The class-day route shown at the top of Help. */
export const HELP_QUICK_PATH: HelpQuickStep[] = [
  { title: 'Find your class', topics: [{ id: 'find-class', label: 'Show me how' }] },
  {
    title: 'Mark your students',
    topics: [{ id: 'scan-cards', label: 'Scan cards' }, { id: 'mark-by-hand', label: 'Mark by hand' }],
  },
  { title: 'Submit attendance', topics: [{ id: 'submit-attendance', label: 'Show me how' }] },
];

export const HELP_GUIDES: HelpGuide[] = [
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
      'Add the page to your phone’s home screen so you can open it quickly in class.',
      'The first time you scan cards, your phone asks to use the camera. Choose “Allow”.',
    ],
    notes: [
      'You only see the batches and classes you are assigned to. If a class is missing, ask your administrator to check your assignment.',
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
