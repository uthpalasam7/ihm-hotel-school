import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AuthService } from '../core/auth/auth.service';
import { errorMessage } from '../shared/api-error';
import { ConfirmationDialogComponent, ConfirmationDialogResult } from '../shared/confirmation-dialog.component';
import { HasUnsavedChanges } from '../shared/unsaved-changes.guard';
import { PageHeaderComponent } from '../shared/page-header.component';
import { PageStateComponent } from '../shared/page-state.component';
import { StatusChipComponent } from '../shared/status-chip.component';
import { AttendancePhotoComponent } from './attendance-photo.component';
import { AttendanceScannerComponent } from './attendance-scanner.component';
import { AttendanceMark, AttendanceSheet, AttendanceStatus, AttendanceStudent } from './attendance.models';
import { AttendanceService } from './attendance.service';

type MarkForm = FormGroup<{
  status: FormControl<AttendanceStatus | ''>;
  checkInTime: FormControl<string>;
  lateMinutes: FormControl<number | null>;
  remarks: FormControl<string>;
}>;

function validDetails(control: AbstractControl): ValidationErrors | null {
  const value = control.value as { status: AttendanceStatus | ''; checkInTime: string; lateMinutes: number | null };
  if ((value.status === 'ABSENT' || value.status === 'EXCUSED') && value.checkInTime) return { checkInNotAllowed: true };
  if (value.status !== 'LATE' && value.lateMinutes !== null) return { lateNotAllowed: true };
  return null;
}

