import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AttendanceService } from './attendance.service';
import { AttendancePrintComponent } from './attendance-print.component';
import { AttendanceSheet } from './attendance.models';

const sheet: AttendanceSheet = {
  session: { id: 12, batchId: 7, batchNumber: '2026/CK01', courseName: 'Cookery', branchId: 1,
    branchName: 'IHM Hotel School', sessionDate: '2026-10-08', startTime: '09:00:00', endTime: '13:00:00',
    lecturerUserId: null, lecturerName: null, topic: null, classroom: null, status: 'SCHEDULED',
    cancellationReason: null, originalSessionId: null, remarks: null, attendanceSubmittedAt: null,
    createdAt: '', updatedAt: '', version: 0, sourceScheduleId: null, generationDate: null, reschedulingReason: null },
  students: { content: [{ enrollmentId: 101, studentId: 10, registrationNumber: '2026/CK01/0101', studentName: 'Student One',
    photoUrl: null, enrollmentDate: '2026-07-01', enrollmentStatus: 'ACTIVE', eligible: true, ineligibleReason: null,
    attendance: null, overdueWarning: { currencyCode: 'LKR', totalAmount: 750 } }],
    page: 1, size: 100, totalElements: 201, totalPages: 3 },
  summary: { eligibleCount: 201, markedCount: 0, unmarkedCount: 201, sessionDateReached: true,
    presentCount: 0, absentCount: 0, lateCount: 0, excusedCount: 0 },
};

describe('AttendancePrintComponent', () => {
  it('prints a numbered 100-student part without financial details', async () => {
    const api = { sheet: vi.fn(() => of(sheet)) };
    await TestBed.configureTestingModule({ imports: [AttendancePrintComponent], providers: [provideRouter([]),
      { provide: AttendanceService, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 12 }) },
        queryParamMap: of(convertToParamMap({ page: 1 })) } },
    ] }).compileComponents();
    TestBed.inject(ActiveBranchService).configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }]);
    const fixture = TestBed.createComponent(AttendancePrintComponent);
    fixture.detectChanges();
    expect(api.sheet).toHaveBeenCalledWith(12, 1, 100, '');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Part 2 of 3');
    expect(text).toContain('2026/CK01/0101');
    const cells = fixture.nativeElement.querySelectorAll('tbody tr td');
    expect(cells[3].textContent.trim()).toBe('');
    expect(cells[4].textContent.trim()).toBe('');
    expect(text).not.toContain('LKR');
    expect(text).not.toContain('Payment overdue');
    fixture.destroy();
  });

  it('prints saved marks and unmarked students without financial details and keeps mode across parts', async () => {
    const response = structuredClone(sheet);
    const base = response.students.content[0];
    response.students.content = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', null].map((status, index) => ({
      ...base, enrollmentId: 101 + index,
      attendance: status ? { id: index + 1, status: status as 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED',
        checkInTime: null, lateMinutes: null, remarks: 'Saved note', markedBy: 1, markedAt: '',
        updatedBy: 1, updatedAt: '', version: 0 } : null,
    }));
    await TestBed.configureTestingModule({ imports: [AttendancePrintComponent], providers: [provideRouter([]),
      { provide: AttendanceService, useValue: { sheet: vi.fn(() => of(response)) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 12 }) },
        queryParamMap: of(convertToParamMap({ page: 1, mode: 'saved' })) } },
    ] }).compileComponents();
    TestBed.inject(ActiveBranchService).configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }]);
    const fixture = TestBed.createComponent(AttendancePrintComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    for (const status of ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'UNMARKED']) expect(text.toUpperCase()).toContain(status);
    expect(text).toContain('Saved note');
    expect(text).toContain('Draft attendance');
    expect(text).not.toContain('750');
    expect(text).not.toContain('LKR');
    const next = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>)
      .find(link => link.textContent?.includes('Next part'));
    expect(next?.getAttribute('href')).toContain('mode=saved');
    fixture.destroy();
  });

  it('does not expose a roster after authorization fails', async () => {
    const api = { sheet: vi.fn(() => throwError(() => ({ status: 403 }))) };
    await TestBed.configureTestingModule({ imports: [AttendancePrintComponent], providers: [provideRouter([]),
      { provide: AttendanceService, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 12 }) },
        queryParamMap: of(convertToParamMap({})) } },
    ] }).compileComponents();
    TestBed.inject(ActiveBranchService).configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }]);
    const fixture = TestBed.createComponent(AttendancePrintComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('no longer have access');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
    fixture.destroy();
  });

  it('clears the printed roster when staff switch to another branch', async () => {
    const api = { sheet: vi.fn(() => of(sheet)) };
    await TestBed.configureTestingModule({ imports: [AttendancePrintComponent], providers: [provideRouter([]),
      { provide: AttendanceService, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 12 }) },
        queryParamMap: of(convertToParamMap({})) } },
    ] }).compileComponents();
    const branches = TestBed.inject(ActiveBranchService);
    branches.configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' },
      { id: 2, code: 'IHM-2', name: 'Another branch' }]);
    const fixture = TestBed.createComponent(AttendancePrintComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('table')).not.toBeNull();
    branches.selectBranch(2); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('outside the active branch');
    fixture.destroy();
  });
});
