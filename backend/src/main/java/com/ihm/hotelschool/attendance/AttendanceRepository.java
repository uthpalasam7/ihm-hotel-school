package com.ihm.hotelschool.attendance;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import java.time.LocalDate;
import java.util.Optional;

public interface AttendanceRepository extends JpaRepository<Attendance, Long> {
    interface StatusCount {
        AttendanceStatus getStatus();
        long getTotal();
    }
    boolean existsBySessionId(Long sessionId);
    List<Attendance> findBySessionIdAndEnrollmentIdIn(Long sessionId, List<Long> enrollmentIds);
    Optional<Attendance> findBySessionIdAndEnrollmentId(Long sessionId, Long enrollmentId);
    @Query("select count(a) from Attendance a where a.session.id = :sessionId and a.enrollment.status = :status and a.enrollment.enrollmentDate <= :sessionDate")
    long countEligibleMarks(Long sessionId, EnrollmentStatus status, LocalDate sessionDate);

    @Query("""
            select a.status as status, count(a) as total from Attendance a
            where a.session.id = :sessionId and a.enrollment.status = :status
              and a.enrollment.enrollmentDate <= :sessionDate
            group by a.status
            """)
    List<StatusCount> countEligibleMarksByStatus(Long sessionId, EnrollmentStatus status, LocalDate sessionDate);
}
