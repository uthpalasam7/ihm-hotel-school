import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavContent, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { BranchService } from '../branches/branch.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AuthService } from '../core/auth/auth.service';
import { ThemeService } from '../core/theme/theme.service';

interface NavigationItem {
  label: string;
  path: string;
  roles: string[];
}

@Component({
  selector: 'app-shell',
  imports: [
    MatButtonModule,
    MatMenuModule,
    MatSidenavModule,
    MatToolbarModule,
    RouterLink,
    RouterOutlet,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  protected readonly activeBranchService = inject(ActiveBranchService);
  protected readonly themeService = inject(ThemeService);
  private readonly branchService = inject(BranchService);
  private readonly router = inject(Router);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly destroyRef = inject(DestroyRef);
  private readonly content = viewChild.required(MatSidenavContent);

  protected readonly user = this.authService.currentUser;
  protected readonly activeBranch = this.activeBranchService.activeBranch;
  protected readonly availableBranches = this.activeBranchService.branches;
  protected readonly canSwitchBranch = this.activeBranchService.canSwitch;
  protected readonly branchesLoading = signal(false);
  protected readonly isHandset = toSignal(
    this.breakpointObserver.observe('(max-width: 900px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly userInitials = computed(() => {
    const name = this.user()?.fullName.trim();
    if (!name) {
      return 'U';
    }
    return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  });

  // Order follows UI_REQUIREMENTS §4: set up, bring students in, then run classes.
  private readonly navigationItems: NavigationItem[] = [
    { label: 'Dashboard', path: '/', roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'] },
    { label: 'Branches', path: '/branches', roles: ['SUPER_ADMIN'] },
    { label: 'Users', path: '/users', roles: ['SUPER_ADMIN', 'ADMIN'] },
    { label: 'Courses', path: '/courses', roles: ['SUPER_ADMIN', 'ADMIN'] },
    { label: 'Batches', path: '/batches', roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'] },
    { label: 'Students', path: '/students', roles: ['SUPER_ADMIN', 'ADMIN'] },
    { label: 'Enrollments', path: '/enrollments', roles: ['SUPER_ADMIN', 'ADMIN'] },
    { label: 'Class sessions', path: '/sessions', roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'] },
    { label: 'Attendance', path: '/attendance', roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'] },
    { label: 'Help', path: '/help', roles: ['SUPER_ADMIN', 'ADMIN', 'LECTURER'] },
  ];
  /** The current page path, without query string or fragment. */
  private readonly currentPath = signal(this.pathOf(this.router.url));

  protected visibleNavigation(): NavigationItem[] {
    return this.navigationItems.filter((item) => this.authService.hasAnyRole(item.roles));
  }

  ngOnInit(): void {
    this.configureBranches();
    // A new, renamed or (de)activated branch must reach the branch picker without a page reload.
    this.branchService.changed$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.configureBranches());
    this.scrollToTopOnPageChange();
  }

  protected branchLabel(): string {
    const branch = this.activeBranch();
    return branch ? `${branch.code} - ${branch.name}` : 'No active branch';
  }

  protected changeBranch(branchId: number | string): void {
    if (!this.activeBranchService.selectBranch(branchId)) {
      return;
    }
  }

  protected closeNavigation(drawer: MatSidenav): void {
    if (this.isHandset()) {
      drawer.close();
    }
  }

  protected logout(): void {
    this.authService.logout();
    this.router.navigateByUrl('/login');
  }

  /**
   * The content area, not the window, scrolls, so the router cannot reset it.
   * Start each new page at the top; query-only changes (filters, tabs) keep their place.
   */
  private scrollToTopOnPageChange(): void {
    let previousPath = this.pathOf(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        const path = this.pathOf(event.urlAfterRedirects);
        this.currentPath.set(path);
        if (path !== previousPath) {
          this.content().scrollTo({ top: 0 });
        }
        previousPath = path;
      });
  }

  /**
   * Which menu item matches the current page. An attendance sheet lives under its class
   * session's address (/sessions/:id/attendance) but belongs to the Attendance section.
   */
  protected isActive(item: NavigationItem): boolean {
    const path = this.currentPath();
    if (item.path === '/') return path === '/';
    const onAttendanceSheet = /^\/sessions\/[^/]+\/attendance(\/|$)/.test(path);
    if (item.path === '/attendance' && onAttendanceSheet) return true;
    if (item.path === '/sessions' && onAttendanceSheet) return false;
    return path === item.path || path.startsWith(`${item.path}/`);
  }

  private pathOf(url: string): string {
    return url.split(/[?#]/)[0] || '/';
  }

  private configureBranches(): void {
    const user = this.user();
    if (!user) {
      this.activeBranchService.clear();
      return;
    }
    if (!this.authService.hasAnyRole(['SUPER_ADMIN'])) {
      this.activeBranchService.configure(user.branches);
      return;
    }
    this.branchesLoading.set(true);
    this.branchService.listAllActive().subscribe({
      next: (branches) => {
        this.activeBranchService.configure(branches);
        this.branchesLoading.set(false);
      },
      error: () => {
        this.activeBranchService.configure(user.branches);
        this.branchesLoading.set(false);
      },
    });
  }
}
