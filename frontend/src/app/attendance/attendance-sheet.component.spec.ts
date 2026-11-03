import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AuthService } from '../core/auth/auth.service';
import { AttendanceSheet } from './attendance.models';
import { AttendanceService } from './attendance.service';
import { AttendanceSheetComponent } from './attendance-sheet.component';

const student = (id: number, name: string) => ({ enrollmentId: id, studentId: id,
  registrationNumber: `2026/CK01/${String(id).padStart(4, '0')}`, studentName: name, photoUrl: null,
  enrollmentDate: '2026-07-01', enrollmentStatus: 'ACTIVE', eligible: true, ineligibleReason: null,
  attendance: null, overdueWarning: null });
const sheet = (page = 0): AttendanceSheet => ({
  session: { id: 12, batchId: 7, batchNumber: '2026/CK01', courseName: 'Cookery', branchId: 1,
    branchName: 'IHM Hotel School', sessionDate: '2026-10-05', startTime: '09:00:00', endTime: '13:00:00',
    lecturerUserId: null, lecturerName: null, topic: null, classroom: null, status: 'SCHEDULED',
    cancellationReason: null, originalSessionId: null, remarks: null, attendanceSubmittedAt: null,
    createdAt: '', updatedAt: '', version: 0, sourceScheduleId: null, generationDate: null, reschedulingReason: null },
  students: { content: page === 0 ? [student(1, 'Alice')] : [student(2, 'Bob')], page, size: 1, totalElements: 2, totalPages: 2 },
  summary: { eligibleCount: 2, markedCount: 0, unmarkedCount: 2, sessionDateReached: true,
    presentCount: 0, absentCount: 0, lateCount: 0, excusedCount: 0 },
});

