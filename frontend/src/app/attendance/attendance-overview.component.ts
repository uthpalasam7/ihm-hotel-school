import { DatePipe, SlicePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subscription, catchError, debounceTime, finalize, map, of, switchMap } from 'rxjs';
import { Batch } from '../batches/batch.models';
import { BatchService } from '../batches/batch.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { errorMessage } from '../shared/api-error';
import { DateValue, toIsoDate } from '../shared/date-value';
import { DayMonthYearDateAdapter } from '../shared/day-month-year-date-adapter';
import { PageResponse } from '../shared/page.model';
import { PageHeaderComponent } from '../shared/page-header.component';
import { PageStateComponent } from '../shared/page-state.component';
import { StatusChipComponent } from '../shared/status-chip.component';
import {
  AttendanceOverviewFilters, AttendancePercentageRow, AttendanceRecordRow, BatchAttendancePercentages, IncompleteSession,
} from './attendance.models';
import { AttendanceService } from './attendance.service';

export type OverviewView = 'incomplete' | 'absent' | 'late' | 'percentages';
const VIEWS: OverviewView[] = ['incomplete', 'absent', 'late', 'percentages'];

@Component({
  selector: 'app-attendance-overview',
  imports: [DatePipe, SlicePipe, ReactiveFormsModule, RouterLink, MatAutocompleteModule, MatButtonModule,
    MatCardModule, MatDatepickerModule, MatFormFieldModule, MatInputModule, MatPaginatorModule, MatTableModule,
    PageHeaderComponent, PageStateComponent, StatusChipComponent],
  providers: [{ provide: DateAdapter, useClass: DayMonthYearDateAdapter }, { provide: MAT_DATE_LOCALE, useValue: 'en-GB' }],
  templateUrl: './attendance-overview.component.html',
  styleUrl: './attendance-overview.component.scss',
})
export class AttendanceOverviewComponent implements OnInit {
  private readonly api = inject(AttendanceService);
  private readonly batches = inject(BatchService);
  private readonly branches = inject(ActiveBranchService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private lastBranchId = this.branches.activeBranchId();

  readonly views: { value: OverviewView; label: string }[] = [
    { value: 'incomplete', label: 'Incomplete sheets' },
    { value: 'absent', label: 'Absent' },
    { value: 'late', label: 'Late' },
    { value: 'percentages', label: 'Attendance %' },
  ];
  readonly view = signal<OverviewView>('incomplete');
  readonly batch = signal<Batch | null>(null);
  /** The batch last applied with Apply filters; selecting a suggestion alone does not change results. */
  readonly appliedBatch = signal<Batch | null>(null);
  readonly batchOptions = signal<Batch[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly filterError = signal<string | null>(null);
  readonly page = signal(0);
  readonly size = signal(20);
  readonly total = signal(0);
  readonly incomplete = signal<IncompleteSession[]>([]);
  readonly records = signal<AttendanceRecordRow[]>([]);
  readonly percentages = signal<BatchAttendancePercentages | null>(null);
  readonly percentageRows = signal<AttendancePercentageRow[]>([]);

  readonly incompleteColumns = ['date', 'batch', 'lecturer', 'progress', 'actions'];
  readonly recordColumns = ['date', 'student', 'batch', 'detail', 'sheet', 'actions'];
  readonly percentageColumns = ['student', 'present', 'late', 'absent', 'excused', 'unmarked', 'percentage'];

  readonly batchSearch = new FormControl<string | Batch>('', { nonNullable: true });
  readonly dateFrom = new FormControl<DateValue>(null);
  readonly dateTo = new FormControl<DateValue>(null);
  readonly search = new FormControl('', { nonNullable: true });
  private applied: { from: string; to: string; search: string } = { from: '', to: '', search: '' };

  constructor() {
    effect(() => {
      const branchId = this.branches.activeBranchId();
      if (branchId === this.lastBranchId) return;
      this.lastBranchId = branchId;
      // A batch from another branch is no longer readable; clear it and reload in the new scope.
      if (this.batch() && this.batch()!.branch.id !== branchId) { this.setBatch(null); this.appliedBatch.set(null); }
      this.page.set(0);
      this.load();
    });
  }

  ngOnInit(): void {
    this.batchSearch.valueChanges.pipe(debounceTime(250), switchMap(value => {
      const term = typeof value === 'string' ? value.trim() : '';
      return term ? this.batches.list({ search: term, page: 0, size: 20 }).pipe(
        map(result => result.content), catchError(() => of([] as Batch[]))) : of([] as Batch[]);
    }), takeUntilDestroyed(this.destroyRef)).subscribe(options => this.batchOptions.set(options));

    const params = this.route.snapshot.queryParamMap;
    const requested = params.get('view') as OverviewView | null;
    if (requested && VIEWS.includes(requested)) this.view.set(requested);
    const batchId = Number(params.get('batchId'));
    if (Number.isInteger(batchId) && batchId > 0) {
      this.loading.set(true);
      this.batches.get(batchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: batch => { this.setBatch(batch); this.appliedBatch.set(batch); this.load(); },
        error: error => { this.loading.set(false); this.error.set(errorMessage(error)); },
      });
    } else {
      this.load();
    }
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  displayBatch(value: Batch | string | null): string { return typeof value === 'string' ? value : value?.batchNumber ?? ''; }

  chooseBatch(event: MatAutocompleteSelectedEvent): void { this.setBatch(event.option.value as Batch); }

  setView(view: OverviewView): void {
    if (this.view() === view) return;
    this.view.set(view);
    this.page.set(0);
    this.syncUrl();
    this.load();
  }

  applyFilters(): void {
    const value = this.batchSearch.value;
    if (typeof value === 'string' && !value.trim()) this.setBatch(null);
    else if (typeof value === 'string' && (!this.batch() || value.trim() !== this.batch()!.batchNumber)) {
      this.filterError.set('Select a batch from the suggestions, or clear the batch field.');
      return;
    }
    const from = toIsoDate(this.dateFrom.value), to = toIsoDate(this.dateTo.value);
    if (from && to && from > to) {
      this.filterError.set('The end date must be on or after the start date.');
      return;
    }
    this.filterError.set(null);
    this.appliedBatch.set(this.batch());
    this.applied = { from, to, search: this.search.value.trim() };
    this.page.set(0);
    this.syncUrl();
    this.load();
  }

  resetFilters(): void {
    this.setBatch(null);
    this.batchSearch.setValue('', { emitEvent: false });
    this.dateFrom.setValue(null);
    this.dateTo.setValue(null);
    this.search.setValue('');
    this.applyFilters();
  }

  changePage(event: PageEvent): void {
    this.page.set(event.pageIndex);
    this.size.set(event.pageSize);
    this.load();
  }

  needsBatch(): boolean { return this.view() === 'percentages' && !this.appliedBatch(); }

  /** Rows currently shown, used for the shared empty state. */
  isEmpty(): boolean {
    switch (this.view()) {
      case 'incomplete': return !this.incomplete().length;
      case 'percentages': return !this.percentageRows().length;
      default: return !this.records().length;
    }
  }

  emptyTitle(): string {
    switch (this.view()) {
      case 'incomplete': return 'No incomplete attendance sheets';
      case 'absent': return 'No absent marks found';
      case 'late': return 'No late marks found';
      default: return 'No students in this batch';
    }
  }

  emptyMessage(): string {
    return this.view() === 'incomplete'
      ? 'Every class held up to today in this scope has a submitted attendance sheet.'
      : 'Try a different batch, date range or search.';
  }

  load(): void {
    this.request?.unsubscribe();
    this.error.set(null);
    if (this.needsBatch()) {
      this.loading.set(false);
      this.percentages.set(null);
      this.percentageRows.set([]);
      this.total.set(0);
      return;
    }
    this.loading.set(true);
    const filters: AttendanceOverviewFilters = {
      page: this.page(), size: this.size(),
      ...(this.appliedBatch() ? { batchId: this.appliedBatch()!.id } : {}),
      ...(this.applied.from ? { dateFrom: this.applied.from } : {}),
      ...(this.applied.to ? { dateTo: this.applied.to } : {}),
    };
    const view = this.view();
    let source: Observable<PageResponse<unknown>>;
    if (view === 'incomplete') {
      source = this.api.incompleteSessions(filters).pipe(map(page => { this.incomplete.set(page.content); return page; }));
    } else if (view === 'percentages') {
      source = this.api.percentages(this.appliedBatch()!.id, { ...filters, search: this.applied.search }).pipe(map(result => {
        this.percentages.set(result);
        this.percentageRows.set(result.students.content);
        return result.students;
      }));
    } else {
      source = this.api.records(view === 'absent' ? 'ABSENT' : 'LATE', { ...filters, search: this.applied.search })
        .pipe(map(page => { this.records.set(page.content); return page; }));
    }
    this.request = source.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: page => { this.total.set(page.totalElements); this.page.set(page.page); },
      error: error => this.error.set(errorMessage(error)),
    });
  }

  percentLabel(value: number | null): string {
    return value === null ? 'No counted marks' : `${value.toFixed(1)}%`;
  }

  private setBatch(batch: Batch | null): void {
    this.batch.set(batch);
    if (batch) this.batchSearch.setValue(batch, { emitEvent: false });
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route, replaceUrl: true,
      queryParams: { view: this.view() === 'incomplete' ? null : this.view(), batchId: this.appliedBatch()?.id ?? null },
    });
  }
}
