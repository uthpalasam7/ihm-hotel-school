package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import java.time.LocalDate;

public record AttendanceStudentResponse(Long enrollmentId, Long studentId, String registrationNumber,
        String studentName, String photoUrl, LocalDate enrollmentDate, EnrollmentStatus enrollmentStatus,
        boolean eligible, String ineligibleReason, AttendanceRecordResponse attendance,
        OverdueWarningResponse overdueWarning) {}
