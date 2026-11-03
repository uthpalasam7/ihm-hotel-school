package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.session.ClassSession;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.time.LocalTime;
import java.util.Objects;

@Entity
@Table(name = "attendance", uniqueConstraints = @UniqueConstraint(columnNames = {"enrollment_id", "class_session_id"}))
public class Attendance {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "batch_id", nullable = false, updatable = false)
    private Long batchId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "enrollment_id", nullable = false, updatable = false)
    private Enrollment enrollment;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "class_session_id", nullable = false, updatable = false)
    private ClassSession session;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private AttendanceStatus status;
    @JdbcTypeCode(SqlTypes.LOCAL_TIME)
    @Column(name = "check_in_time") private LocalTime checkInTime;
    @Column(name = "late_minutes") private Integer lateMinutes;
    @Enumerated(EnumType.STRING)
    @Column(name = "capture_source", nullable = false, length = 20)
    private AttendanceCaptureSource captureSource;
    @Column(length = 2000) private String remarks;
    @Column(name = "marked_by", nullable = false) private Long markedBy;
    @Column(name = "marked_at", nullable = false) private Instant markedAt;
    @Column(name = "updated_by", nullable = false) private Long updatedBy;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Version private Long version;

    protected Attendance() {}

    public Attendance(Enrollment enrollment, ClassSession session, AttendanceStatus status,
            LocalTime checkInTime, Integer lateMinutes, String remarks, Long actorId, Instant now) {
        this(enrollment, session, status, checkInTime, lateMinutes, remarks, actorId, now,
                AttendanceCaptureSource.MANUAL);
    }

    public Attendance(Enrollment enrollment, ClassSession session, AttendanceStatus status,
            LocalTime checkInTime, Integer lateMinutes, String remarks, Long actorId, Instant now,
            AttendanceCaptureSource captureSource) {
        if (!enrollment.getBatch().getId().equals(session.getBatch().getId())) {
            throw new IllegalArgumentException("Enrollment and session must belong to the same batch");
        }
        session.requireAttendanceEligible();
        AttendanceEligibility.requireEligible(enrollment, session);
        if (actorId == null || now == null || captureSource == null) {
            throw new IllegalArgumentException("Attendance status, actor, time and late minutes must be valid");
        }
        validateDetails(status, checkInTime, lateMinutes, remarks);
        String normalizedRemarks = normalizeRemarks(remarks);
        this.batchId = session.getBatch().getId();
        this.enrollment = enrollment;
        this.session = session;
        this.status = status;
        this.checkInTime = checkInTime;
        this.lateMinutes = lateMinutes;
        this.captureSource = captureSource;
        this.remarks = normalizedRemarks;
        this.markedBy = this.updatedBy = actorId;
        this.markedAt = this.updatedAt = now;
        this.version = 0L;
    }

    public Long getId() { return id; }
    public Enrollment getEnrollment() { return enrollment; }
    public ClassSession getSession() { return session; }
    public AttendanceStatus getStatus() { return status; }
    public LocalTime getCheckInTime() { return checkInTime; }
    public Integer getLateMinutes() { return lateMinutes; }
    public AttendanceCaptureSource getCaptureSource() { return captureSource; }
    public String getRemarks() { return remarks; }
    public Long getMarkedBy() { return markedBy; }
    public Instant getMarkedAt() { return markedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getVersion() { return version; }

    public boolean matches(AttendanceStatus nextStatus, LocalTime nextCheckInTime,
            Integer nextLateMinutes, String nextRemarks) {
        return status == nextStatus && Objects.equals(checkInTime, nextCheckInTime)
                && Objects.equals(lateMinutes, nextLateMinutes) && Objects.equals(remarks, normalizeRemarks(nextRemarks));
    }

    public void correct(AttendanceStatus nextStatus, LocalTime nextCheckInTime,
            Integer nextLateMinutes, String nextRemarks, Long actorId, Instant now) {
        validateDetails(nextStatus, nextCheckInTime, nextLateMinutes, nextRemarks);
        if (matches(nextStatus, nextCheckInTime, nextLateMinutes, nextRemarks)) {
            throw new IllegalArgumentException("Correction must change the saved mark");
        }
        status = nextStatus;
        checkInTime = nextCheckInTime;
        lateMinutes = nextLateMinutes;
        remarks = normalizeRemarks(nextRemarks);
        updatedBy = actorId;
        updatedAt = now;
    }

    public static void validateDetails(AttendanceStatus status, LocalTime checkInTime,
            Integer lateMinutes, String remarks) {
        if (status == null || (lateMinutes != null && lateMinutes < 0)
                || (status != AttendanceStatus.LATE && lateMinutes != null)
                || ((status == AttendanceStatus.ABSENT || status == AttendanceStatus.EXCUSED) && checkInTime != null)
                || (normalizeRemarks(remarks) != null && normalizeRemarks(remarks).length() > 2000)) {
            throw new IllegalArgumentException("Attendance details do not match the status or exceed the allowed length");
        }
    }

    private static String normalizeRemarks(String remarks) {
        return remarks == null || remarks.isBlank() ? null : remarks.trim();
    }
}
