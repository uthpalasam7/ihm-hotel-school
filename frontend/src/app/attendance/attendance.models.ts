import { PageResponse } from '../shared/page.model';
import { ClassSession } from '../sessions/session.models';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceRecord {
  id: number;
  status: AttendanceStatus;
  checkInTime: string | null;
  lateMinutes: number | null;
  remarks: string | null;
  markedBy: number;
  markedAt: string;
  updatedBy: number;
  updatedAt: string;
  version: number;
  captureSource?: 'MANUAL' | 'QR_CAMERA' | 'QR_USB_SCANNER';
}

export interface AttendanceStudent {
  enrollmentId: number;
  studentId: number;
  registrationNumber: string;
  studentName: string;
  photoUrl: string | null;
  enrollmentDate: string;
  enrollmentStatus: string;
  eligible: boolean;
  ineligibleReason: string | null;
  attendance: AttendanceRecord | null;
  overdueWarning: { totalAmount: number; currencyCode: string } | null;
}

export interface AttendanceSheet {
  session: ClassSession;
  students: PageResponse<AttendanceStudent>;
  summary: AttendanceSummary;
}

export interface AttendanceSummary { eligibleCount: number; markedCount: number; unmarkedCount: number;
  sessionDateReached: boolean; presentCount: number; absentCount: number; lateCount: number; excusedCount: number; }

export interface AttendanceMark {
  enrollmentId: number;
  status: AttendanceStatus;
  checkInTime: string | null;
  lateMinutes: number | null;
  remarks: string | null;
}

export interface AttendanceSaveResult { createdCount: number; unchangedCount: number; }
export interface MarkAllResult { createdCount: number; skippedExistingCount: number; skippedIneligibleCount: number; }
export interface AttendanceCorrection extends Omit<AttendanceMark, 'enrollmentId'> {
  sessionVersion: number;
  recordVersion: number | null;
  reason: string | null;
}

export type ScanCaptureMethod = 'CAMERA' | 'USB_SCANNER';
export interface AttendanceScanResult {
  result: 'SAVED' | 'ALREADY_MARKED';
  enrollmentId: number;
  studentId: number;
  registrationNumber: string;
  studentName: string;
  photoUrl: string | null;
  overdueWarning: { totalAmount: number; currencyCode: string } | null;
  attendance: Pick<AttendanceRecord, 'id' | 'status' | 'checkInTime' | 'markedAt' | 'captureSource'>;
}

// ---- Phase 8.7 attendance overview ----
export interface AttendanceOverviewFilters {
  batchId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page: number;
  size: number;
}

export interface IncompleteSession {
  sessionId: number;
  sessionDate: string;
  startTime: string;
  endTime: string;
  batchId: number;
  batchNumber: string;
  courseName: string;
  lecturerId: number | null;
  lecturerName: string | null;
  topic: string | null;
  eligibleCount: number;
  markedCount: number;
  unmarkedCount: number;
}

export interface AttendanceRecordRow {
  attendanceId: number;
  sessionId: number;
  sessionDate: string;
  startTime: string;
  endTime: string;
  batchId: number;
  batchNumber: string;
  courseName: string;
  enrollmentId: number;
  registrationNumber: string;
  studentName: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  lateMinutes: number | null;
  remarks: string | null;
  attendanceSubmitted: boolean;
}

export interface AttendancePercentageRow {
  enrollmentId: number;
  studentId: number;
  registrationNumber: string;
  studentName: string;
  enrollmentStatus: string;
  enrollmentDate: string;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  unmarkedCount: number | null;
  countedMarks: number;
  attendancePercentage: number | null;
}

export interface BatchAttendancePercentages {
  batchId: number;
  batchNumber: string;
  courseName: string;
  dateFrom: string | null;
  dateTo: string | null;
  submittedSessionCount: number;
  incompleteSessionCount: number;
  excludedSessionCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendancePercentage: number | null;
  calculation: string;
  students: PageResponse<AttendancePercentageRow>;
}
