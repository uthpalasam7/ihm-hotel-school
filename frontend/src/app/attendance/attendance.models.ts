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
