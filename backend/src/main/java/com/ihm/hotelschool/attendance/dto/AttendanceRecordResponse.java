package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.attendance.AttendanceStatus;
import com.ihm.hotelschool.attendance.AttendanceCaptureSource;
import java.time.Instant;
import java.time.LocalTime;

public record AttendanceRecordResponse(Long id, AttendanceStatus status, LocalTime checkInTime,
        Integer lateMinutes, String remarks, Long markedBy, Instant markedAt,
        Long updatedBy, Instant updatedAt, Long version, AttendanceCaptureSource captureSource) {}
