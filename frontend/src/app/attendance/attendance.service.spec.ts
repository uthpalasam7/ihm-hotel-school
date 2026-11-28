import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AttendanceSummary } from './attendance.models';
import { AttendanceService } from './attendance.service';

describe('AttendanceService scan', () => {
  let api: AttendanceService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AttendanceService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends explicit absence confirmation and reviewed whole-class counts on submission', () => {
    const summary: AttendanceSummary = { eligibleCount: 2, markedCount: 1, unmarkedCount: 1,
      presentCount: 1, absentCount: 0, lateCount: 0, excusedCount: 0, sessionDateReached: true };
    api.submit(12, 3, summary).subscribe();
    const request = http.expectOne('/api/v1/sessions/12/attendance/submit');
    expect(request.request.body).toEqual({ sessionVersion: 3, expectedEligibleCount: 2,
      expectedMarkedCount: 1, expectedUnmarkedCount: 1, confirmUnmarkedAsAbsent: true });
    request.flush({ ...summary, markedCount: 2, unmarkedCount: 0, absentCount: 1 });
  });

  it('sends the card credential only in the selected session request body', () => {
    const token = 'A'.repeat(43);
    api.scan(12, token, 'CAMERA').subscribe();
    const request = http.expectOne('/api/v1/sessions/12/attendance/scans');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ token, captureMethod: 'CAMERA' });
    expect(request.request.urlWithParams).not.toContain(token);
    request.flush({ result: 'SAVED' });
  });
});

describe('AttendanceService overview', () => {
  let api: AttendanceService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AttendanceService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends only applied overview filters as query parameters', () => {
    api.records('ABSENT', { page: 1, size: 50, batchId: 7, dateFrom: '2026-07-01', search: '  ' }).subscribe();
    const request = http.expectOne(r => r.url === '/api/v1/attendance/records');
    expect(request.request.params.keys().sort()).toEqual(['batchId', 'dateFrom', 'page', 'size', 'status']);
    expect(request.request.params.get('status')).toBe('ABSENT');
    request.flush({ content: [], page: 1, size: 50, totalElements: 0, totalPages: 0 });
  });

  it('puts the batch in the percentages path rather than the query', () => {
    api.percentages(7, { page: 0, size: 20, batchId: 7, search: 'Ali' }).subscribe();
    const request = http.expectOne(r => r.url === '/api/v1/attendance/batches/7/percentages');
    expect(request.request.params.get('batchId')).toBeNull();
    expect(request.request.params.get('search')).toBe('Ali');
    request.flush({});
  });

  it('requests incomplete sessions', () => {
    api.incompleteSessions({ page: 0, size: 20 }).subscribe();
    http.expectOne(r => r.url === '/api/v1/attendance/incomplete-sessions').flush({ content: [] });
  });
});
