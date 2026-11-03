package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.*;
import com.ihm.hotelschool.common.web.NotFoundException;
import com.ihm.hotelschool.common.web.PageResponse;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.enrollment.EnrollmentRepository;
import com.ihm.hotelschool.session.SessionService;
import com.ihm.hotelschool.student.photo.PhotoVariant;
import com.ihm.hotelschool.student.photo.StoredPhotoContent;
import com.ihm.hotelschool.student.photo.StudentPhotoManager;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AttendanceSheetService {
    private final SessionService sessions;
    private final EnrollmentRepository enrollments;
    private final AttendanceRepository attendance;
    private final StudentPhotoManager photos;
    private final AttendanceSummaryService summaries;
    private final AttendanceOverdueService overdueWarnings;

    public AttendanceSheetService(SessionService sessions, EnrollmentRepository enrollments,
            AttendanceRepository attendance, StudentPhotoManager photos, AttendanceSummaryService summaries,
            AttendanceOverdueService overdueWarnings) {
        this.sessions = sessions; this.enrollments = enrollments; this.attendance = attendance; this.photos = photos;
        this.summaries = summaries;
        this.overdueWarnings = overdueWarnings;
    }

    public AttendanceSheetResponse sheet(Long sessionId, int page, int size, String search, Authentication auth) {
        if (page < 0 || size < 1) throw new IllegalArgumentException("Page must be non-negative and size must be positive");
        if (search != null && search.length() > 100) throw new IllegalArgumentException("Search must be 100 characters or fewer");
        var session = sessions.get(sessionId, auth);
        Specification<Enrollment> batchOnly = (root, query, cb) -> cb.equal(root.get("batch").get("id"), session.batchId());
        if (search != null && !search.isBlank()) {
            String term = "%" + search.trim().toLowerCase(java.util.Locale.ROOT)
                    .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            batchOnly = batchOnly.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("student").get("fullName")), term, '\\'),
                    cb.like(cb.lower(root.get("registrationNumber")), term, '\\')));
        }
        var roster = enrollments.findAll(batchOnly, PageRequest.of(page, Math.min(size, 100),
                Sort.by("student.fullName").ascending().and(Sort.by("id"))));
        var ids = roster.getContent().stream().map(Enrollment::getId).toList();
        Map<Long, Attendance> saved = ids.isEmpty() ? Map.of() : attendance.findBySessionIdAndEnrollmentIdIn(sessionId, ids)
                .stream().collect(Collectors.toMap(row -> row.getEnrollment().getId(), Function.identity()));
        var overdue = overdueWarnings.forEnrollments(roster.getContent());
        return new AttendanceSheetResponse(session, PageResponse.from(roster, enrollment -> {
            var student = enrollment.getStudent();
            var record = saved.get(enrollment.getId());
            String reason = AttendanceEligibility.reason(session.status(), session.sessionDate(),
                    enrollment.getStatus(), enrollment.getEnrollmentDate());
            String photoUrl = student.getPhotoStorageKey() == null ? null :
                    "/api/v1/sessions/" + sessionId + "/attendance-sheet/enrollments/" + enrollment.getId() + "/photo";
            return new AttendanceStudentResponse(enrollment.getId(), student.getId(), enrollment.getRegistrationNumber(),
                    student.getFullName(), photoUrl, enrollment.getEnrollmentDate(), enrollment.getStatus(),
                    reason == null, reason, record == null ? null : new AttendanceRecordResponse(record.getId(),
                            record.getStatus(), record.getCheckInTime(), record.getLateMinutes(), record.getRemarks(),
                            record.getMarkedBy(), record.getMarkedAt(), record.getUpdatedBy(), record.getUpdatedAt(),
                            record.getVersion(), record.getCaptureSource()),
                    overdue.get(enrollment.getId()));
        }), summaries.summary(session));
    }

    public StoredPhotoContent photo(Long sessionId, Long enrollmentId, Authentication auth) {
        var session = sessions.get(sessionId, auth);
        var enrollment = enrollments.findWithStudentAndBatchById(enrollmentId)
                .filter(row -> row.getBatch().getId().equals(session.batchId()))
                .orElseThrow(() -> new NotFoundException("Student photo was not found"));
        String key = enrollment.getStudent().getPhotoStorageKey();
        if (key == null) throw new NotFoundException("Student photo was not found");
        return photos.load(key, PhotoVariant.THUMBNAIL);
    }
}
