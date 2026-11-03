package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.attendance.AttendanceCaptureSource;
import com.ihm.hotelschool.attendance.AttendanceStatus;
import java.time.Instant;
import java.time.LocalTime;

public record AttendanceScanResponse(Result result, Long enrollmentId, Long studentId,
        String registrationNumber, String studentName, String photoUrl,
        OverdueWarningResponse overdueWarning, SavedMark attendance) {
    public enum Result { SAVED, ALREADY_MARKED }
    public record SavedMark(Long id, AttendanceStatus status, LocalTime checkInTime,
            Instant markedAt, AttendanceCaptureSource captureSource) {}
}
