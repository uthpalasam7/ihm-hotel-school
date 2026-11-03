import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { AttendanceCorrection, AttendanceMark, AttendanceRecord, AttendanceSaveResult, AttendanceScanResult, AttendanceSheet, AttendanceSummary, MarkAllResult, ScanCaptureMethod } from './attendance.models';

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpClient);

  sheet(sessionId: number, page: number, size: number, search: string) {
    const params = new HttpParams().set('page', page).set('size', size).set('search', search);
    return this.http.get<AttendanceSheet>(`/api/v1/sessions/${sessionId}/attendance-sheet`, { params });
  }

  saveDraft(sessionId: number, records: AttendanceMark[]) {
    return this.http.put<AttendanceSaveResult>(`/api/v1/sessions/${sessionId}/attendance`, { records });
  }

  markAllPresent(sessionId: number) {
    return this.http.post<MarkAllResult>(`/api/v1/sessions/${sessionId}/attendance/mark-all-present`, {});
  }

  submit(sessionId: number, sessionVersion: number, summary: AttendanceSummary) {
    return this.http.post<AttendanceSummary>(`/api/v1/sessions/${sessionId}/attendance/submit`, {
      sessionVersion, expectedEligibleCount: summary.eligibleCount,
      expectedMarkedCount: summary.markedCount, expectedUnmarkedCount: summary.unmarkedCount,
      confirmUnmarkedAsAbsent: summary.unmarkedCount > 0,
    });
  }

  correct(sessionId: number, enrollmentId: number, correction: AttendanceCorrection) {
    return this.http.put<AttendanceRecord>(`/api/v1/sessions/${sessionId}/attendance/${enrollmentId}`, correction);
  }

  scan(sessionId: number, token: string, captureMethod: ScanCaptureMethod) {
    return this.http.post<AttendanceScanResult>(`/api/v1/sessions/${sessionId}/attendance/scans`, { token, captureMethod });
  }
}
