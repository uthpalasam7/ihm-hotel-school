package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.common.web.PageResponse;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Batch attendance percentages. Batch totals cover every enrollment in the batch and are not
 * affected by roster search or pagination. {@code calculation} states the rule shown to users.
 */
public record BatchAttendancePercentagesResponse(Long batchId, String batchNumber, String courseName,
        LocalDate dateFrom, LocalDate dateTo, long submittedSessionCount, long incompleteSessionCount,
        long excludedSessionCount, long presentCount, long lateCount, long absentCount, long excusedCount,
        BigDecimal attendancePercentage, String calculation, PageResponse<AttendancePercentageRowResponse> students) {}