describe('AttendanceSheetComponent', () => {
  let fixture: ComponentFixture<AttendanceSheetComponent>;
  let component: AttendanceSheetComponent;
  let api: { sheet: ReturnType<typeof vi.fn>; saveDraft: ReturnType<typeof vi.fn>; markAllPresent: ReturnType<typeof vi.fn>;
    submit: ReturnType<typeof vi.fn>; correct: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let adminRole: boolean;

  beforeEach(async () => {
    localStorage.clear();
    adminRole = true;
    api = { sheet: vi.fn((_: number, page: number) => of(sheet(page))),
      saveDraft: vi.fn(() => of({ createdCount: 2, unchangedCount: 0 })),
      markAllPresent: vi.fn(() => of({ createdCount: 2, skippedExistingCount: 0, skippedIneligibleCount: 0 })),
      submit: vi.fn(() => of({ eligibleCount: 2, markedCount: 1, unmarkedCount: 1 })),
      correct: vi.fn(() => of({})) };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of({ confirmed: true }) })) };
    await TestBed.configureTestingModule({ imports: [AttendanceSheetComponent], providers: [provideRouter([]), provideHttpClient(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '12' } } } },
      { provide: AttendanceService, useValue: api }, { provide: MatDialog, useValue: dialog },
      { provide: AuthService, useValue: { hasAnyRole: () => adminRole } },
    ] }).compileComponents();
    TestBed.inject(ActiveBranchService).configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }]);
    fixture = TestBed.createComponent(AttendanceSheetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); localStorage.clear(); });

  it('keeps draft edits while moving pages and submits both marks together', () => {
    component.formFor(sheet().students.content[0]).controls.status.setValue('PRESENT');
    component.changePage({ pageIndex: 1, pageSize: 1, length: 2 });
    component.formFor(sheet(1).students.content[0]).controls.status.setValue('LATE');
    component.formFor(sheet(1).students.content[0]).controls.lateMinutes.setValue(10);
    expect(component.hasUnsavedChanges()).toBe(true);
    expect(component.pendingCount()).toBe(2);
    component.saveDraft();
    expect(api.saveDraft).toHaveBeenCalledWith(12, expect.arrayContaining([
      expect.objectContaining({ enrollmentId: 1, status: 'PRESENT' }),
      expect.objectContaining({ enrollmentId: 2, status: 'LATE', lateMinutes: 10 }),
    ]));
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('requires unsaved marks to be resolved before scanning and closes on lost access', () => {
    component.formFor(sheet().students.content[0]).controls.status.setValue('PRESENT');
    component.openScanner();
    expect(component.scannerOpen()).toBe(false);
    component.clearEdits(); component.openScanner();
    expect(component.scannerOpen()).toBe(true);
    component.loseAccess('Access removed');
    expect(component.scannerOpen()).toBe(false);
    expect(component.sheet()).toBeNull();
  });

  it('requires unsaved edits to be resolved before whole-class Mark All Present', () => {
    component.formFor(sheet().students.content[0]).controls.status.setValue('ABSENT');
    component.markAllPresent();
    expect(api.markAllPresent).not.toHaveBeenCalled();
    expect(component.error()).toContain('Save draft or discard');
    component.clearEdits(); component.markAllPresent();
    expect(dialog.open).toHaveBeenCalled();
    expect(api.markAllPresent).toHaveBeenCalledWith(12);
    expect(component.notice()).toContain('2 draft marks saved');
  });

  it('passes roster search to the server without dropping a pending mark', async () => {
    component.formFor(sheet().students.content[0]).controls.status.setValue('PRESENT');
    component.search.setValue('Bob');
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(api.sheet).toHaveBeenLastCalledWith(12, 0, 20, 'Bob');
    expect(component.pendingCount()).toBe(1);
  });

  it('validates late details and clears them when the status changes', () => {
    const form = component.formFor(sheet().students.content[0]);
    form.controls.status.setValue('LATE');
    form.controls.lateMinutes.setValue(-2);
    component.saveDraft();
    expect(api.saveDraft).not.toHaveBeenCalled();
    expect(component.error()).toContain('valid status');
    form.controls.lateMinutes.setValue(12);
    form.controls.status.setValue('ABSENT');
    expect(form.controls.lateMinutes.value).toBeNull();
    expect(form.valid).toBe(true);
  });

  it('shows saved marks read-only and clears roster when assignment access is lost', () => {
    const saved = sheet();
    saved.students.content[0].attendance = { id: 3, status: 'EXCUSED', checkInTime: null, lateMinutes: null,
      remarks: 'Medical', markedBy: 1, markedAt: '', updatedBy: 1, updatedAt: '', version: 0 };
    api.sheet.mockReturnValueOnce(of(saved)); component.load(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('EXCUSED');
    expect(fixture.nativeElement.querySelector('.mark-fields')).toBeNull();
    api.sheet.mockReturnValueOnce(throwError(() => ({ status: 403 })));
    component.load(); fixture.detectChanges();
    expect(component.sheet()).toBeNull(); expect(component.accessLost()).toBe(true);
  });

  it('shows the restricted overdue warning and whole-class status totals without disabling marking', () => {
    const current = sheet();
    current.students.content[0].overdueWarning = { totalAmount: 1250.5, currencyCode: 'LKR' };
    current.summary = { ...current.summary, markedCount: 1, unmarkedCount: 1, lateCount: 1 };
    api.sheet.mockReturnValueOnce(of(current)); component.load(); fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Payment overdue · LKR 1,250.50');
    expect(text).toContain('Late 1');
    expect(text).not.toContain('Payment history');
    component.formFor(current.students.content[0]).controls.status.setValue('PRESENT');
    component.saveDraft();
    expect(api.saveDraft).toHaveBeenCalled();
  });

  it('reloads after a draft conflict and explains that no edits were saved', () => {
    component.formFor(sheet().students.content[0]).controls.status.setValue('PRESENT');
    api.saveDraft.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    component.saveDraft();
    expect(component.hasUnsavedChanges()).toBe(false);
    expect(component.error()).toContain('Nothing was saved');
    expect(api.sheet).toHaveBeenCalledTimes(2);
  });

  it('submits whole-class counts after confirmation and blocks unsaved edits', () => {
    const marked = sheet(); marked.summary = { ...marked.summary, markedCount: 1, unmarkedCount: 1, presentCount: 1 };
    api.sheet.mockReturnValueOnce(of(marked)); component.load();
    component.formFor(marked.students.content[0]).controls.status.setValue('ABSENT');
    component.submitAttendance();
    expect(api.submit).not.toHaveBeenCalled();
    component.clearEdits(); component.submitAttendance();
    expect(dialog.open).toHaveBeenCalled();
    expect(api.submit).toHaveBeenCalledWith(12, 0, marked.summary);
    const options = dialog.open.mock.calls.at(-1)![1];
    expect(options.data.message).toContain('Mark 1 remaining unmarked eligible student');
    expect(options.data.confirmLabel).toBe('Mark absent and submit');
  });

  it('allows an all-absent class only after confirmation and does nothing when cancelled', () => {
    fixture.detectChanges();
    const submit = fixture.nativeElement.querySelector('.attendance-summary button') as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    dialog.open.mockReturnValueOnce({ afterClosed: () => of({ confirmed: false }) });
    component.submitAttendance();
    expect(api.submit).not.toHaveBeenCalled();
    expect(dialog.open.mock.calls.at(-1)![1].data.message).toContain('Mark 2 remaining unmarked eligible students');
    component.submitAttendance();
    expect(api.submit).toHaveBeenCalledWith(12, 0, sheet().summary);
  });

  it('disables final submission for a future class while keeping draft marking available', () => {
    const future = sheet();
    future.summary = { ...future.summary, markedCount: 1, unmarkedCount: 1, presentCount: 1, sessionDateReached: false };
    api.sheet.mockReturnValueOnce(of(future)); component.load(); fixture.detectChanges();
    const submit = fixture.nativeElement.querySelector('.attendance-summary button') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('on or after the class date');
    expect((fixture.nativeElement.querySelector('.toolbar-actions button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('confirms a draft correction with its versions and requires a reason after submission', () => {
    const marked = sheet();
    marked.students.content[0].attendance = { id: 3, status: 'PRESENT', checkInTime: null, lateMinutes: null,
      remarks: null, markedBy: 1, markedAt: '', updatedBy: 1, updatedAt: '', version: 4 };
    api.sheet.mockReturnValueOnce(of(marked)); component.load();
    component.beginCorrection(marked.students.content[0]);
    expect(component.correctionUnchanged(marked.students.content[0])).toBe(true);
    component.correctionForm()?.controls.status.setValue('LATE');
    component.correctionForm()?.controls.lateMinutes.setValue(10);
    expect(component.correctionUnchanged(marked.students.content[0])).toBe(false);
    component.confirmCorrection(marked.students.content[0]);
    expect(api.correct).toHaveBeenCalledWith(12, 1, expect.objectContaining({
      sessionVersion: 0, recordVersion: 4, status: 'LATE', lateMinutes: 10,
    }));
    marked.session.attendanceSubmittedAt = '2026-10-08T09:00:00Z';
    api.sheet.mockReturnValueOnce(of(marked)); component.load();
    adminRole = false;
    component.beginCorrection(marked.students.content[0]);
    expect(component.correctionForm()).toBeNull();
  });

  it('clears correction controls and reloads after a stale-version conflict', () => {
    const marked = sheet();
    marked.students.content[0].attendance = { id: 3, status: 'PRESENT', checkInTime: null, lateMinutes: null,
      remarks: null, markedBy: 1, markedAt: '', updatedBy: 1, updatedAt: '', version: 0 };
    api.sheet.mockReturnValueOnce(of(marked)); component.load();
    component.beginCorrection(marked.students.content[0]);
    component.correctionForm()?.controls.status.setValue('ABSENT');
    api.correct.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    component.confirmCorrection(marked.students.content[0]);
    expect(component.correctionForm()).toBeNull();
    expect(component.error()).toContain('changed while you were working');
  });
});
