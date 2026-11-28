import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Batch } from '../batches/batch.models';
import { BatchService } from '../batches/batch.service';
import { ActiveBranchService } from '../core/auth/active-branch.service';
import { AttendanceOverviewComponent } from './attendance-overview.component';
import { AttendanceRecordRow, BatchAttendancePercentages, IncompleteSession } from './attendance.models';
import { AttendanceService } from './attendance.service';

const page = <T>(content: T[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 });
const batch = { id: 7, batchNumber: '2026/CK01', course: { name: 'Cookery' }, branch: { id: 1 } } as unknown as Batch;
const incomplete: IncompleteSession = { sessionId: 12, sessionDate: '2026-07-16', startTime: '09:00:00', endTime: '13:00:00',
  batchId: 7, batchNumber: '2026/CK01', courseName: 'Cookery', lecturerId: null, lecturerName: 'Lecturer One', topic: null,
  eligibleCount: 4, markedCount: 1, unmarkedCount: 3 };
const lateRow: AttendanceRecordRow = { attendanceId: 3, sessionId: 12, sessionDate: '2026-07-16', startTime: '09:00:00',
  endTime: '13:00:00', batchId: 7, batchNumber: '2026/CK01', courseName: 'Cookery', enrollmentId: 101,
  registrationNumber: '2026/CK01/0001', studentName: 'Bob', status: 'LATE', checkInTime: '09:12:00', lateMinutes: 12,
  remarks: null, attendanceSubmitted: false };
const percentages: BatchAttendancePercentages = { batchId: 7, batchNumber: '2026/CK01', courseName: 'Cookery',
  dateFrom: null, dateTo: null, submittedSessionCount: 2, incompleteSessionCount: 1, excludedSessionCount: 1,
  presentCount: 2, lateCount: 1, absentCount: 3, excusedCount: 1, attendancePercentage: 50,
  calculation: 'Attendance % = (Present + Late) ÷ (Present + Late + Absent) × 100. Excused marks are excluded from both.',
  students: page([{ enrollmentId: 101, studentId: 1, registrationNumber: '2026/CK01/0003', studentName: 'Cara',
    enrollmentStatus: 'ACTIVE', enrollmentDate: '2026-07-01', presentCount: 0, lateCount: 0, absentCount: 1,
    excusedCount: 1, unmarkedCount: 0, countedMarks: 1, attendancePercentage: 0 },
  { enrollmentId: 102, studentId: 2, registrationNumber: '2026/CK01/0004', studentName: 'Dan',
    enrollmentStatus: 'WITHDRAWN', enrollmentDate: '2026-07-15', presentCount: 0, lateCount: 0, absentCount: 0,
    excusedCount: 0, unmarkedCount: null, countedMarks: 0, attendancePercentage: null }]) };

async function setup(query: Record<string, string> = {}, overrides: Record<string, ReturnType<typeof vi.fn>> = {}) {
  const api = {
    incompleteSessions: vi.fn(() => of(page([incomplete]))),
    records: vi.fn(() => of(page([lateRow]))),
    percentages: vi.fn(() => of(percentages)),
    ...overrides,
  };
  const batches = { list: vi.fn(() => of(page([batch]))), get: vi.fn(() => of(batch)) };
  await TestBed.configureTestingModule({ imports: [AttendanceOverviewComponent], providers: [provideRouter([]), provideNativeDateAdapter(),
    { provide: AttendanceService, useValue: api },
    { provide: BatchService, useValue: batches },
    { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
  ] }).compileComponents();
  TestBed.inject(ActiveBranchService).configure([{ id: 1, code: 'IHM-MAIN', name: 'IHM Hotel School' }]);
  const fixture = TestBed.createComponent(AttendanceOverviewComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, api, batches, component: fixture.componentInstance };
}

describe('AttendanceOverviewComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('opens on held sessions awaiting submission with a link to each sheet', async () => {
    const { fixture, api } = await setup();
    expect(api.incompleteSessions).toHaveBeenCalledWith({ page: 0, size: 20 });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Lecturer One');
    expect(text).toContain('1 of 4');
    const link = fixture.nativeElement.querySelector('a[href="/sessions/12/attendance"]');
    expect(link).toBeTruthy();
  });

  it('loads late marks with the applied student search and shows draft state and late details', async () => {
    const { fixture, api, component } = await setup();
    component.search.setValue(' Bob ');
    component.applyFilters();
    component.setView('late');
    fixture.detectChanges();
    expect(api.records).toHaveBeenLastCalledWith('LATE', { page: 0, size: 20, search: 'Bob' });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('12 min late');
    expect(text).toContain('draft');
  });

  it('asks for a batch before percentages and never calls the API without one', async () => {
    const { fixture, api, component } = await setup();
    component.setView('percentages');
    fixture.detectChanges();
    expect(api.percentages).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Select a batch');
    expect(fixture.nativeElement.textContent).toContain('Excused marks are excluded from both');
  });

  it('keeps asking for a batch until a chosen batch is applied', async () => {
    const { fixture, api, component } = await setup({ view: 'percentages' });
    component.chooseBatch({ option: { value: batch } } as never);
    fixture.detectChanges();
    expect(api.percentages).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Select a batch');
    expect(fixture.nativeElement.textContent).not.toContain('No students in this batch');
    component.applyFilters();
    fixture.detectChanges();
    expect(api.percentages).toHaveBeenCalledWith(7, { page: 0, size: 20, batchId: 7, search: '' });
  });

  it('shows batch and student percentages with the stated calculation and no financial details', async () => {
    const { fixture, api } = await setup({ view: 'percentages', batchId: '7' });
    expect(api.percentages).toHaveBeenCalledWith(7, { page: 0, size: 20, batchId: 7, search: '' });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('50.0%');
    expect(text).toContain('Excused marks are excluded from both');
    expect(text).toContain('1 (not counted)');
    expect(text).toContain('No counted marks');
    expect(text).toContain('withdrawn');
    expect(text).toContain('Show incomplete sheets');
    expect(text).not.toContain('LKR');
    expect(text).not.toContain('overdue');
  });

  it('rejects a reversed date range and an unselected typed batch without loading', async () => {
    const { component, api } = await setup();
    api.incompleteSessions.mockClear();
    component.dateFrom.setValue('2026-07-10');
    component.dateTo.setValue('2026-07-01');
    component.applyFilters();
    expect(component.filterError()).toContain('end date');
    component.dateTo.setValue(null);
    component.batchSearch.setValue('CK0');
    component.applyFilters();
    expect(component.filterError()).toContain('Select a batch');
    expect(api.incompleteSessions).not.toHaveBeenCalled();
  });

  it('shows the API error with a retry', async () => {
    const failing = vi.fn(() => throwError(() => ({ status: 500, error: { message: 'Server unavailable' } })));
    const { fixture } = await setup({}, { incompleteSessions: failing });
    expect(fixture.nativeElement.textContent).toContain('Something went wrong');
    expect(fixture.nativeElement.textContent).toContain('Try again');
  });
});
