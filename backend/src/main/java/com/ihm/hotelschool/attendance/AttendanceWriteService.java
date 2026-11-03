package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.*;
import com.ihm.hotelschool.audit.AuditService;
import com.ihm.hotelschool.batch.BatchLecturerRepository;
import com.ihm.hotelschool.batch.CourseBatchRepository;
import com.ihm.hotelschool.card.CardTokenCodec;
import com.ihm.hotelschool.card.StudentCardRepository;
import com.ihm.hotelschool.common.security.CurrentActorService;
import com.ihm.hotelschool.common.security.CurrentActorService.CurrentActor;
import com.ihm.hotelschool.common.web.ConflictException;
import com.ihm.hotelschool.common.web.NotFoundException;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.enrollment.EnrollmentRepository;
import com.ihm.hotelschool.enrollment.EnrollmentStatus;
import com.ihm.hotelschool.session.ClassSession;
import com.ihm.hotelschool.session.ClassSessionRepository;
import com.ihm.hotelschool.student.StudentRepository;
import com.ihm.hotelschool.student.StudentStatus;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AttendanceWriteService {
    private final ClassSessionRepository sessions;
    private final CourseBatchRepository batches;
    private final BatchLecturerRepository assignments;
    private final EnrollmentRepository enrollments;
    private final AttendanceRepository attendance;
    private final CurrentActorService actors;
    private final Clock clock;
    private final ZoneId zone;
    private final AttendanceSummaryService summaries;
    private final AuditService audit;
    private final StudentCardRepository cards;
    private final CardTokenCodec cardTokens;
    private final StudentRepository students;
    private final EntityManager entityManager;
    private final AttendanceOverdueService overdueWarnings;

    public AttendanceWriteService(ClassSessionRepository sessions, CourseBatchRepository batches,
            BatchLecturerRepository assignments, EnrollmentRepository enrollments,
            AttendanceRepository attendance, CurrentActorService actors, Clock clock,
            AttendanceSummaryService summaries, AuditService audit, StudentCardRepository cards,
            CardTokenCodec cardTokens, StudentRepository students, EntityManager entityManager,
            AttendanceOverdueService overdueWarnings,
            @Value("${app.timezone:Asia/Colombo}") String timezone) {
        this.sessions = sessions; this.batches = batches; this.assignments = assignments;
        this.enrollments = enrollments; this.attendance = attendance; this.actors = actors;
        this.clock = clock; this.zone = ZoneId.of(timezone); this.summaries = summaries; this.audit = audit;
        this.cards = cards; this.cardTokens = cardTokens; this.students = students;
        this.entityManager = entityManager; this.overdueWarnings = overdueWarnings;
    }

    public AttendanceSaveResponse saveDraft(Long sessionId, AttendanceSaveRequest request,
            Optional<Long> activeBranchId, Authentication auth) {
        CurrentActor actor = writer(auth);
        ClassSession session = writableSession(sessionId, activeBranchId, actor);
        List<AttendanceMarkRequest> records = request.records();
        if (records == null || records.isEmpty() || records.size() > 500 || records.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("Provide between 1 and 500 attendance records");
        }
        Set<Long> ids = new HashSet<>();
        for (var record : records) {
            if (record.enrollmentId() == null || record.enrollmentId() < 1 || !ids.add(record.enrollmentId())) {
                throw new IllegalArgumentException("Each enrollment may appear only once in a request");
            }
        }
        Specification<Enrollment> requested = (root, query, cb) -> cb.and(
                cb.equal(root.get("batch").get("id"), session.getBatch().getId()), root.get("id").in(ids));
        Map<Long, Enrollment> byId = enrollments.findAll(requested).stream()
                .collect(Collectors.toMap(Enrollment::getId, Function.identity()));
        if (byId.size() != ids.size()) throw new NotFoundException("Enrollment was not found in this batch");
        Map<Long, Attendance> saved = attendance.findBySessionIdAndEnrollmentIdIn(sessionId, List.copyOf(ids))
                .stream().collect(Collectors.toMap(row -> row.getEnrollment().getId(), Function.identity()));

        int created = 0, unchanged = 0;
        for (var record : records) {
            Enrollment enrollment = byId.get(record.enrollmentId());
            AttendanceEligibility.requireEligible(enrollment, session);
            Attendance.validateDetails(record.status(), record.checkInTime(), record.lateMinutes(), record.remarks());
            Attendance previous = saved.get(record.enrollmentId());
            if (previous != null) {
                if (!previous.matches(record.status(), record.checkInTime(), record.lateMinutes(), record.remarks())) {
                    throw new ConflictException("Attendance was already saved for enrollment " + record.enrollmentId()
                            + ". Corrections require the confirmed workflow.");
                }
                unchanged++;
                continue;
            }
            attendance.save(new Attendance(enrollment, session, record.status(), record.checkInTime(),
                    record.lateMinutes(), record.remarks(), actor.id(), clock.instant()));
            created++;
        }
        attendance.flush();
        return new AttendanceSaveResponse(created, unchanged);
    }

    public MarkAllPresentResponse markAllPresent(Long sessionId, Optional<Long> activeBranchId, Authentication auth) {
        CurrentActor actor = writer(auth);
        ClassSession session = writableSession(sessionId, activeBranchId, actor);
        Long batchId = session.getBatch().getId();
        Specification<Enrollment> batchOnly = (root, query, cb) -> cb.equal(root.get("batch").get("id"), batchId);
        Specification<Enrollment> eligible = batchOnly.and((root, query, cb) -> cb.and(
                cb.equal(root.get("status"), EnrollmentStatus.ACTIVE),
                cb.lessThanOrEqualTo(root.get("enrollmentDate"), session.getSessionDate())));
        long eligibleCount = enrollments.count(eligible);
        long ineligibleCount = enrollments.count(batchOnly) - eligibleCount;
        int created = 0, existing = 0;
        int page = 0;
        org.springframework.data.domain.Page<Enrollment> chunk;
        do {
            chunk = enrollments.findAll(eligible, PageRequest.of(page++, 100, Sort.by("id")));
            List<Long> ids = chunk.getContent().stream().map(Enrollment::getId).toList();
            Set<Long> marked = ids.isEmpty() ? Set.of() : attendance.findBySessionIdAndEnrollmentIdIn(sessionId, ids)
                    .stream().map(row -> row.getEnrollment().getId()).collect(Collectors.toSet());
            for (Enrollment enrollment : chunk.getContent()) {
                AttendanceEligibility.requireEligible(enrollment, session);
                if (marked.contains(enrollment.getId())) { existing++; continue; }
                attendance.save(new Attendance(enrollment, session, AttendanceStatus.PRESENT,
                        null, null, null, actor.id(), clock.instant()));
                created++;
            }
            attendance.flush();
        } while (chunk.hasNext());
        return new MarkAllPresentResponse(created, existing, Math.toIntExact(ineligibleCount));
    }

    public AttendanceScanResponse scan(Long sessionId, AttendanceScanRequest request,
            Optional<Long> activeBranchId, Authentication auth) {
        CurrentActor actor = writer(auth);
        // Authorize and lock the selected class before looking up an opaque credential.
        ClassSession session = writableSession(sessionId, activeBranchId, actor, true);
        String tokenHash = cardTokens.hash(request.token());
        var card = cards.findByTokenHashAndStatus(tokenHash, "ACTIVE")
                .orElseThrow(() -> new NotFoundException("Card is not valid for this class"));
        Long studentId = card.getStudent().getId();
        var student = students.findForCardById(studentId)
                .orElseThrow(() -> new NotFoundException("Card is not valid for this class"));
        // Card replacement also holds this student lock. Refresh after waiting so an old token cannot win.
        entityManager.refresh(card);
        if (!"ACTIVE".equals(card.getStatus()) || !tokenHash.equals(card.getTokenHash())) {
            throw new NotFoundException("Card is not valid for this class");
        }
        var enrollment = enrollments.findByStudentIdAndBatchId(studentId, session.getBatch().getId())
                .orElseThrow(() -> new NotFoundException("Card is not valid for this class"));
        if (student.getStatus() != StudentStatus.ACTIVE) {
            throw new ConflictException("Student is not eligible for attendance");
        }
        AttendanceEligibility.requireEligible(enrollment, session);
        Attendance row = attendance.findBySessionIdAndEnrollmentId(sessionId, enrollment.getId()).orElse(null);
        AttendanceScanResponse.Result result;
        if (row != null) {
            result = AttendanceScanResponse.Result.ALREADY_MARKED;
        } else {
            if (session.getAttendanceSubmittedAt() != null) {
                throw new ConflictException("Attendance has already been submitted for this class");
            }
            var now = clock.instant();
            if (!LocalDate.ofInstant(now, zone).equals(session.getSessionDate())) {
                throw new ConflictException("Cards may be scanned only on the class date");
            }
            var source = request.captureMethod() == AttendanceScanRequest.CaptureMethod.CAMERA
                    ? AttendanceCaptureSource.QR_CAMERA : AttendanceCaptureSource.QR_USB_SCANNER;
            row = attendance.saveAndFlush(new Attendance(enrollment, session, AttendanceStatus.PRESENT,
                    LocalTime.ofInstant(now, zone).truncatedTo(ChronoUnit.SECONDS), null, null,
                    actor.id(), now, source));
            result = AttendanceScanResponse.Result.SAVED;
        }
        String photoUrl = student.getPhotoStorageKey() == null ? null
                : "/api/v1/sessions/" + sessionId + "/attendance-sheet/enrollments/"
                        + enrollment.getId() + "/photo";
        return new AttendanceScanResponse(result, enrollment.getId(), studentId,
                enrollment.getRegistrationNumber(), student.getFullName(), photoUrl,
                overdueWarnings.forEnrollments(List.of(enrollment)).get(enrollment.getId()),
                new AttendanceScanResponse.SavedMark(row.getId(), row.getStatus(), row.getCheckInTime(),
                        row.getMarkedAt(), row.getCaptureSource()));
    }

    public AttendanceSummaryResponse submit(Long sessionId, AttendanceSubmitRequest request,
            Optional<Long> activeBranchId, Authentication auth, HttpServletRequest http) {
        CurrentActor actor = writer(auth);
        ClassSession session = writableSession(sessionId, activeBranchId, actor);
        requireSessionVersion(session, request.sessionVersion());
        if (session.getSessionDate().isAfter(LocalDate.now(clock.withZone(zone)))) {
            throw new ConflictException("Attendance cannot be submitted before the class date");
        }
        AttendanceSummaryResponse summary = summaries.summary(session);
        if (summary.eligibleCount() != request.expectedEligibleCount()
                || summary.markedCount() != request.expectedMarkedCount()
                || summary.unmarkedCount() != request.expectedUnmarkedCount()) {
            throw new ConflictException("The attendance counts changed. Reload the sheet before submitting.");
        }
        if (summary.eligibleCount() == 0) {
            throw new ConflictException("There are no eligible students to submit attendance for");
        }
        if (summary.unmarkedCount() > 0 && !request.confirmUnmarkedAsAbsent()) {
            throw new ConflictException("Confirm marking all unmarked eligible students as Absent before submitting");
        }
        long created = markUnmarkedAbsent(session, actor);
        if (created != summary.unmarkedCount()) {
            throw new ConflictException("The attendance roster changed. Reload the sheet before submitting.");
        }
        AttendanceSummaryResponse submitted = summaries.summary(session);
        session.submitAttendance(clock.instant(), actor.id());
        sessions.flush();
        audit.record(actor.user(), session.getBatch().getBranch(), "ATTENDANCE_SUBMITTED", "ClassSession",
                sessionId, summary, submitted, "Confirmed " + created + " unmarked students as Absent", http);
        return submitted;
    }

    private long markUnmarkedAbsent(ClassSession session, CurrentActor actor) {
        Specification<Enrollment> eligible = (root, query, cb) -> cb.and(
                cb.equal(root.get("batch").get("id"), session.getBatch().getId()),
                cb.equal(root.get("status"), EnrollmentStatus.ACTIVE),
                cb.lessThanOrEqualTo(root.get("enrollmentDate"), session.getSessionDate()));
        long created = 0;
        int page = 0;
        var now = clock.instant();
        org.springframework.data.domain.Page<Enrollment> chunk;
        do {
            chunk = enrollments.findAll(eligible, PageRequest.of(page++, 100, Sort.by("id")));
            List<Long> ids = chunk.getContent().stream().map(Enrollment::getId).toList();
            Set<Long> marked = ids.isEmpty() ? Set.of() : attendance.findBySessionIdAndEnrollmentIdIn(session.getId(), ids)
                    .stream().map(row -> row.getEnrollment().getId()).collect(Collectors.toSet());
            for (Enrollment enrollment : chunk.getContent()) {
                if (marked.contains(enrollment.getId())) continue;
                attendance.save(new Attendance(enrollment, session, AttendanceStatus.ABSENT,
                        null, null, null, actor.id(), now));
                created++;
            }
            attendance.flush();
        } while (chunk.hasNext());
        return created;
    }

    public AttendanceRecordResponse correct(Long sessionId, Long enrollmentId, AttendanceCorrectionRequest request,
            Optional<Long> activeBranchId, Authentication auth, HttpServletRequest http) {
        CurrentActor actor = writer(auth);
        ClassSession session = writableSession(sessionId, activeBranchId, actor, true);
        requireSessionVersion(session, request.sessionVersion());
        boolean submitted = session.getAttendanceSubmittedAt() != null;
        if (submitted && !actor.admin() && !actor.superAdmin()) {
            throw new AccessDeniedException("Submitted attendance can only be corrected by an administrator");
        }
        String reason = request.reason() == null ? null : request.reason().trim();
        if (submitted && (reason == null || reason.isEmpty())) {
            throw new IllegalArgumentException("A reason is required for submitted attendance corrections");
        }
        Attendance.validateDetails(request.status(), request.checkInTime(), request.lateMinutes(), request.remarks());
        Enrollment enrollment = enrollments.findWithStudentAndBatchById(enrollmentId)
                .filter(row -> row.getBatch().getId().equals(session.getBatch().getId()))
                .orElseThrow(() -> new NotFoundException("Enrollment was not found in this batch"));
        Attendance existing = attendance.findBySessionIdAndEnrollmentId(sessionId, enrollmentId).orElse(null);
        if (existing == null && !submitted) {
            throw new ConflictException("Use Save draft to create a new attendance mark");
        }
        if (existing == null) {
            if (request.recordVersion() != null) throw new ConflictException("The attendance mark changed. Reload the sheet.");
            AttendanceEligibility.requireEligible(enrollment, session);
            Attendance created = attendance.saveAndFlush(new Attendance(enrollment, session, request.status(),
                    request.checkInTime(), request.lateMinutes(), request.remarks(), actor.id(), clock.instant()));
            AttendanceRecordResponse response = response(created);
            session.noteAttendanceCorrection(clock.instant(), actor.id());
            sessions.flush();
            audit.record(actor.user(), session.getBatch().getBranch(), "ATTENDANCE_CORRECTED", "Attendance",
                    created.getId(), null, response, reason, http);
            return response;
        }
        if (request.recordVersion() == null || !request.recordVersion().equals(existing.getVersion())) {
            throw new ConflictException("The attendance mark changed. Reload the sheet.");
        }
        AttendanceRecordResponse before = response(existing);
        existing.correct(request.status(), request.checkInTime(), request.lateMinutes(), request.remarks(),
                actor.id(), clock.instant());
        attendance.flush();
        AttendanceRecordResponse after = response(existing);
        session.noteAttendanceCorrection(clock.instant(), actor.id());
        sessions.flush();
        audit.record(actor.user(), session.getBatch().getBranch(), "ATTENDANCE_CORRECTED", "Attendance",
                existing.getId(), before, after, reason, http);
        return after;
    }

    private void requireSessionVersion(ClassSession session, Long expected) {
        if (!session.getVersion().equals(expected)) {
            throw new ConflictException("The class changed. Reload the sheet.");
        }
    }

    private AttendanceRecordResponse response(Attendance row) {
        return new AttendanceRecordResponse(row.getId(), row.getStatus(), row.getCheckInTime(),
                row.getLateMinutes(), row.getRemarks(), row.getMarkedBy(), row.getMarkedAt(),
                row.getUpdatedBy(), row.getUpdatedAt(), row.getVersion(), row.getCaptureSource());
    }

    private CurrentActor writer(Authentication auth) {
        CurrentActor actor = actors.actor(auth);
        actor.requireAnyRole("SUPER_ADMIN", "ADMIN", "LECTURER");
        return actor;
    }

    private ClassSession writableSession(Long id, Optional<Long> activeBranchId, CurrentActor actor) {
        return writableSession(id, activeBranchId, actor, false);
    }

    private ClassSession writableSession(Long id, Optional<Long> activeBranchId, CurrentActor actor,
            boolean allowSubmitted) {
        if (id == null || id < 1) throw new IllegalArgumentException("Session id must be positive");
        Long batchId = sessions.findBatchIdBySessionId(id)
                .orElseThrow(() -> new NotFoundException("Session was not found"));
        var batch = batches.findForUpdateById(batchId)
                .orElseThrow(() -> new NotFoundException("Batch was not found"));
        actor.requireBranchAccess(Set.of(batch.getBranch().getId()));
        if (activeBranchId.isPresent() && !activeBranchId.get().equals(batch.getBranch().getId())) {
            throw new AccessDeniedException("Session is outside the active branch");
        }
        if (!actor.superAdmin() && !actor.admin()
                && !assignments.hasActiveAssignmentOn(batchId, actor.id(), LocalDate.now(clock.withZone(zone)))) {
            throw new AccessDeniedException("Access denied");
        }
        ClassSession session = sessions.findWithBatchById(id)
                .orElseThrow(() -> new NotFoundException("Session was not found"));
        session.requireAttendanceEligible();
        if (!allowSubmitted && session.getAttendanceSubmittedAt() != null) {
            throw new ConflictException("Submitted attendance cannot be changed without a confirmed correction");
        }
        return session;
    }
}
