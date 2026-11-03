package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.common.web.ConflictException;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import com.ihm.hotelschool.session.ClassSession;
import com.ihm.hotelschool.session.SessionStatus;
import java.time.LocalDate;

public final class AttendanceEligibility {
    private AttendanceEligibility() {}

    public static String reason(SessionStatus sessionStatus, LocalDate sessionDate,
            EnrollmentStatus enrollmentStatus, LocalDate enrollmentDate) {
        if (sessionStatus != SessionStatus.SCHEDULED && sessionStatus != SessionStatus.COMPLETED)
            return "SESSION_INELIGIBLE";
        if (enrollmentStatus != EnrollmentStatus.ACTIVE) return "ENROLLMENT_NOT_ACTIVE";
        if (enrollmentDate.isAfter(sessionDate)) return "ENROLLED_AFTER_SESSION";
        return null;
    }

    public static void requireEligible(Enrollment enrollment, ClassSession session) {
        if (!enrollment.getBatch().getId().equals(session.getBatch().getId()))
            throw new ConflictException("Enrollment does not belong to the session batch");
        String reason = reason(session.getStatus(), session.getSessionDate(),
                enrollment.getStatus(), enrollment.getEnrollmentDate());
        if (reason != null) throw new ConflictException("Attendance is not eligible: " + reason);
    }
}
