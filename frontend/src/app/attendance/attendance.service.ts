import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { PageResponse } from '../shared/page.model';
import { AttendanceCorrection, AttendanceMark, AttendanceOverviewFilters, AttendanceRecord, AttendanceRecordRow, AttendanceSaveResult, AttendanceScanResult, AttendanceSheet, AttendanceStatus, AttendanceSummary, BatchAttendancePercentages, IncompleteSession, MarkAllResult, ScanCaptureMethod } from './attendance.models';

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

  incompleteSessions(filters: AttendanceOverviewFilters) {
    return this.http.get<PageResponse<IncompleteSession>>('/api/v1/attendance/incomplete-sessions', { params: overviewParams(filters) });
  }

  records(status: Extract<AttendanceStatus, 'ABSENT' | 'LATE'>, filters: AttendanceOverviewFilters) {
    return this.http.get<PageResponse<AttendanceRecordRow>>('/api/v1/attendance/records', {
      params: overviewParams(filters).set('status', status),
    });
  }

  percentages(batchId: number, filters: AttendanceOverviewFilters) {
    return this.http.get<BatchAttendancePercentages>(`/api/v1/attendance/batches/${batchId}/percentages`, {
      params: overviewParams({ ...filters, batchId: undefined }),
    });
  }
}

function overviewParams(filters: AttendanceOverviewFilters): HttpParams {
  let params = new HttpParams().set('page', filters.page).set('size', filters.size);
  if (filters.batchId) params = params.set('batchId', filters.batchId);
  if (filters.dateFrom) params = params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params = params.set('dateTo', filters.dateTo);
  if (filters.search?.trim()) params = params.set('search', filters.search.trim());
  return params;
}
