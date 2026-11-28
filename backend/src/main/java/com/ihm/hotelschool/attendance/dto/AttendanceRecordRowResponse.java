package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.attendance.AttendanceStatus;
import java.time.LocalDate;
import java.time.LocalTime;

/** One saved mark for the absent/late views. Contains no financial or identity-document data. */
public record AttendanceRecordRowResponse(Long attendanceId, Long sessionId, LocalDate sessionDate,
        LocalTime startTime, LocalTime endTime, Long batchId, String batchNumber, String courseName,
        Long enrollmentId, String registrationNumber, String studentName, AttendanceStatus status,
        LocalTime checkInTime, Integer lateMinutes, String remarks, boolean attendanceSubmitted) {}
