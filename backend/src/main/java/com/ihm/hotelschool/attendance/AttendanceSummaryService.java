package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.AttendanceSummaryResponse;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.enrollment.EnrollmentRepository;
import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import com.ihm.hotelschool.session.ClassSession;
import com.ihm.hotelschool.session.SessionStatus;
import com.ihm.hotelschool.session.dto.SessionResponse;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;

@Service
public class AttendanceSummaryService {
    private final EnrollmentRepository enrollments;
    private final AttendanceRepository attendance;
    private final Clock clock;
    private final ZoneId zone;

    public AttendanceSummaryService(EnrollmentRepository enrollments, AttendanceRepository attendance, Clock clock,
            @Value("${app.timezone:Asia/Colombo}") String timezone) {
        this.enrollments = enrollments;
        this.attendance = attendance;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    public AttendanceSummaryResponse summary(ClassSession session) {
        return count(session.getId(), session.getBatch().getId(), session.getSessionDate(), session.getStatus());
    }

    public AttendanceSummaryResponse summary(SessionResponse session) {
        return count(session.id(), session.batchId(), session.sessionDate(), session.status());
    }

    private AttendanceSummaryResponse count(Long sessionId, Long batchId, LocalDate sessionDate, SessionStatus status) {
        boolean dateReached = !sessionDate.isAfter(LocalDate.now(clock.withZone(zone)));
        if (status != SessionStatus.SCHEDULED && status != SessionStatus.COMPLETED) {
            return new AttendanceSummaryResponse(0, 0, 0, dateReached, 0, 0, 0, 0);
        }
        Specification<Enrollment> eligible = (root, query, cb) -> cb.and(
                cb.equal(root.get("batch").get("id"), batchId),
                cb.equal(root.get("status"), EnrollmentStatus.ACTIVE),
                cb.lessThanOrEqualTo(root.get("enrollmentDate"), sessionDate));
        long eligibleCount = enrollments.count(eligible);
        var counts = new EnumMap<AttendanceStatus, Long>(AttendanceStatus.class);
        for (var row : attendance.countEligibleMarksByStatus(sessionId, EnrollmentStatus.ACTIVE, sessionDate)) {
            counts.put(row.getStatus(), row.getTotal());
        }
        long present = counts.getOrDefault(AttendanceStatus.PRESENT, 0L);
        long absent = counts.getOrDefault(AttendanceStatus.ABSENT, 0L);
        long late = counts.getOrDefault(AttendanceStatus.LATE, 0L);
        long excused = counts.getOrDefault(AttendanceStatus.EXCUSED, 0L);
        long markedCount = present + absent + late + excused;
        return new AttendanceSummaryResponse(eligibleCount, markedCount, eligibleCount - markedCount,
                dateReached, present, absent, late, excused);
    }
}
