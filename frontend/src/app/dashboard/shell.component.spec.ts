import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MatSidenavContent } from '@angular/material/sidenav';
import { EMPTY, Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { BranchService } from '../branches/branch.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AuthService } from '../core/auth/auth.service';
import { CurrentUser } from '../core/auth/auth.models';
import { ShellComponent } from './shell.component';
import { ThemeService } from '../core/theme/theme.service';

describe('ShellComponent', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('shows only implemented lecturer navigation without administrator controls', async () => {
    localStorage.clear();
    const lecturer: CurrentUser = {
      id: 10,
      username: 'lecturer',
      fullName: 'Lecturer User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['LECTURER'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(lecturer).asReadonly(),
            hasAnyRole: (roles: string[]) => lecturer.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        {
          provide: BranchService,
          useValue: { changed$: EMPTY, list: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Dashboard');
    expect(text).toContain('Class sessions');
    expect(text).toContain('Attendance');
    expect(text).not.toContain('Users');
    expect(text).not.toContain('Audit');
    expect(fixture.nativeElement.querySelector('.nav-marker')).toBeNull();

    const accountButton = fixture.nativeElement.querySelector(
      'button[aria-label="Open account menu for Lecturer User"]',
    ) as HTMLButtonElement;
    expect(accountButton).toBeTruthy();
    expect(accountButton.textContent).toContain('LU');

    accountButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const menuText = document.body.textContent ?? '';
    expect(menuText).toContain('Lecturer User');
    expect(menuText).toContain('LECTURER');
    expect(menuText).toContain('Change password');
    expect(menuText).toContain('Logout');
  });

  it('shows a selector and switches active branch for multi-branch users', async () => {
    localStorage.clear();
    const admin: CurrentUser = {
      id: 11,
      username: 'admin',
      fullName: 'Admin User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['ADMIN'],
      branches: [
        { id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' },
        { id: 2, code: 'IHM-CITY', name: 'IHM City' },
      ],
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(admin).asReadonly(),
            hasAnyRole: (roles: string[]) => admin.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        {
          provide: BranchService,
          useValue: { changed$: EMPTY, list: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const branchSwitcher = fixture.nativeElement.querySelector(
      'button[aria-label^="Switch active branch"]',
    ) as HTMLButtonElement;
    expect(branchSwitcher).toBeTruthy();
    expect(branchSwitcher.textContent).toContain('IHM-CITY');
    expect(fixture.nativeElement.querySelector('mat-select')).toBeNull();

    branchSwitcher.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.body.textContent).toContain('IHM-MAIN');

    const component = fixture.componentInstance as unknown as { changeBranch: (branchId: number) => void };
    component.changeBranch(1);
    fixture.detectChanges();

    expect(TestBed.inject(ActiveBranchService).activeBranch()?.code).toBe('IHM-MAIN');
  });

  it('shows a fixed branch display for a single-branch user', async () => {
    localStorage.clear();
    const admin: CurrentUser = {
      id: 12,
      username: 'admin_single',
      fullName: 'Admin Single',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['ADMIN'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(admin).asReadonly(),
            hasAnyRole: (roles: string[]) => admin.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        {
          provide: BranchService,
          useValue: { changed$: EMPTY, list: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button[aria-label^="Switch active branch"]')).toBeNull();
    const branchContext = fixture.nativeElement.querySelector('.branch-static') as HTMLElement;
    expect(branchContext).toBeTruthy();
    expect(branchContext.textContent).toContain('IHM Hotel School');
    expect(branchContext.textContent).toContain('IHM-MAIN');
  });

  it('uses overlay navigation and exposes a menu control on mobile screens', async () => {
    const lecturer: CurrentUser = {
      id: 13,
      username: 'mobile_lecturer',
      fullName: 'Mobile Lecturer',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['LECTURER'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(lecturer).asReadonly(),
            hasAnyRole: (roles: string[]) => lecturer.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        {
          provide: BranchService,
          useValue: { changed$: EMPTY, listAllActive: () => of([]) },
        },
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: true }) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button[aria-label="Open navigation"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mat-sidenav').classList).toContain('mat-drawer-over');
  });

  it('reloads the super-admin branch picker when a branch is added, without a page reload', async () => {
    const superAdmin: CurrentUser = {
      id: 14,
      username: 'super',
      fullName: 'Super Admin',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['SUPER_ADMIN'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };
    const changed = new Subject<void>();
    const activeBranches = [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }];
    const listAllActive = vi.fn(() => of([...activeBranches]));

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(superAdmin).asReadonly(),
            hasAnyRole: (roles: string[]) => superAdmin.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        { provide: BranchService, useValue: { changed$: changed.asObservable(), listAllActive } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const activeBranch = TestBed.inject(ActiveBranchService);
    expect(activeBranch.canSwitch()).toBe(false);

    activeBranches.push({ id: 2, code: 'IHM-PRAC', name: 'Practice Branch' });
    changed.next();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(listAllActive).toHaveBeenCalledTimes(2);
    expect(activeBranch.canSwitch()).toBe(true);
    expect(activeBranch.branches().map((branch) => branch.code)).toEqual(['IHM-MAIN', 'IHM-PRAC']);
    expect(activeBranch.activeBranch()?.code).toBe('IHM-MAIN');
  });

  it('starts each new page at the top of the content area but keeps the place on filter changes', async () => {
    @Component({ template: '' })
    class BlankPage {}
    const admin: CurrentUser = {
      id: 15,
      username: 'admin',
      fullName: 'Admin User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['ADMIN'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };
    const scrollTo = vi.spyOn(MatSidenavContent.prototype, 'scrollTo').mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([{ path: 'enrollments', component: BlankPage }, { path: 'students', component: BlankPage }]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(admin).asReadonly(),
            hasAnyRole: (roles: string[]) => admin.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        { provide: BranchService, useValue: { changed$: EMPTY, listAllActive: () => of([]) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/enrollments');
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await router.navigateByUrl('/enrollments?page=2');
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await router.navigateByUrl('/students');
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    scrollTo.mockRestore();
  });

  it('orders administrator navigation as set up, students in, then classes', async () => {
    const admin: CurrentUser = {
      id: 16,
      username: 'admin',
      fullName: 'Admin User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['SUPER_ADMIN'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(admin).asReadonly(),
            hasAnyRole: (roles: string[]) => admin.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        { provide: BranchService, useValue: { changed$: EMPTY, listAllActive: () => of([]) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const labels = [...fixture.nativeElement.querySelectorAll('.sidebar nav a')].map((link: Element) => link.textContent?.trim());
    expect(labels).toEqual(['Dashboard', 'Branches', 'Users', 'Courses', 'Batches', 'Students', 'Enrollments', 'Class sessions', 'Attendance', 'Help']);
  });

  it('highlights Attendance, not Class sessions, on an attendance sheet', async () => {
    @Component({ template: '' })
    class BlankPage {}
    const lecturer: CurrentUser = {
      id: 17,
      username: 'lecturer',
      fullName: 'Lecturer User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['LECTURER'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([
          { path: 'sessions', component: BlankPage },
          { path: 'sessions/:id/attendance', component: BlankPage },
          { path: 'attendance', component: BlankPage },
        ]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(lecturer).asReadonly(),
            hasAnyRole: (roles: string[]) => lecturer.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        { provide: BranchService, useValue: { changed$: EMPTY, list: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) } },
      ],
    }).compileComponents();

    // The test DOM cannot scroll; page changes scroll the content area to the top.
    const scrollTo = vi.spyOn(MatSidenavContent.prototype, 'scrollTo').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const activeLabels = async (url: string) => {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      await fixture.whenStable();
      return [...fixture.nativeElement.querySelectorAll('.sidebar nav a.is-active')].map((link: Element) => link.textContent?.trim());
    };

    expect(await activeLabels('/sessions/78/attendance')).toEqual(['Attendance']);
    expect(fixture.nativeElement.querySelector('.sidebar nav a[aria-current="page"]')?.textContent?.trim()).toBe('Attendance');
    expect(await activeLabels('/sessions?view=list')).toEqual(['Class sessions']);
    expect(await activeLabels('/attendance?view=late')).toEqual(['Attendance']);
    scrollTo.mockRestore();
  });

  it('switches between light and dark from the header button', async () => {
    localStorage.clear();
    document.documentElement.classList.remove('ihm-theme-light', 'ihm-theme-dark');
    const lecturer: CurrentUser = {
      id: 18,
      username: 'lecturer',
      fullName: 'Lecturer User',
      status: 'ACTIVE',
      passwordChangeRequired: false,
      roles: ['LECTURER'],
      branches: [{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }],
    };
    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(lecturer).asReadonly(),
            hasAnyRole: (roles: string[]) => lecturer.roles.some((role) => roles.includes(role)),
            logout: () => undefined,
          },
        },
        { provide: BranchService, useValue: { changed$: EMPTY, list: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    TestBed.inject(ThemeService).setPreference('light');
    fixture.detectChanges();
    const toggle = () => fixture.nativeElement.querySelector('button.theme-toggle') as HTMLButtonElement;
    expect(toggle().getAttribute('aria-label')).toBe('Switch to dark mode');
    toggle().click();
    fixture.detectChanges();
    expect(document.documentElement.classList.contains('ihm-theme-dark')).toBe(true);
    expect(toggle().getAttribute('aria-label')).toBe('Switch to light mode');
    document.documentElement.classList.remove('ihm-theme-light', 'ihm-theme-dark');
  });
});
