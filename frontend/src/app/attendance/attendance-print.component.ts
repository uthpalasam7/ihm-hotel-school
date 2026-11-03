import { DatePipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnDestroy, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { PageHeaderComponent } from '../shared/page-header.component';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AttendanceSheet } from './attendance.models';
import { AttendanceService } from './attendance.service';

@Component({
  selector: 'app-attendance-print',
  imports: [DatePipe, SlicePipe, MatButtonModule, RouterLink, MatTableModule, PageHeaderComponent],
  templateUrl: './attendance-print.component.html',
  styleUrl: './attendance-print.component.scss',
})
export class AttendancePrintComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AttendanceService);
  private readonly branches = inject(ActiveBranchService);
  private readonly destroyRef = inject(DestroyRef);
  readonly sessionId = Number(this.route.snapshot.paramMap.get('id'));
  readonly page = signal(0);
  readonly savedMarks = signal(false);
  readonly sheet = signal<AttendanceSheet | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private requestedBranchId: number | null = this.branches.activeBranchId();
  private request?: Subscription;

  constructor() {
    effect(() => {
      const branchId = this.branches.activeBranchId();
      if (branchId === this.requestedBranchId) return;
      this.requestedBranchId = branchId;
      untracked(() => {
        this.request?.unsubscribe();
        this.sheet.set(null);
        if (branchId !== null) this.load();
      });
    });
  }

  ngOnInit(): void {
    document.body.classList.add('roster-printing');
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.savedMarks.set(params.get('mode') === 'saved');
      const requested = Number(params.get('page') ?? 0);
      this.page.set(Number.isInteger(requested) && requested >= 0 ? requested : 0);
      if (this.branches.activeBranchId() !== null) this.load();
    });
  }

  load(): void {
    if (!Number.isInteger(this.sessionId) || this.sessionId < 1) { this.error.set('Invalid class session.'); return; }
    this.request?.unsubscribe();
    this.sheet.set(null); this.error.set(null); this.loading.set(true);
    this.request = this.api.sheet(this.sessionId, this.page(), 100, '').subscribe({
      next: response => {
        this.loading.set(false);
        if (this.branches.activeBranchId() !== null && response.session.branchId !== this.branches.activeBranchId()) {
          this.error.set('This class is outside the active branch.'); return;
        }
        this.sheet.set(response);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(error.status === 403 ? 'You no longer have access to this class.' : 'Could not load the printable roster. Try again while online.');
      },
    });
  }

  print(): void { window.print(); }
  pages(sheet: AttendanceSheet): number { return Math.max(1, Math.ceil(sheet.students.totalElements / 100)); }
  ngOnDestroy(): void { this.request?.unsubscribe(); document.body.classList.remove('roster-printing'); }
}
