# Pilot P.1 — Lecturer guidance

Status: implemented on 29 November 2026. Awaiting the exit check: a lecturer
follows the guide without help (decision 30, Pilot Track P.1).

## Summary

A new **Help** page (`/help`) is available to every role from the side menu. It
holds the lecturer attendance guide as short, numbered steps that use the exact
button and screen labels.

Guides, in workflow order:

- **Taking attendance:** Before your first class; Find your class; Mark
  attendance by scanning cards; Mark attendance by hand; Submit attendance; Fix
  a mistake
- **When something goes wrong:** Scanning and connection problems (camera denied,
  camera will not start, forgotten or unreadable card, card not valid for this
  class, save not confirmed, no internet); "Payment overdue" on a student
- **Checking attendance:** See attendance percentages

Design (revised the same day after owner feedback that the first version was
a dense wall of text):

- **Your class in 3 steps** at the top, on the side menu's charcoal with gold
  numbers: Find your class, Mark your students (Scan cards or Mark by hand),
  Submit attendance. Each opens its guide and scrolls to it once it has opened.
- Steps are a numbered trail joined by a thin gold line.
- On-screen labels written in “curly quotes” in `help-content.ts` are shown as
  small outlined chips that look like the buttons they name (`HelpTextPipe`).
- Tips sit in a tinted **Good to know** box; problems use an amber edge with the
  fix underneath; each group has a one-line description; guide text is kept to
  about 68 characters per line.

Each topic opens on tap. A link such as `/help?topic=attendance-problems` opens
that topic and scrolls to it. Contextual links:

- Attendance sheet header: **How to take attendance** (opens "Mark attendance by hand")
- Card scanner: **Scanning problems?** (opens "Scanning and connection problems")

The guide mentions no fee amounts. The overdue label is described as
information only, never a reason to stop marking (AGENTS.md lecturer rules).

## Changed files

- `frontend/src/app/help/help-content.ts` (new): guide content and role list
- `frontend/src/app/help/help-page.component.{ts,html,scss,spec.ts}` (new)
- `frontend/src/app/help/help-text.pipe.{ts,spec.ts}` (new): label chips
- `frontend/src/app/app.routes.ts`: `/help` for all three roles
- `frontend/src/app/dashboard/shell.component.ts`: Help menu item (last)
- `frontend/src/app/attendance/attendance-sheet.component.html`: Help link
- `frontend/src/app/attendance/attendance-scanner.component.{ts,html}`: Help link
- Specs: `shell.component.spec.ts` (menu order includes Help; a navigation test
  now stubs scrolling, which removed three unhandled test errors introduced in
  `2314ed9`), `attendance-scanner.component.spec.ts` (router provider)

No backend change, migration or dependency change.

## Verification (29 November 2026)

- Frontend: 236 tests passed, no unhandled errors, exit code 0
  (`npm test -- --watch=false`), including 7 new Help tests (page and label pipe).
- Production build passed; the existing initial-bundle warning is unchanged
  (the Help page is lazy-loaded).
- Live check in the local app: the page lists all nine guides in three groups;
  `?topic=` opens and scrolls to the right guide; the sheet link opens "Mark
  attendance by hand" and highlights Help in the menu; phone width (375 px) shows
  readable steps with no sideways scrolling.

## Assumptions and limitations

- Help content is written in English only and kept in code
  (`help-content.ts`); update it when screen labels change.
- Every guide currently applies to all roles, because administrators also mark
  attendance. Administrator guides are P.2.
- No screenshots or videos yet. Decision 27 allows illustrations where they add
  value; add them after lecturer feedback if steps prove unclear.
- Not checked with a real lecturer yet; that is the P.1 exit check.

## Next

P.2 — Administrator guidance: first-use setup checklist and step-by-step guides
for the receptionist's daily tasks.
