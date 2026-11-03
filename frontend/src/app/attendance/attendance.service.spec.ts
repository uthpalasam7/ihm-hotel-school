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
