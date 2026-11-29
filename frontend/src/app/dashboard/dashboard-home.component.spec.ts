import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { IncompleteSession } from '../attendance/attendance.models';
import { AttendanceService } from '../attendance/attendance.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { CurrentUser } from '../core/auth/auth.models';
import { AuthService } from '../core/auth/auth.service';
import { Enrollment } from '../enrollments/enrollment.models';
import { EnrollmentService } from '../enrollments/enrollment.service';
import { ClassSession } from '../sessions/session.models';
import { SessionService } from '../sessions/session.service';
import { DashboardHomeComponent } from './dashboard-home.component';

const branch = { id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' };
const page = <T>(rows: T[], total = rows.length) => ({ content: rows, page: 0, size: 5, totalElements: total, totalPages: 1 });

function session(id: number, start: string, end: string, extra: Partial<ClassSession> = {}): ClassSession {
  return { id, batchId: 7, batchNumber: `2026/CK0${id}`, courseName: 'Cookery', branchId: 1, branchName: branch.name,
    sessionDate: '2026-11-29', startTime: `${start}:00`, endTime: `${end}:00`, lecturerUserId: 5, lecturerName: 'Nimal Perera',
    topic: null, classroom: 'Kitchen 1', status: 'SCHEDULED', cancellationReason: null, originalSessionId: null, remarks: null,
    attendanceSubmittedAt: null, createdAt: '', updatedAt: '', version: 0, sourceScheduleId: null, generationDate: null,
    reschedulingReason: null, ...extra };
}

const waitingRow: IncompleteSession = { sessionId: 40, sessionDate: '2026-11-27', startTime: '09:00:00', endTime: '12:00:00',
  batchId: 7, batchNumber: '2026/CK09', courseName: 'Cookery', lecturerId: 5, lecturerName: 'Nimal Perera', topic: null,
  eligibleCount: 20, markedCount: 12, unmarkedCount: 8 };

const enrollment: Enrollment = { id: 3, studentId: 9, studentName: 'Kasun Silva', batchId: 7, batchNumber: '2026/CK01',
  courseName: 'Cookery', branchId: 1, branchName: branch.name, registrationNumber: '2026/CK01/0004',
  enrollmentDate: '2026-11-20', status: 'ACTIVE', remarks: null, createdAt: '2026-11-28T08:00:00Z', version: 0 };

describe('DashboardHomeComponent', () => {
  let fixture: ComponentFixture<DashboardHomeComponent>;
  let sessions: { list: ReturnType<typeof vi.fn> };
  let attendance: { incompleteSessions: ReturnType<typeof vi.fn> };
  let enrollments: { list: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    // 10:30 on Sunday 29 November 2026.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 10, 30));
    sessions = { list: vi.fn(() => of(page([
      session(2, '13:00', '15:00'),
      session(1, '08:00', '10:00', { attendanceSubmittedAt: '2026-11-29T04:00:00Z' }),
      session(3, '10:00', '12:00'),
      session(4, '07:00', '09:00'),
      session(5, '16:00', '18:00', { status: 'CANCELLED' }),
      session(6, '09:00', '12:00', { sessionDate: '2026-12-01', batchNumber: '2026/CK06' }),
      session(7, '13:00', '16:00', { sessionDate: '2026-11-30', batchNumber: '2026/CK07' }),
      session(8, '08:00', '10:00', { sessionDate: '2026-11-30', batchNumber: '2026/CK08', status: 'CANCELLED' }),
    ]))) };
    attendance = { incompleteSessions: vi.fn(() => of(page([waitingRow], 9))) };
    enrollments = { list: vi.fn(() => of(page([enrollment]))) };
  });
  afterEach(() => { fixture?.destroy(); localStorage.clear(); vi.useRealTimers(); });

  async function start(roles: string[]) {
    const user: CurrentUser = { id: 1, username: 'user', fullName: 'Uthpala Samarakoon', status: 'ACTIVE',
      passwordChangeRequired: false, roles, branches: [branch] };
    await TestBed.configureTestingModule({
      imports: [DashboardHomeComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(user).asReadonly(),
          hasAnyRole: (wanted: string[]) => user.roles.some((role) => wanted.includes(role)) } },
        { provide: SessionService, useValue: sessions },
        { provide: AttendanceService, useValue: attendance },
        { provide: EnrollmentService, useValue: enrollments },
      ],
    }).compileComponents();
    TestBed.inject(ActiveBranchService).configure(user.branches);
    fixture = TestBed.createComponent(DashboardHomeComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('greets the user and lists today’s classes in time order with where each stands', async () => {
    const element = await start(['ADMIN']);
    expect(element.querySelector('h1')?.textContent).toContain('Good morning, Uthpala');
    expect(element.textContent).toContain('Sunday, 29 November 2026 at IHM Hotel School');
    expect(sessions.list).toHaveBeenCalledWith(expect.objectContaining({ dateFrom: '2026-11-29', dateTo: '2026-12-05' }));

    const rows = [...element.querySelectorAll('.today-class')];
    expect(rows.map((row) => row.querySelector('.class-time')?.textContent?.trim()))
      .toEqual(['07:00–09:00', '08:00–10:00', '10:00–12:00', '13:00–15:00', '16:00–18:00']);
    expect(rows.map((row) => row.querySelector('.state')?.textContent?.trim()))
      .toEqual(['Take attendance', '✓ Submitted', 'In class now', 'Later today', 'Cancelled']);
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/sessions/4/attendance');
    expect(rows[4].querySelector('a')).toBeNull();
    expect(rows[0].textContent).toContain('Nimal Perera, Kitchen 1');
  });

  it('shows the week at a glance and the next classes after today, grouped by day', async () => {
    const element = await start(['ADMIN']);
    const days = [...element.querySelectorAll('.week-day')];
    expect(days.length).toBe(7);
    expect(days[0].getAttribute('aria-label')).toBe('Today, Sunday 29 November: 4 classes');
    expect(days[1].getAttribute('aria-label')).toBe('Monday 30 November: 1 class');
    expect(days[3].getAttribute('aria-label')).toBe('Wednesday 2 December: No classes');
    expect(days[0].querySelector('.week-more')?.textContent?.trim()).toBeUndefined();
    expect(days[0].querySelectorAll('.week-bar').length).toBe(4);

    const upcoming = [...element.querySelectorAll('[aria-labelledby="upcoming-heading"] li')];
    expect(upcoming.map((row) => row.querySelector('.item-date')?.textContent?.trim())).toEqual(['Mon 30', 'Tue 1']);
    expect(upcoming[0].textContent).toContain('13:00–16:00');
    expect(element.querySelector('[aria-labelledby="upcoming-heading"]')?.textContent).not.toContain('2026/CK08');
    expect(element.querySelector('.list-row.is-three')).toBeTruthy();
    expect(element.textContent).toContain('Open the class timetable');
  });

  it('shows earlier classes waiting for attendance and the newest enrollments to administrators', async () => {
    const element = await start(['SUPER_ADMIN']);
    expect(attendance.incompleteSessions).toHaveBeenCalledWith(expect.objectContaining({ dateTo: '2026-11-28', size: 5 }));
    expect(element.querySelector('.count.is-alert')?.textContent?.trim()).toBe('9');
    expect(element.textContent).toContain('12 of 20 marked');
    expect(element.querySelector('a[href="/sessions/40/attendance"]')).toBeTruthy();
    expect(element.textContent).toContain('See all 9 in Attendance');

    expect(element.textContent).toContain('New enrollments');
    expect(element.textContent).toContain('Kasun Silva');
    expect(element.querySelector('a[href="/enrollments/3"]')).toBeTruthy();
    expect(element.textContent).toContain('Continue your work');
    expect(element.querySelector('a[href="/branches"]')).toBeTruthy();
  });

  it('keeps lecturers to their classes, without enrollments or administrator tools', async () => {
    const element = await start(['LECTURER']);
    expect(enrollments.list).not.toHaveBeenCalled();
    expect(element.textContent).not.toContain('New enrollments');
    expect(element.querySelector('.list-row.is-three')).toBeNull();
    expect(element.textContent).not.toContain('Nimal Perera');
    expect(element.textContent).toContain('Kitchen 1');
    expect(element.querySelector('a[href="/sessions"]')).toBeTruthy();
    expect(element.textContent).not.toContain('View users');
  });

  it('says when there are no classes today and nothing is waiting', async () => {
    sessions.list.mockReturnValue(of(page([])));
    attendance.incompleteSessions.mockReturnValue(of(page([])));
    const element = await start(['LECTURER']);
    expect(element.textContent).toContain('No classes today.');
    expect(element.textContent).toContain('No classes in the next six days.');
    expect(element.textContent).toContain('All caught up.');
    expect(element.querySelector('.count.is-alert')).toBeNull();
  });

  it('shows a panel error with a way to try again', async () => {
    sessions.list.mockReturnValueOnce(throwError(() => new Error('offline')));
    const element = await start(['ADMIN']);
    expect(element.textContent).toContain('This week’s classes could not be loaded.');
    (element.querySelector('.today-panel .text-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(sessions.list).toHaveBeenCalledTimes(2);
    expect(element.querySelectorAll('.today-class').length).toBe(5);
  });
});
