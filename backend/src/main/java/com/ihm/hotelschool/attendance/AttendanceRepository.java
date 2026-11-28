package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import com.ihm.hotelschool.session.SessionStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface AttendanceRepository extends JpaRepository<Attendance, Long>, JpaSpecificationExecutor<Attendance> {
    interface StatusCount {
        AttendanceStatus getStatus();
        long getTotal();
    }
    interface KeyedStatusCount {
        Long getGroupId();
        AttendanceStatus getStatus();
        long getTotal();
    }
    interface KeyedCount {
        Long getGroupId();
        long getTotal();
    }
    interface SessionCounts {
        Long getSubmitted();
        Long getIncomplete();
        Long getExcluded();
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

    @Override
    @EntityGraph(attributePaths = {"session", "session.batch", "session.batch.course", "enrollment", "enrollment.student"})
    Page<Attendance> findAll(Specification<Attendance> specification, Pageable pageable);

    // ---- Phase 8.7 percentage and incomplete-sheet aggregates ----
    // "Counted" sessions are attendance-eligible (SCHEDULED/COMPLETED) sessions whose sheet was submitted.

    @Query("""
            select
              sum(case when s.status in (:scheduled, :completed) and s.attendanceSubmittedAt is not null then 1 else 0 end) as submitted,
              sum(case when s.status in (:scheduled, :completed) and s.attendanceSubmittedAt is null
                        and s.sessionDate <= :today then 1 else 0 end) as incomplete,
              sum(case when s.status not in (:scheduled, :completed) then 1 else 0 end) as excluded
            from ClassSession s
            where s.batch.id = :batchId and s.sessionDate between :dateFrom and :dateTo
            """)
    SessionCounts countBatchSessions(Long batchId, LocalDate dateFrom, LocalDate dateTo, LocalDate today,
            SessionStatus scheduled, SessionStatus completed);

    @Query("""
            select a.status as status, count(a) as total from Attendance a join a.session s
            where s.batch.id = :batchId and s.attendanceSubmittedAt is not null
              and s.status in (:scheduled, :completed) and s.sessionDate between :dateFrom and :dateTo
            group by a.status
            """)
    List<StatusCount> countSubmittedMarksByStatus(Long batchId, LocalDate dateFrom, LocalDate dateTo,
            SessionStatus scheduled, SessionStatus completed);

    @Query("""
            select a.enrollment.id as groupId, a.status as status, count(a) as total from Attendance a join a.session s
            where a.enrollment.id in :enrollmentIds and s.attendanceSubmittedAt is not null
              and s.status in (:scheduled, :completed) and s.sessionDate between :dateFrom and :dateTo
            group by a.enrollment.id, a.status
            """)
    List<KeyedStatusCount> countSubmittedMarksByEnrollment(Collection<Long> enrollmentIds, LocalDate dateFrom,
            LocalDate dateTo, SessionStatus scheduled, SessionStatus completed);

    @Query("""
            select e.id as groupId, count(s) as total from Enrollment e, ClassSession s
            where e.id in :enrollmentIds and s.batch.id = e.batch.id and s.attendanceSubmittedAt is not null
              and s.status in (:scheduled, :completed) and s.sessionDate >= e.enrollmentDate
              and s.sessionDate between :dateFrom and :dateTo
            group by e.id
            """)
    List<KeyedCount> countSubmittedSessionsSinceEnrollment(Collection<Long> enrollmentIds, LocalDate dateFrom,
            LocalDate dateTo, SessionStatus scheduled, SessionStatus completed);

    @Query("""
            select s.id as groupId, count(e) as total from ClassSession s, Enrollment e
            where s.id in :sessionIds and e.batch.id = s.batch.id and e.status = :active
              and e.enrollmentDate <= s.sessionDate
            group by s.id
            """)
    List<KeyedCount> countEligibleEnrollmentsBySession(Collection<Long> sessionIds, EnrollmentStatus active);

    @Query("""
            select s.id as groupId, count(a) as total from Attendance a join a.session s join a.enrollment e
            where s.id in :sessionIds and e.status = :active and e.enrollmentDate <= s.sessionDate
            group by s.id
            """)
    List<KeyedCount> countEligibleMarksBySession(Collection<Long> sessionIds, EnrollmentStatus active);
}
