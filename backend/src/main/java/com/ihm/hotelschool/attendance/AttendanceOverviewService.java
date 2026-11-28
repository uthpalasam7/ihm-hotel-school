package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.*;
import com.ihm.hotelschool.batch.CourseBatch;
import com.ihm.hotelschool.common.security.CurrentActorService.CurrentActor;
import com.ihm.hotelschool.common.web.PageResponse;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.enrollment.EnrollmentRepository;
import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import com.ihm.hotelschool.session.ClassSession;
import com.ihm.hotelschool.session.ClassSessionRepository;
import com.ihm.hotelschool.session.SessionService;
import com.ihm.hotelschool.session.SessionStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Phase 8.7 operational attendance views: batch percentages, absent/late marks and
 * held sessions whose attendance sheet is not yet submitted. Read-only and scoped by
 * branch and current lecturer assignment; never returns financial data.
 */
@Service
@Transactional(readOnly = true)
public class AttendanceOverviewService {
    /** Stated to users wherever percentages are shown (AGENTS.md §15, decision assumption 7). */
    public static final String CALCULATION = "Attendance % = (Present + Late) ÷ (Present + Late + Absent) × 100, "
            + "using submitted attendance sheets only. Excused marks are excluded from both the numerator and "
            + "the denominator. Cancelled, rescheduled and not-yet-submitted sessions are not counted.";
    private static final LocalDate MIN_DATE = LocalDate.of(1900, 1, 1);
    private static final LocalDate MAX_DATE = LocalDate.of(9999, 12, 31);
    private static final SessionStatus SCHEDULED = SessionStatus.SCHEDULED;
    private static final SessionStatus COMPLETED = SessionStatus.COMPLETED;

    private final SessionService sessions;
    private final ClassSessionRepository sessionRows;
    private final EnrollmentRepository enrollments;
    private final AttendanceRepository attendance;
    private final Clock clock;
    private final ZoneId zone;

