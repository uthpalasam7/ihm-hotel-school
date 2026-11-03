package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.common.web.PageResponse;
import com.ihm.hotelschool.session.dto.SessionResponse;

public record AttendanceSheetResponse(SessionResponse session, PageResponse<AttendanceStudentResponse> students,
        AttendanceSummaryResponse summary) {}
