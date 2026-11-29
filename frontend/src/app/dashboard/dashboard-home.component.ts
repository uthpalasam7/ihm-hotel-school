import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { catchError, map, Observable, of, Subscription } from 'rxjs';
import { IncompleteSession } from '../attendance/attendance.models';
import { AttendanceService } from '../attendance/attendance.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AuthService } from '../core/auth/auth.service';
import { Enrollment } from '../enrollments/enrollment.models';
import { EnrollmentService } from '../enrollments/enrollment.service';
import { ClassSession } from '../sessions/session.models';
import { SessionService } from '../sessions/session.service';
import { toIsoDate } from '../shared/date-value';
import { PageHeaderComponent } from '../shared/page-header.component';
import { PageStateComponent } from '../shared/page-state.component';

interface QuickAction {
  label: string;
  description: string;
  category: string;
  actionLabel: string;
  path: string;
  roles: string[];
}

/** One dashboard panel: loading, its rows and total, or an error message. */
interface Panel<T> {
  loading: boolean;
  error: string | null;
  rows: T[];
  total: number;
}

/** One day in the week strip: its date and how many classes run that day. */
export interface WeekDay {
  iso: string;
  date: Date;
  classes: number;
  isToday: boolean;
}

/** Where a class from today stands, as shown on its class card. */
export type TodayState = 'submitted' | 'now' | 'take' | 'later' | 'cancelled';

const ADMINS = ['SUPER_ADMIN', 'ADMIN'];
const PANEL_LIMIT = 5;
const WEEK_DAYS = 7;

@Component({
  selector: 'app-dashboard-home',
  imports: [DatePipe, MatCardModule, NgTemplateOutlet, PageHeaderComponent, PageStateComponent, RouterLink],
  templateUrl: './dashboard-home.component.html',
  styleUrl: './dashboard-home.component.scss',
})
export class DashboardHomeComponent {
  private readonly authService = inject(AuthService);
  private readonly sessionService = inject(SessionService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly activeBranchService = inject(ActiveBranchService);

  protected readonly activeBranch = this.activeBranchService.activeBranch;
  protected readonly user = this.authService.currentUser;
  protected readonly quickActions = computed(() => this.actions.filter((action) => this.authService.hasAnyRole(action.roles)));
  protected readonly isAdmin = computed(() => this.authService.hasAnyRole(ADMINS));

  /** Captured once per load so the greeting, "now" marker and queries agree. */
  protected readonly now = signal(new Date());
  protected readonly greeting = computed(() => {
    const hour = this.now().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const firstName = this.user()?.fullName?.trim().split(/\s+/)[0];
    return firstName ? `${part}, ${firstName}` : part;
  });

  /** Classes from today through the next six days, in date and time order. */
  protected readonly week = signal<Panel<ClassSession>>(emptyPanel());
  protected readonly todayIso = computed(() => toIsoDate(this.now()));
  protected readonly today = computed<Panel<ClassSession>>(() => {
    const week = this.week();
    const rows = week.rows.filter((session) => session.sessionDate === this.todayIso());
    return { ...week, rows, total: rows.length };
  });
  protected readonly weekDays = computed<WeekDay[]>(() => {
    const now = this.now();
    const counts = new Map<string, number>();
    for (const session of this.week().rows) {
      if (isActive(session)) counts.set(session.sessionDate, (counts.get(session.sessionDate) ?? 0) + 1);
    }
    return Array.from({ length: WEEK_DAYS }, (_, offset) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const iso = toIsoDate(date);
      return { iso, date, classes: counts.get(iso) ?? 0, isToday: offset === 0 };
    });
  });
  /** The next few classes after today, for the "Coming up" list. */
  protected readonly upcoming = computed(() => {
    const later = this.week().rows.filter((session) => session.sessionDate > this.todayIso() && isActive(session));
    return { rows: later.slice(0, PANEL_LIMIT), total: later.length };
  });
  protected readonly waiting = signal<Panel<IncompleteSession>>(emptyPanel());
  protected readonly enrollments = signal<Panel<Enrollment>>(emptyPanel());

  private loads = new Subscription();

  constructor() {
    // Reload whenever the active branch changes; the interceptor scopes each request to it.
    effect(() => {
      const branchId = this.activeBranch()?.id;
      untracked(() => (branchId ? this.load() : this.loads.unsubscribe()));
    });
    this.destroyRef.onDestroy(() => this.loads.unsubscribe());
  }