@Component({
  selector: 'app-attendance-sheet',
  imports: [DatePipe, DecimalPipe, SlicePipe, ReactiveFormsModule, MatButtonModule, MatCardModule, MatFormFieldModule,
    MatInputModule, MatPaginatorModule, MatSelectModule, RouterLink, PageHeaderComponent,
    PageStateComponent, StatusChipComponent, AttendancePhotoComponent, AttendanceScannerComponent],
  templateUrl: './attendance-sheet.component.html',
  styleUrl: './attendance-sheet.component.scss',
})
export class AttendanceSheetComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(AttendanceService);
  private readonly route = inject(ActivatedRoute);
  private readonly branches = inject(ActiveBranchService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private lastSearch = '';
  private readonly forms = new Map<number, MarkForm>();
  private openedBranchId = this.branches.activeBranchId();
  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly sheet = signal<AttendanceSheet | null>(null);
  readonly loading = signal(false);
  readonly working = signal(false);
  readonly error = signal<string | null>(null);
  readonly accessLost = signal(false);
  readonly notice = signal<string | null>(null);
  readonly page = signal(0);
  readonly size = signal(20);
  readonly revision = signal(0);
  readonly editingEnrollmentId = signal<number | null>(null);
  readonly correctionForm = signal<MarkForm | null>(null);
  readonly scannerOpen = signal(false);
  readonly search = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] });
  readonly statuses: { value: AttendanceStatus; label: string }[] = [
    { value: 'PRESENT', label: 'Present' }, { value: 'ABSENT', label: 'Absent' },
    { value: 'LATE', label: 'Late' }, { value: 'EXCUSED', label: 'Excused' },
  ];

  constructor() {
    effect(() => {
      const branchId = this.branches.activeBranchId();
      if (branchId === this.openedBranchId) return;
      if (this.hasUnsavedChanges() && this.openedBranchId !== null
          && !window.confirm('Discard unsaved attendance marks and change branch?')) {
        this.branches.selectBranch(this.openedBranchId);
        return;
      }
      this.openedBranchId = branchId;
      this.scannerOpen.set(false);
      if (this.sheet() && branchId !== this.sheet()!.session.branchId) {
        this.loseAccess('The active branch changed. Open a class in the selected branch.');
      } else if (this.sheet()) this.load();
    });
  }

  ngOnInit(): void {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        if (this.correctionForm()?.dirty && !window.confirm('Discard the unsaved correction?')) {
          this.search.setValue(this.lastSearch, { emitEvent: false }); return;
        }
        this.cancelCorrection();
        if (this.search.valid) { this.lastSearch = value; this.page.set(0); this.load(); }
      });
    this.load();
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  hasUnsavedChanges(): boolean { return this.pendingForms().length > 0 || !!this.correctionForm()?.dirty; }
  canCorrectSubmitted(): boolean { return this.auth.hasAnyRole(['SUPER_ADMIN', 'ADMIN']); }
  openScanner(): void {
    if (this.hasUnsavedChanges()) {
      this.error.set('Save draft or discard unsaved marks before scanning cards.'); return;
    }
    this.error.set(null); this.scannerOpen.set(true);
  }
  pendingCount(): number { this.revision(); return this.pendingForms().length; }
  private pendingForms(): [number, MarkForm][] {
    return [...this.forms].filter(([, form]) => form.dirty || !!form.controls.status.value
      || !!form.controls.checkInTime.value || form.controls.lateMinutes.value !== null
      || !!form.controls.remarks.value.trim());
  }

  formFor(student: AttendanceStudent): MarkForm {
    let form = this.forms.get(student.enrollmentId);
    if (form) return form;
    form = this.createForm();
    this.forms.set(student.enrollmentId, form);
    return form;
  }

  private createForm(mark?: AttendanceStudent['attendance']): MarkForm {
    const form = new FormGroup({
      status: new FormControl<AttendanceStatus | ''>(mark?.status ?? '', { nonNullable: true, validators: Validators.required }),
      checkInTime: new FormControl(mark?.checkInTime?.slice(0, 5) ?? '', { nonNullable: true }),
      lateMinutes: new FormControl<number | null>(mark?.lateMinutes ?? null, { validators: [Validators.min(0), Validators.pattern(/^\d+$/)] }),
      remarks: new FormControl(mark?.remarks ?? '', { nonNullable: true, validators: Validators.maxLength(2000) }),
    }, { validators: validDetails });
    form.controls.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(status => {
      if (status !== 'LATE') form!.controls.lateMinutes.setValue(null, { emitEvent: false });
      if (status === 'ABSENT' || status === 'EXCUSED') form!.controls.checkInTime.setValue('', { emitEvent: false });
      form!.updateValueAndValidity({ emitEvent: false });
    });
    form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.revision.update(value => value + 1));
    return form;
  }

  beginCorrection(student: AttendanceStudent): void {
    const session = this.sheet()?.session;
    if (this.working() || !session || session.status === 'CANCELLED' || session.status === 'RESCHEDULED'
        || (session.attendanceSubmittedAt && !this.canCorrectSubmitted())) return;
    if (this.hasUnsavedChanges()) {
      this.error.set('Save draft or discard unsaved edits before correcting a mark.'); return;
    }
    this.editingEnrollmentId.set(student.enrollmentId);
    this.correctionForm.set(this.createForm(student.attendance));
    this.error.set(null);
  }

  cancelCorrection(): void {
    this.editingEnrollmentId.set(null); this.correctionForm.set(null);
  }

  correctionUnchanged(student: AttendanceStudent): boolean {
    const form = this.correctionForm(); const saved = student.attendance;
    return !!form && !!saved && form.controls.status.value === saved.status
      && (form.controls.checkInTime.value || null) === (saved.checkInTime?.slice(0, 5) || null)
      && form.controls.lateMinutes.value === saved.lateMinutes
      && (form.controls.remarks.value.trim() || null) === saved.remarks;
  }

  confirmCorrection(student: AttendanceStudent): void {
    const current = this.sheet(); const form = this.correctionForm();
    if (!current || !form || this.working()) return;
    form.markAllAsTouched();
    if (form.invalid) { this.error.set('Complete a valid status and any attendance details.'); return; }
    if (this.correctionUnchanged(student)) { this.error.set('Change at least one attendance detail before saving.'); return; }
    const submitted = !!current.session.attendanceSubmittedAt;
    this.dialog.open<ConfirmationDialogComponent, unknown, ConfirmationDialogResult>(ConfirmationDialogComponent, {
      data: { title: student.attendance ? 'Change saved attendance?' : 'Add missing attendance?',
        message: submitted ? 'This changes submitted attendance and records an audit entry.' : 'This changes a saved draft mark and records an audit entry.',
        confirmLabel: 'Save correction', reasonLabel: submitted ? 'Reason for correction' : undefined,
        reasonRequired: submitted },
      maxWidth: '32rem', width: 'calc(100vw - 2rem)',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (!result?.confirmed || !this.sheet() || !this.correctionForm()) return;
      this.working.set(true); this.error.set(null); this.notice.set(null);
      this.api.correct(this.id, student.enrollmentId, {
        sessionVersion: current.session.version, recordVersion: student.attendance?.version ?? null,
        status: form.controls.status.value as AttendanceStatus,
        checkInTime: form.controls.checkInTime.value || null, lateMinutes: form.controls.lateMinutes.value,
        remarks: form.controls.remarks.value.trim() || null, reason: result.reason || null,
      }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.working.set(false))).subscribe({
        next: () => { this.cancelCorrection(); this.notice.set('Attendance correction saved.'); this.load(); },
        error: error => this.handleError(error),
      });
    });
  }

  submitAttendance(): void {
    const current = this.sheet();
    if (!current?.summary || !current.summary.sessionDateReached || this.working()
        || current.session.attendanceSubmittedAt) return;
    if (this.hasUnsavedChanges()) {
      this.error.set('Save draft or discard unsaved edits before submitting attendance.'); return;
    }
    if (!current.summary.eligibleCount) {
      this.error.set('There are no eligible students to submit attendance for.'); return;
    }
    this.dialog.open<ConfirmationDialogComponent, unknown, ConfirmationDialogResult>(ConfirmationDialogComponent, {
      data: { title: 'Submit attendance?',
        message: `Present ${current.summary.presentCount}, Absent ${current.summary.absentCount}, Late ${current.summary.lateCount}, Excused ${current.summary.excusedCount}. `
          + (current.summary.unmarkedCount > 0
            ? `Mark ${current.summary.unmarkedCount} remaining unmarked eligible ${current.summary.unmarkedCount === 1 ? 'student' : 'students'} across the whole class as Absent and submit? `
            : 'All eligible students are marked. Submit attendance? ')
          + 'Existing marks stay unchanged. After submission, only an administrator can correct marks.',
        confirmLabel: current.summary.unmarkedCount > 0 ? 'Mark absent and submit' : 'Submit attendance' },
      maxWidth: '32rem', width: 'calc(100vw - 2rem)',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (!result?.confirmed) return;
      this.working.set(true); this.error.set(null); this.notice.set(null);
      this.api.submit(this.id, current.session.version, current.summary)
        .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.working.set(false))).subscribe({
          next: () => { this.notice.set('Attendance submitted.'); this.load(); },
          error: error => this.handleError(error),
        });
    });
  }

  load(preserveError = false): void {
    if (!Number.isInteger(this.id) || this.id < 1 || this.accessLost()) return;
    this.request?.unsubscribe(); this.loading.set(true); if (!preserveError) this.error.set(null);
    this.request = this.api.sheet(this.id, this.page(), this.size(), this.search.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
        next: sheet => {
          if (this.branches.activeBranchId() !== null && sheet.session.branchId !== this.branches.activeBranchId()) {
            this.loseAccess('This class is outside the active branch.'); return;
          }
          this.sheet.set(sheet); this.page.set(sheet.students.page);
          if (sheet.session.attendanceSubmittedAt || sheet.session.status === 'CANCELLED' || sheet.session.status === 'RESCHEDULED') this.scannerOpen.set(false);
          for (const row of sheet.students.content) if (row.attendance || !row.eligible) this.forms.delete(row.enrollmentId);
          this.revision.update(value => value + 1);
        },
        error: error => this.handleError(error),
      });
  }

  changePage(event: PageEvent): void {
    if (this.correctionForm()?.dirty && !window.confirm('Discard the unsaved correction?')) return;
    this.cancelCorrection();
    this.page.set(event.pageIndex); this.size.set(event.pageSize); this.load();
  }

  clearEdits(): void {
    this.forms.clear(); this.revision.update(value => value + 1); this.notice.set('Unsaved marks were discarded.');
  }

  saveDraft(): void {
    const pending = this.pendingForms();
    if (!pending.length || this.working()) return;
    pending.forEach(([, form]) => form.markAllAsTouched());
    if (pending.some(([, form]) => form.invalid)) { this.error.set('Complete a valid status and any attendance details before saving.'); return; }
    const records: AttendanceMark[] = pending.map(([enrollmentId, form]) => ({
      enrollmentId, status: form.controls.status.value as AttendanceStatus,
      checkInTime: form.controls.checkInTime.value || null,
      lateMinutes: form.controls.lateMinutes.value,
      remarks: form.controls.remarks.value.trim() || null,
    }));
    if (records.length > 500) { this.error.set('Save no more than 500 marks at once.'); return; }
    this.working.set(true); this.error.set(null); this.notice.set(null);
    this.api.saveDraft(this.id, records).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.working.set(false)))
      .subscribe({ next: result => {
        this.forms.clear(); this.revision.update(value => value + 1);
        this.notice.set(`${result.createdCount} draft ${result.createdCount === 1 ? 'mark' : 'marks'} saved; ${result.unchangedCount} already matched.`);
        this.load();
      }, error: error => this.handleError(error) });
  }

  markAllPresent(): void {
    if (this.working() || !this.sheet() || this.sheet()!.session.attendanceSubmittedAt) return;
    if (this.hasUnsavedChanges()) {
      this.error.set('Save draft or discard your unsaved marks before marking the whole class present.'); return;
    }
    this.dialog.open<ConfirmationDialogComponent, unknown, ConfirmationDialogResult>(ConfirmationDialogComponent, {
      data: { title: 'Mark all eligible students present?',
        message: 'This saves a draft Present mark for every eligible, unmarked student in this class, across all roster pages. Existing marks stay unchanged.',
        confirmLabel: 'Mark all present' },
      maxWidth: '32rem', width: 'calc(100vw - 2rem)',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (!result?.confirmed) return;
      this.working.set(true); this.error.set(null); this.notice.set(null);
      this.api.markAllPresent(this.id).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.working.set(false)))
        .subscribe({ next: counts => {
          this.notice.set(`${counts.createdCount} draft ${counts.createdCount === 1 ? 'mark' : 'marks'} saved. ${counts.skippedExistingCount} already marked; ${counts.skippedIneligibleCount} ineligible.`);
          this.load();
        }, error: error => this.handleError(error) });
    });
  }

  reason(code: string | null): string {
    if (code === 'ENROLLED_AFTER_SESSION') return 'Enrolled after this class';
    if (code === 'ENROLLMENT_NOT_ACTIVE') return 'Enrollment is no longer active';
    if (code === 'SESSION_INELIGIBLE') return 'Attendance is unavailable for this class';
    return 'Not eligible';
  }

  private handleError(error: HttpErrorResponse): void {
    if (error.status === 403) { this.loseAccess('You no longer have access to this class or batch.'); return; }
    if (error.status === 409) {
      this.forms.clear(); this.cancelCorrection(); this.revision.update(value => value + 1);
      this.error.set('The class or a mark changed while you were working. Nothing was saved. Review the latest roster before retrying.');
      this.load(true); return;
    }
    this.error.set(errorMessage(error));
  }

  loseAccess(message: string): void {
    this.scannerOpen.set(false);
    this.request?.unsubscribe(); this.forms.clear(); this.cancelCorrection(); this.revision.update(value => value + 1);
    this.sheet.set(null); this.accessLost.set(true); this.error.set(message);
  }
}