    public AttendanceOverviewService(SessionService sessions, ClassSessionRepository sessionRows,
            EnrollmentRepository enrollments, AttendanceRepository attendance, Clock clock,
            @Value("${app.timezone:Asia/Colombo}") String timezone) {
        this.sessions = sessions;
        this.sessionRows = sessionRows;
        this.enrollments = enrollments;
        this.attendance = attendance;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    public BatchAttendancePercentagesResponse percentages(Long batchId, LocalDate dateFrom, LocalDate dateTo,
            String search, int page, int size, Authentication auth) {
        paging(page, size);
        dates(dateFrom, dateTo);
        String term = searchTerm(search);
        CourseBatch batch = sessions.readableBatch(batchId, auth);
        LocalDate from = dateFrom == null ? MIN_DATE : dateFrom;
        LocalDate to = dateTo == null ? MAX_DATE : dateTo;

        var sessionCounts = attendance.countBatchSessions(batch.getId(), from, to, today(), SCHEDULED, COMPLETED);
        var batchTotals = new EnumMap<AttendanceStatus, Long>(AttendanceStatus.class);
        attendance.countSubmittedMarksByStatus(batch.getId(), from, to, SCHEDULED, COMPLETED)
                .forEach(row -> batchTotals.put(row.getStatus(), row.getTotal()));

        Specification<Enrollment> roster = (root, query, cb) -> cb.equal(root.get("batch").get("id"), batch.getId());
        if (term != null) {
            roster = roster.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("student").get("fullName")), term, '\\'),
                    cb.like(cb.lower(root.get("registrationNumber")), term, '\\')));
        }
        var rows = enrollments.findAll(roster, PageRequest.of(page, Math.min(size, 100),
                Sort.by("student.fullName").ascending().and(Sort.by("id"))));
        var ids = rows.getContent().stream().map(Enrollment::getId).toList();
        Map<Long, EnumMap<AttendanceStatus, Long>> marks = new HashMap<>();
        Map<Long, Long> held = Map.of();
        if (!ids.isEmpty()) {
            for (var row : attendance.countSubmittedMarksByEnrollment(ids, from, to, SCHEDULED, COMPLETED)) {
                marks.computeIfAbsent(row.getGroupId(), id -> new EnumMap<>(AttendanceStatus.class))
                        .put(row.getStatus(), row.getTotal());
            }
            held = attendance.countSubmittedSessionsSinceEnrollment(ids, from, to, SCHEDULED, COMPLETED).stream()
                    .collect(Collectors.toMap(AttendanceRepository.KeyedCount::getGroupId,
                            AttendanceRepository.KeyedCount::getTotal));
        }
        Map<Long, Long> heldSessions = held;
        var students = PageResponse.from(rows, enrollment -> {
            var counts = marks.getOrDefault(enrollment.getId(), new EnumMap<>(AttendanceStatus.class));
            long present = counts.getOrDefault(AttendanceStatus.PRESENT, 0L);
            long late = counts.getOrDefault(AttendanceStatus.LATE, 0L);
            long absent = counts.getOrDefault(AttendanceStatus.ABSENT, 0L);
            long excused = counts.getOrDefault(AttendanceStatus.EXCUSED, 0L);
            Long unmarked = enrollment.getStatus() != EnrollmentStatus.ACTIVE ? null
                    : Math.max(0L, heldSessions.getOrDefault(enrollment.getId(), 0L) - present - late - absent - excused);
            return new AttendancePercentageRowResponse(enrollment.getId(), enrollment.getStudent().getId(),
                    enrollment.getRegistrationNumber(), enrollment.getStudent().getFullName(), enrollment.getStatus(),
                    enrollment.getEnrollmentDate(), present, late, absent, excused, unmarked,
                    present + late + absent, percentage(present + late, present + late + absent));
        });
        long present = batchTotals.getOrDefault(AttendanceStatus.PRESENT, 0L);
        long late = batchTotals.getOrDefault(AttendanceStatus.LATE, 0L);
        long absent = batchTotals.getOrDefault(AttendanceStatus.ABSENT, 0L);
        long excused = batchTotals.getOrDefault(AttendanceStatus.EXCUSED, 0L);
        return new BatchAttendancePercentagesResponse(batch.getId(), batch.getBatchNumber(), batch.getCourse().getName(),
                dateFrom, dateTo, value(sessionCounts.getSubmitted()), value(sessionCounts.getIncomplete()),
                value(sessionCounts.getExcluded()), present, late, absent, excused,
                percentage(present + late, present + late + absent), CALCULATION, students);
    }

    public PageResponse<AttendanceRecordRowResponse> records(Long branchId, Long batchId, String status,
            LocalDate dateFrom, LocalDate dateTo, String search, int page, int size, Authentication auth) {
        paging(page, size);
        dates(dateFrom, dateTo);
        AttendanceStatus state = attendanceStatus(status);
        String term = searchTerm(search);
        CurrentActor actor = sessions.listReader(branchId, batchId, auth);
        LocalDate today = today();
        Specification<Attendance> spec = (root, query, cb) -> SessionService.readableBatch(
                root.get("session").<CourseBatch>get("batch"), actor, today, query, cb);
        spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), state));
        spec = spec.and((root, query, cb) -> root.get("session").get("status").in(SCHEDULED, COMPLETED));
        if (branchId != null) spec = spec.and((root, query, cb) ->
                cb.equal(root.get("session").get("batch").get("branch").get("id"), branchId));
        if (batchId != null) spec = spec.and((root, query, cb) -> cb.equal(root.get("session").get("batch").get("id"), batchId));
        if (dateFrom != null) spec = spec.and((root, query, cb) ->
                cb.greaterThanOrEqualTo(root.get("session").get("sessionDate"), dateFrom));
        if (dateTo != null) spec = spec.and((root, query, cb) ->
                cb.lessThanOrEqualTo(root.get("session").get("sessionDate"), dateTo));
        if (term != null) spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("enrollment").get("student").get("fullName")), term, '\\'),
                cb.like(cb.lower(root.get("enrollment").get("registrationNumber")), term, '\\')));
        var pageable = PageRequest.of(page, Math.min(size, 100), Sort.by(Sort.Order.desc("session.sessionDate"),
                Sort.Order.desc("session.startTime"), Sort.Order.asc("enrollment.student.fullName"), Sort.Order.asc("id")));
        return PageResponse.from(attendance.findAll(spec, pageable), row -> {
            var session = row.getSession();
            var batch = session.getBatch();
            var enrollment = row.getEnrollment();
            return new AttendanceRecordRowResponse(row.getId(), session.getId(), session.getSessionDate(),
                    session.getStartTime(), session.getEndTime(), batch.getId(), batch.getBatchNumber(),
                    batch.getCourse().getName(), enrollment.getId(), enrollment.getRegistrationNumber(),
                    enrollment.getStudent().getFullName(), row.getStatus(), row.getCheckInTime(), row.getLateMinutes(),
                    row.getRemarks(), session.getAttendanceSubmittedAt() != null);
        });
    }

    public PageResponse<IncompleteSessionResponse> incompleteSessions(Long branchId, Long batchId,
            LocalDate dateFrom, LocalDate dateTo, int page, int size, Authentication auth) {
        paging(page, size);
        dates(dateFrom, dateTo);
        CurrentActor actor = sessions.listReader(branchId, batchId, auth);
        LocalDate today = today();
        Specification<ClassSession> spec = (root, query, cb) -> SessionService.readableBatch(
                root.<CourseBatch>get("batch"), actor, today, query, cb);
        spec = spec.and((root, query, cb) -> cb.and(root.get("status").in(SCHEDULED, COMPLETED),
                cb.isNull(root.get("attendanceSubmittedAt")),
                cb.lessThanOrEqualTo(root.get("sessionDate"), today)));
        if (branchId != null) spec = spec.and((root, query, cb) -> cb.equal(root.get("batch").get("branch").get("id"), branchId));
        if (batchId != null) spec = spec.and((root, query, cb) -> cb.equal(root.get("batch").get("id"), batchId));
        if (dateFrom != null) spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("sessionDate"), dateFrom));
        if (dateTo != null) spec = spec.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("sessionDate"), dateTo));
        var rows = sessionRows.findAll(spec, PageRequest.of(page, Math.min(size, 100), Sort.by("sessionDate", "startTime", "id")));
        List<Long> ids = rows.getContent().stream().map(ClassSession::getId).toList();
        Map<Long, Long> eligible = ids.isEmpty() ? Map.of() : attendance
                .countEligibleEnrollmentsBySession(ids, EnrollmentStatus.ACTIVE).stream()
                .collect(Collectors.toMap(AttendanceRepository.KeyedCount::getGroupId, AttendanceRepository.KeyedCount::getTotal));
        Map<Long, Long> marked = ids.isEmpty() ? Map.of() : attendance
                .countEligibleMarksBySession(ids, EnrollmentStatus.ACTIVE).stream()
                .collect(Collectors.toMap(AttendanceRepository.KeyedCount::getGroupId, AttendanceRepository.KeyedCount::getTotal));
        return PageResponse.from(rows, session -> {
            var batch = session.getBatch();
            var lecturer = session.getLecturer();
            long eligibleCount = eligible.getOrDefault(session.getId(), 0L);
            long markedCount = marked.getOrDefault(session.getId(), 0L);
            return new IncompleteSessionResponse(session.getId(), session.getSessionDate(), session.getStartTime(),
                    session.getEndTime(), batch.getId(), batch.getBatchNumber(), batch.getCourse().getName(),
                    lecturer == null ? null : lecturer.getId(), lecturer == null ? null : lecturer.getFullName(),
                    session.getTopic(), eligibleCount, markedCount, Math.max(0L, eligibleCount - markedCount));
        });
    }

    static BigDecimal percentage(long attended, long denominator) {
        if (denominator == 0) return null;
        return BigDecimal.valueOf(attended * 100L).divide(BigDecimal.valueOf(denominator), 1, RoundingMode.HALF_UP);
    }

    private LocalDate today() { return LocalDate.now(clock.withZone(zone)); }

    private static long value(Long count) { return count == null ? 0L : count; }

    private static void paging(int page, int size) {
        if (page < 0 || size < 1) throw new IllegalArgumentException("Page must be non-negative and size must be positive");
    }

    private static void dates(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("Date from must not be after date to");
        }
    }

    private static String searchTerm(String search) {
        if (search == null || search.isBlank()) return null;
        if (search.length() > 100) throw new IllegalArgumentException("Search must be 100 characters or fewer");
        return "%" + search.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    private static AttendanceStatus attendanceStatus(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Attendance status is required");
        try { return AttendanceStatus.valueOf(value.trim().toUpperCase(Locale.ROOT)); }
        catch (IllegalArgumentException exception) { throw new IllegalArgumentException("Attendance status is invalid"); }
    }
}
