package com.ihm.hotelschool.attendance.dto;

public record AttendanceSummaryResponse(long eligibleCount, long markedCount, long unmarkedCount,
        boolean sessionDateReached, long presentCount, long absentCount, long lateCount, long excusedCount) {}