  protected load(): void {
    this.loads.unsubscribe();
    this.loads = new Subscription();
    const now = new Date();
    this.now.set(now);
    const today = toIsoDate(now);
    const yesterday = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

    const weekEnd = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + WEEK_DAYS - 1));

    this.fill(this.week, this.sessionService.list({ dateFrom: today, dateTo: weekEnd, size: 100 }).pipe(
      map((page) => ({ rows: [...page.content].sort(byDateAndTime), total: page.totalElements })),
    ), 'This week’s classes could not be loaded.');

    // Today's classes are already shown above, so this panel lists earlier days only.
    this.fill(this.waiting, this.attendanceService.incompleteSessions({ dateTo: yesterday, page: 0, size: PANEL_LIMIT }).pipe(
      map((page) => ({ rows: page.content, total: page.totalElements })),
    ), 'Classes waiting for attendance could not be loaded.');

    if (this.isAdmin()) {
      this.fill(this.enrollments, this.enrollmentService.list({ page: 0, size: PANEL_LIMIT }).pipe(
        map((page) => ({ rows: page.content, total: page.totalElements })),
      ), 'Recent enrollments could not be loaded.');
    }
  }

  protected todayState(session: ClassSession): TodayState {
    if (session.status === 'CANCELLED' || session.status === 'RESCHEDULED') return 'cancelled';
    if (session.attendanceSubmittedAt) return 'submitted';
    const clock = timeOf(this.now());
    if (clock < session.startTime.slice(0, 5)) return 'later';
    if (clock < session.endTime.slice(0, 5)) return 'now';
    return 'take';
  }

  protected stateLabel(state: TodayState, session: ClassSession): string {
    switch (state) {
      case 'submitted': return '✓ Submitted';
      case 'now': return 'In class now';
      case 'take': return 'Take attendance';
      case 'later': return 'Later today';
      case 'cancelled': return session.status === 'RESCHEDULED' ? 'Rescheduled' : 'Cancelled';
    }
  }

  /** "2 classes", "1 class" or "No classes", for the week strip's labels. */
  protected classCount(count: number): string {
    return count === 0 ? 'No classes' : count === 1 ? '1 class' : `${count} classes`;
  }

  /** Up to four bars per day in the week strip; busier days show a number instead of more bars. */
  protected bars(count: number): number[] {
    return Array.from({ length: Math.min(count, 4) }, (_, index) => index);
  }

  protected time(value: string): string {
    return value.slice(0, 5);
  }

  /** Lecturer (for administrators), room and topic, as one short line. */
  protected detail(session: ClassSession): string {
    const lecturer = this.isAdmin() ? session.lecturerName ?? 'No lecturer assigned' : null;
    return [lecturer, session.classroom, session.topic].filter(Boolean).join(', ');
  }

  /** "12 of 20 marked" with the remaining count, for a class waiting for attendance. */
  protected progress(row: IncompleteSession): string {
    return row.eligibleCount ? `${row.markedCount} of ${row.eligibleCount} marked` : 'No students to mark';
  }

  private fill<T>(target: WritableSignal<Panel<T>>, source: Observable<{ rows: T[]; total: number }>,
    errorMessage: string): void {
    target.set(emptyPanel());
    this.loads.add(source.pipe(
      map((result) => ({ loading: false, error: null, ...result })),
      catchError(() => of({ loading: false, error: errorMessage, rows: [] as T[], total: 0 })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((panel) => target.set(panel)));
  }

  private readonly actions: QuickAction[] = [
    {
      label: 'Branches',
      description: 'Manage school locations, contact details, and branch status.',
      category: 'Organization',
      actionLabel: 'View branches',
      path: '/branches',
      roles: ['SUPER_ADMIN'],
    },
    {
      label: 'Users',
      description: 'Manage staff accounts, access, and branch assignments.',
      category: 'Access',
      actionLabel: 'View users',
      path: '/users',
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      label: 'Courses',
      description: 'Maintain reusable course definitions and availability.',
      category: 'Academic',
      actionLabel: 'View courses',
      path: '/courses',
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      label: 'Batches',
      description: 'View course intakes available to you in the active branch.',
      category: 'Intakes',
      actionLabel: 'View batches',
      path: '/batches',
      roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'],
    },
    {
      label: 'Class sessions',
      description: 'View the timetable and manage classes you can access.',
      category: 'Teaching',
      actionLabel: 'View class sessions',
      path: '/sessions',
      roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'],
    },
    {
      label: 'Students',
      description: 'Create, find, and maintain shared student profiles.',
      category: 'People',
      actionLabel: 'View students',
      path: '/students',
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
  ];
}

function emptyPanel<T>(): Panel<T> {
  return { loading: true, error: null, rows: [], total: 0 };
}

function byDateAndTime(a: ClassSession, b: ClassSession): number {
  return a.sessionDate.localeCompare(b.sessionDate) || a.startTime.localeCompare(b.startTime) || a.id - b.id;
}

function isActive(session: ClassSession): boolean {
  return session.status !== 'CANCELLED' && session.status !== 'RESCHEDULED';
}

function timeOf(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
