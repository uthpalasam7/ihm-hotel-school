package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Attendance totals for one enrollment across submitted, attendance-eligible sessions.
 * {@code attendancePercentage} is null when no Present, Late or Absent mark is counted.
 * {@code unmarkedCount} is reported only for active enrollments and never affects the percentage.
 */
public record AttendancePercentageRowResponse(Long enrollmentId, Long studentId, String registrationNumber,
        String studentName, EnrollmentStatus enrollmentStatus, LocalDate enrollmentDate,
        long presentCount, long lateCount, long absentCount, long excusedCount, Long unmarkedCount,
        long countedMarks, BigDecimal attendancePercentage) {}
