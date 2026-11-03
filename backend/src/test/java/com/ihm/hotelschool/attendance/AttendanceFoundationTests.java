package com.ihm.hotelschool.attendance;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ihm.hotelschool.auth.AuthTestData;
import com.ihm.hotelschool.card.CardTokenCodec;
import com.ihm.hotelschool.card.StudentCardRepository;
import com.ihm.hotelschool.enrollment.EnrollmentRepository;
import com.ihm.hotelschool.session.ClassSessionRepository;
import com.ihm.hotelschool.user.UserStatus;
import java.time.LocalDate;
import java.time.Clock;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AttendanceFoundationTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired AuthTestData data;
    @Autowired Clock clock;
    @Autowired EnrollmentRepository enrollments;
    @Autowired ClassSessionRepository sessions;
    @Autowired StudentCardRepository cards;
    @Autowired CardTokenCodec cardTokens;
    long admin, lecturer, batch, session;

    @BeforeEach void setup() throws Exception {
        cleanup();
        admin = data.user("attendance_admin", "ADMIN", UserStatus.ACTIVE).getId();
        lecturer = data.user("attendance_lecturer", "LECTURER", UserStatus.ACTIVE).getId();
        long course = body(call(post("/api/v1/courses"), Map.of("name", "Attendance course", "shortCode", "ATD", "status", "ACTIVE"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        batch = body(call(post("/api/v1/batches"), Map.of("courseId", course, "branchId", 1,
                "batchNumber", "ATD-01", "startDate", "2026-07-01", "endDate", "2026-07-31",
                "durationMonths", 1, "scheduleMode", "MANUAL", "status", "UPCOMING"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        call(put("/api/v1/batches/" + batch + "/fee-plan"), Map.of("registrationFee", 100,
                "courseFee", 1000, "examinationFee", 100, "durationMonths", 1, "monthlyDueDay", 15,
                "examinationDueDate", "2026-07-31", "currencyCode", "LKR", "status", "ACTIVE"), admin)
                .andExpect(status().isOk());
        session = body(call(post("/api/v1/sessions"), Map.of("batchId", batch,
                "sessionDate", "2026-07-10", "startTime", "09:00", "endTime", "13:00"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
    }

    @AfterEach void cleanup() {
        for (var table : List.of("attendance", "class_sessions", "batch_schedules", "document_deliveries",
                "student_card_events", "student_cards", "student_charges", "enrollments", "batch_lecturers",
                "fee_plans", "course_batches", "courses", "refresh_tokens", "audit_logs", "students",
                "user_roles", "user_branches", "users")) db.update("delete from " + table);
        db.update("delete from branches where id <> 1");
        db.update("update branches set status='ACTIVE' where id=1");
    }

    @Test void rosterIsPaginatedAndShowsIneligibleStudentsAndExistingAttendance() throws Exception {
        long active = enroll("Alice", "200012345670", "2026-07-01");
        long lateEnrollment = enroll("Betty", "200012345671", "2026-07-15");
        long suspended = enroll("Cara", "200012345672", "2026-07-01");
        mark(suspended, session);
        db.update("update enrollments set status='SUSPENDED' where id=?", suspended);
        mark(active, session);

        var first = body(call(get(sheet() + "?page=0&size=2"), null, admin).andExpect(status().isOk()));
        assertThat(first.path("session").path("id").asLong()).isEqualTo(session);
        assertThat(first.path("students").path("totalElements").asLong()).isEqualTo(3);
        assertThat(first.path("students").path("totalPages").asInt()).isEqualTo(2);
        var rows = first.path("students").path("content");
        assertThat(rows.get(0).path("enrollmentId").asLong()).isEqualTo(active);
        assertThat(rows.get(0).path("eligible").asBoolean()).isTrue();
        assertThat(rows.get(0).path("attendance").path("status").asText()).isEqualTo("PRESENT");
        assertThat(rows.get(1).path("enrollmentId").asLong()).isEqualTo(lateEnrollment);
        assertThat(rows.get(1).path("ineligibleReason").asText()).isEqualTo("ENROLLED_AFTER_SESSION");
        var second = body(call(get(sheet() + "?page=1&size=2"), null, admin).andExpect(status().isOk()));
        assertThat(second.path("students").path("content").get(0).path("enrollmentId").asLong()).isEqualTo(suspended);
        assertThat(second.path("students").path("content").get(0).path("ineligibleReason").asText()).isEqualTo("ENROLLMENT_NOT_ACTIVE");
        assertThat(second.path("students").path("content").get(0).path("attendance").path("status").asText()).isEqualTo("PRESENT");
        assertThat(first.toString()).doesNotContain("originalAmount", "finalPayableAmount", "normalizedNic", "paymentWarning");
        call(get(sheet() + "?page=-1"), null, admin).andExpect(status().isBadRequest());
        call(get(sheet() + "?size=0"), null, admin).andExpect(status().isBadRequest());
    }

    @Test void overdueWarningUsesOnlyThisEnrollmentAndNeverExposesChargeDetails() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo")));
        db.update("update student_charges set due_date=?, status='UPCOMING' where enrollment_id=?",
                java.sql.Date.valueOf(today.minusDays(1)), alice);
        db.update("update student_charges set status='PAID' where enrollment_id=? and charge_type='REGISTRATION_FEE'", alice);
        db.update("update student_charges set status='WAIVED' where enrollment_id=? and charge_type='EXAMINATION_FEE'", alice);
        db.update("update student_charges set due_date=? where enrollment_id=?",
                java.sql.Date.valueOf(today), bob);
        long aliceStudent = db.queryForObject("select student_id from enrollments where id=?", Long.class, alice);
        long otherEnrollment = body(call(post("/api/v1/enrollments"), Map.of("studentId", aliceStudent,
                "batchId", anotherBatch(), "enrollmentDate", "2026-07-01"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        db.update("update student_charges set due_date=?, status='UPCOMING' where enrollment_id=?",
                java.sql.Date.valueOf(today.minusDays(1)), otherEnrollment);
        var first = body(call(get(sheet() + "?size=1"), null, admin).andExpect(status().isOk()));
        assertThat(first.path("students").path("content").get(0).path("overdueWarning").path("totalAmount").decimalValue())
                .isEqualByComparingTo("1000.00");
        assertThat(first.path("students").path("content").get(0).path("overdueWarning").path("currencyCode").asText())
                .isEqualTo("LKR");
        assertThat(first.toString()).doesNotContain("chargeType", "dueDate", "payment", "discountAmount", "waiverAmount");
        var second = body(call(get(sheet() + "?page=1&size=1"), null, admin).andExpect(status().isOk()));
        assertThat(second.path("students").path("content").get(0).path("overdueWarning").isNull()).isTrue();

        db.update("update student_charges set due_date=?, original_amount=0, final_payable_amount=0 where enrollment_id=?",
                java.sql.Date.valueOf(today.minusDays(1)), bob);
        var zeroAmount = body(call(get(sheet() + "?page=1&size=1"), null, admin).andExpect(status().isOk()));
        assertThat(zeroAmount.path("students").path("content").get(0).path("overdueWarning").isNull()).isTrue();

        LocalDate start = today.minusDays(1);
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", start.toString(), "assignmentEndDate", today.plusDays(1).toString(),
                "status", "ACTIVE"), admin).andExpect(status().isCreated());
        var lecturerSheet = body(call(get(sheet() + "?size=1"), null, lecturer).andExpect(status().isOk()));
        assertThat(lecturerSheet.path("students").path("content").get(0).path("overdueWarning").path("totalAmount").decimalValue())
                .isEqualByComparingTo("1000.00");
        assertThat(lecturerSheet.toString()).doesNotContain("chargeType", "dueDate", "payment", "discountAmount", "waiverAmount");

        db.update("update student_charges set status='CANCELLED' where enrollment_id=? and charge_type='COURSE_INSTALLMENT'", alice);
        var cleared = body(call(get(sheet()), null, admin).andExpect(status().isOk()));
        assertThat(cleared.path("students").path("content").get(0).path("overdueWarning").isNull()).isTrue();
    }

    @Test void scansSavePresentWithServerTimeAndReturnExistingMarkWithoutOverwrite() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        moveSessionToToday();
        String token = issueCard(enrollment);
        var image = new BufferedImage(100, 100, BufferedImage.TYPE_INT_RGB);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        call(multipart("/api/v1/students/" + studentId(enrollment) + "/photo")
                .file(new MockMultipartFile("photo", "student.png", "image/png", bytes.toByteArray())), null, admin)
                .andExpect(status().isOk());
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", today().minusDays(1).toString(),
                "assignmentEndDate", today().plusDays(1).toString(), "status", "ACTIVE"), admin)
                .andExpect(status().isCreated());
        var created = body(call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), lecturer)
                .andExpect(status().isCreated()));
        assertThat(created.path("result").asText()).isEqualTo("SAVED");
        assertThat(created.path("enrollmentId").asLong()).isEqualTo(enrollment);
        assertThat(created.path("studentName").asText()).isEqualTo("Alice");
        assertThat(created.path("photoUrl").asText()).isEqualTo(sheet() + "/enrollments/" + enrollment + "/photo");
        assertThat(created.path("attendance").path("status").asText()).isEqualTo("PRESENT");
        assertThat(created.path("attendance").path("captureSource").asText()).isEqualTo("QR_CAMERA");
        assertThat(created.path("overdueWarning").path("currencyCode").asText()).isEqualTo("LKR");
        assertThat(created.toString()).doesNotContain(token, "normalizedNic", "discountAmount", "chargeType");
        var saved = db.queryForMap("select capture_source, marked_by, check_in_time, marked_at from attendance where enrollment_id=?", enrollment);
        assertThat(saved.get("capture_source")).isEqualTo("QR_CAMERA");
        assertThat(((Number) saved.get("marked_by")).longValue()).isEqualTo(lecturer);
        assertThat(saved.get("check_in_time")).isNotNull();
        assertThat(saved.get("marked_at")).isNotNull();

        db.update("update attendance set status='LATE', late_minutes=7 where enrollment_id=?", enrollment);
        var before = db.queryForMap("select marked_at, marked_by, check_in_time, capture_source, version from attendance where enrollment_id=?", enrollment);
        var repeat = body(call(post(scan()), Map.of("token", token, "captureMethod", "USB_SCANNER"), admin)
                .andExpect(status().isOk()));
        assertThat(repeat.path("result").asText()).isEqualTo("ALREADY_MARKED");
        assertThat(repeat.path("attendance").path("status").asText()).isEqualTo("LATE");
        assertThat(db.queryForMap("select marked_at, marked_by, check_in_time, capture_source, version from attendance where enrollment_id=?", enrollment))
                .isEqualTo(before);
        assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, enrollment)).isEqualTo(1);
        db.update("update batch_lecturers set assignment_end_date=? where batch_id=?",
                java.sql.Date.valueOf(today().minusDays(1)), batch);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), lecturer)
                .andExpect(status().isForbidden());
    }

    @Test void cardWorksAcrossEnrolledBatchesAndOldTokenFailsAfterReplacement() throws Exception {
        long firstEnrollment = enroll("Alice", "200012345670", "2026-07-01");
        moveSessionToToday();
        String oldToken = issueCard(firstEnrollment);
        long studentId = studentId(firstEnrollment);
        long secondBatch = anotherBatch();
        long secondEnrollment = body(call(post("/api/v1/enrollments"), Map.of("studentId", studentId,
                "batchId", secondBatch, "enrollmentDate", "2026-07-01"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        long secondSession = body(call(post("/api/v1/sessions"), Map.of("batchId", secondBatch,
                "sessionDate", "2026-07-12", "startTime", "09:00", "endTime", "13:00"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        db.update("update class_sessions set session_date=? where id=?", java.sql.Date.valueOf(today()), secondSession);
        call(post(scan()), Map.of("token", oldToken, "captureMethod", "USB_SCANNER"), admin)
                .andExpect(status().isCreated());
        var other = body(call(post(scan(secondSession)), Map.of("token", oldToken,
                "captureMethod", "USB_SCANNER"), admin).andExpect(status().isCreated()));
        assertThat(other.path("enrollmentId").asLong()).isEqualTo(secondEnrollment);
        assertThat(other.path("attendance").path("captureSource").asText()).isEqualTo("QR_USB_SCANNER");

        call(post("/api/v1/students/" + studentId + "/card/replace"), Map.of("reason", "Lost card"), admin)
                .andExpect(status().isOk());
        var old = body(call(post(scan()), Map.of("token", oldToken, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isNotFound()));
        assertThat(old.toString()).doesNotContain("Alice", oldToken);
        String newToken = cardTokens.unseal(cards.findByStudentId(studentId).orElseThrow());
        var repeat = body(call(post(scan()), Map.of("token", newToken, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isOk()));
        assertThat(repeat.path("result").asText()).isEqualTo("ALREADY_MARKED");
    }

    @Test void scansRejectUnauthorizedWrongBatchInactiveAndInvalidCards() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        moveSessionToToday();
        String token = issueCard(alice);
        long outsider = data.user("scan_outsider", "LECTURER", UserStatus.ACTIVE).getId();
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), outsider)
                .andExpect(status().isForbidden());
        call(post(scan()).header("X-Active-Branch-Id", 9999), Map.of("token", token,
                "captureMethod", "CAMERA"), admin).andExpect(status().isForbidden());
        call(post(scan()), Map.of("token", "A".repeat(43), "captureMethod", "CAMERA"), admin)
                .andExpect(status().isNotFound());
        call(post(scan()), Map.of("token", "bad", "captureMethod", "CAMERA"), admin)
                .andExpect(status().isBadRequest());
        long otherBatch = anotherBatch();
        long otherSession = body(call(post("/api/v1/sessions"), Map.of("batchId", otherBatch,
                "sessionDate", "2026-07-12", "startTime", "09:00", "endTime", "13:00"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        db.update("update class_sessions set session_date=? where id=?", java.sql.Date.valueOf(today()), otherSession);
        var wrong = body(call(post(scan(otherSession)), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isNotFound()));
        assertThat(wrong.toString()).doesNotContain("Alice", token);
        db.update("update enrollments set status='SUSPENDED' where id=?", alice);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update enrollments set status='ACTIVE' where id=?", alice);
        db.update("update students set status='INACTIVE' where id=?", studentId(alice));
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update students set status='ACTIVE' where id=?", studentId(alice));
        call(post("/api/v1/students/" + studentId(alice) + "/card/revoke"), Map.of("reason", "Lost"), admin)
                .andExpect(status().isOk());
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isNotFound());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isZero();
    }

    @Test void newScansRequireClassDateAndOpenSheetButRetriesDoNotRewriteSubmittedMarks() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        String token = issueCard(enrollment);
        db.update("update class_sessions set session_date=? where id=?",
                java.sql.Date.valueOf(today().plusDays(1)), session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update class_sessions set session_date=? where id=?",
                java.sql.Date.valueOf(today().minusDays(1)), session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        moveSessionToToday();
        db.update("update class_sessions set status='CANCELLED', cancellation_reason='Holiday' where id=?", session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update class_sessions set status='RESCHEDULED', cancellation_reason=null, rescheduling_reason='Moved' where id=?", session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update class_sessions set status='SCHEDULED', rescheduling_reason=null where id=?", session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isCreated());
        db.update("update class_sessions set attendance_submitted_at=current_timestamp where id=?", session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isOk());
        long other = enroll("Bob", "200012345671", "2026-07-01");
        String otherToken = issueCard(other);
        call(post(scan()), Map.of("token", otherToken, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        db.update("update class_sessions set attendance_submitted_at=null, session_date=? where id=?",
                java.sql.Date.valueOf(today().minusDays(1)), session);
        call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isOk());
        call(post(scan()), Map.of("token", otherToken, "captureMethod", "CAMERA"), admin)
                .andExpect(status().isConflict());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isEqualTo(1);
    }

    @Test void simultaneousScansSaveOnlyOneMarkAndCardReplacementInvalidatesOldToken() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        moveSessionToToday();
        String token = issueCard(enrollment);
        var gate = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> camera = executor.submit(() -> {
                gate.await(); return call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                        .andReturn().getResponse().getStatus();
            });
            Future<Integer> usb = executor.submit(() -> {
                gate.await(); return call(post(scan()), Map.of("token", token, "captureMethod", "USB_SCANNER"), admin)
                        .andReturn().getResponse().getStatus();
            });
            gate.countDown();
            assertThat(List.of(camera.get(10, TimeUnit.SECONDS), usb.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 200);
            assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, enrollment))
                    .isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }

        long other = enroll("Bob", "200012345671", "2026-07-01");
        String oldToken = issueCard(other);
        long studentId = studentId(other);
        var replacementGate = new CountDownLatch(1);
        var replacementExecutor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> scan = replacementExecutor.submit(() -> {
                replacementGate.await(); return call(post(scan()), Map.of("token", oldToken,
                        "captureMethod", "CAMERA"), admin).andReturn().getResponse().getStatus();
            });
            Future<Integer> replacement = replacementExecutor.submit(() -> {
                replacementGate.await(); return call(post("/api/v1/students/" + studentId + "/card/replace"),
                        Map.of("reason", "Lost"), admin).andReturn().getResponse().getStatus();
            });
            replacementGate.countDown();
            assertThat(replacement.get(10, TimeUnit.SECONDS)).isEqualTo(200);
            assertThat(scan.get(10, TimeUnit.SECONDS)).isIn(201, 404);
            call(post(scan()), Map.of("token", oldToken, "captureMethod", "CAMERA"), admin)
                    .andExpect(status().isNotFound());
            assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, other))
                    .isBetween(0, 1);
        } finally {
            replacementExecutor.shutdownNow();
        }
    }

    @Test void scanAndCancellationSerializeAndManualLateIsNeverOverwritten() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        moveSessionToToday();
        String token = issueCard(enrollment);
        var gate = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> scanned = executor.submit(() -> {
                gate.await(); return call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                        .andReturn().getResponse().getStatus();
            });
            Future<Integer> cancelled = executor.submit(() -> {
                gate.await(); return call(post("/api/v1/sessions/" + session + "/cancel"),
                        Map.of("reason", "Holiday", "version", 0), admin).andReturn().getResponse().getStatus();
            });
            gate.countDown();
            int scanStatus = scanned.get(10, TimeUnit.SECONDS);
            int cancelStatus = cancelled.get(10, TimeUnit.SECONDS);
            assertThat(scanStatus == 201 && cancelStatus == 409
                    || scanStatus == 409 && cancelStatus == 200).isTrue();
            assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, enrollment))
                    .isEqualTo(scanStatus == 201 ? 1 : 0);
        } finally {
            executor.shutdownNow();
        }
        if (db.queryForObject("select status from class_sessions where id=?", String.class, session).equals("CANCELLED")) {
            db.update("update class_sessions set status='SCHEDULED', cancellation_reason=null where id=?", session);
            call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                    .andExpect(status().isCreated());
        }
        db.update("update attendance set status='LATE', late_minutes=5 where enrollment_id=?", enrollment);
        var repeat = body(call(post(scan()), Map.of("token", token, "captureMethod", "USB_SCANNER"), admin)
                .andExpect(status().isOk()));
        assertThat(repeat.path("result").asText()).isEqualTo("ALREADY_MARKED");
        assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, enrollment))
                .isEqualTo("LATE");
    }

    @Test void scanRacesWithManualMarkAndSubmissionWithoutOverwriting() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        moveSessionToToday();
        String token = issueCard(bob);
        var manual = Map.of("records", List.of(Map.of("enrollmentId", bob,
                "status", "LATE", "checkInTime", "09:05", "lateMinutes", 5)));
        var gate = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> scanned = executor.submit(() -> {
                gate.await(); return call(post(scan()), Map.of("token", token, "captureMethod", "CAMERA"), admin)
                        .andReturn().getResponse().getStatus();
            });
            Future<Integer> marked = executor.submit(() -> {
                gate.await(); return call(put(write()), manual, admin).andReturn().getResponse().getStatus();
            });
            gate.countDown();
            int scanStatus = scanned.get(10, TimeUnit.SECONDS);
            int manualStatus = marked.get(10, TimeUnit.SECONDS);
            assertThat(scanStatus == 201 && manualStatus == 409
                    || scanStatus == 200 && manualStatus == 200).isTrue();
            assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, bob))
                    .isEqualTo(1);
            String status = db.queryForObject("select status from attendance where enrollment_id=?", String.class, bob);
            assertThat(status).isEqualTo(scanStatus == 201 ? "PRESENT" : "LATE");
        } finally {
            executor.shutdownNow();
        }

        db.update("delete from attendance where enrollment_id=?", bob);
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "PRESENT"))), admin)
                .andExpect(status().isOk());
        var submit = Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true);
        var submitGate = new CountDownLatch(1);
        var submitExecutor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> scanned = submitExecutor.submit(() -> {
                submitGate.await(); return call(post(scan()), Map.of("token", token,
                        "captureMethod", "CAMERA"), admin).andReturn().getResponse().getStatus();
            });
            Future<Integer> submitted = submitExecutor.submit(() -> {
                submitGate.await(); return call(post(write() + "/submit"), submit, admin)
                        .andReturn().getResponse().getStatus();
            });
            submitGate.countDown();
            int scanStatus = scanned.get(10, TimeUnit.SECONDS);
            int submitStatus = submitted.get(10, TimeUnit.SECONDS);
            assertThat(scanStatus == 201 && submitStatus == 409
                    || scanStatus == 200 && submitStatus == 200).isTrue();
            assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, bob))
                    .isEqualTo(1);
            assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, bob))
                    .isEqualTo(scanStatus == 201 ? "PRESENT" : "ABSENT");
        } finally {
            submitExecutor.shutdownNow();
        }
    }

    @Test void statusBreakdownCountsWholeEligibleClassAcrossPagesAndSearch() throws Exception {
        long present = enroll("Alice", "200012345670", "2026-07-01");
        long absent = enroll("Betty", "200012345671", "2026-07-01");
        long late = enroll("Cara", "200012345672", "2026-07-01");
        long excused = enroll("Dana", "200012345673", "2026-07-01");
        long historical = enroll("Ella", "200012345674", "2026-07-01");
        for (var entry : Map.of(present, "PRESENT", absent, "ABSENT", late, "LATE", excused, "EXCUSED", historical, "PRESENT").entrySet()) {
            db.update("insert into attendance (batch_id, enrollment_id, class_session_id, status, marked_by, marked_at, updated_by, updated_at, version) values (?, ?, ?, ?, ?, current_timestamp, ?, current_timestamp, 0)",
                    batch, entry.getKey(), session, entry.getValue(), admin, admin);
        }
        db.update("update enrollments set status='SUSPENDED' where id=?", historical);
        var response = body(call(get(sheet() + "?page=1&size=1&search=Betty"), null, admin).andExpect(status().isOk()));
        var summary = response.path("summary");
        assertThat(summary.path("eligibleCount").asInt()).isEqualTo(4);
        assertThat(summary.path("markedCount").asInt()).isEqualTo(4);
        assertThat(summary.path("unmarkedCount").asInt()).isZero();
        assertThat(summary.path("presentCount").asInt()).isEqualTo(1);
        assertThat(summary.path("absentCount").asInt()).isEqualTo(1);
        assertThat(summary.path("lateCount").asInt()).isEqualTo(1);
        assertThat(summary.path("excusedCount").asInt()).isEqualTo(1);
        db.update("update class_sessions set status='CANCELLED', cancellation_reason='Holiday' where id=?", session);
        var cancelled = body(call(get(sheet()), null, admin).andExpect(status().isOk())).path("summary");
        assertThat(cancelled.path("presentCount").asInt()).isZero();
        assertThat(cancelled.path("markedCount").asInt()).isZero();
    }

    @Test void currentAssignmentAndBranchAreRequiredEvenForPhotoAndHistoricalRows() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        long outsider = data.user("other_lecturer", "LECTURER", UserStatus.ACTIVE).getId();
        long otherBranch = data.branch("OTHER-ATD").getId();
        long branchUser = data.user("branch_lecturer", "LECTURER", UserStatus.ACTIVE, "OTHER-ATD").getId();
        long otherAdmin = data.user("branch_admin", "ADMIN", UserStatus.ACTIVE, "OTHER-ATD").getId();
        call(get(sheet()), null, outsider).andExpect(status().isForbidden());
        call(get(sheet()), null, branchUser).andExpect(status().isForbidden());
        call(get(sheet()), null, otherAdmin).andExpect(status().isForbidden());
        call(get(sheet() + "/enrollments/" + enrollment + "/photo"), null, outsider).andExpect(status().isForbidden());
        call(get(sheet()).header("X-Active-Branch-Id", otherBranch), null, lecturer).andExpect(status().isForbidden());
        call(get(sheet()), null, admin).andExpect(status().isOk());
        call(get(sheet()), null, lecturer).andExpect(status().isForbidden());
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo")));
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", today.minusDays(1).toString(),
                "assignmentEndDate", today.plusDays(1).toString(), "status", "ACTIVE"), admin)
                .andExpect(status().isCreated());
        call(get(sheet()), null, lecturer).andExpect(status().isOk())
                .andExpect(jsonPath("$.students.content[0].studentName").value("Alice"));
        call(get(sheet() + "/enrollments/" + enrollment + "/photo"), null, lecturer).andExpect(status().isNotFound());
        long studentId = db.queryForObject("select student_id from enrollments where id=?", Long.class, enrollment);
        var image = new BufferedImage(120, 120, BufferedImage.TYPE_INT_RGB);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        call(multipart("/api/v1/students/" + studentId + "/photo")
                .file(new MockMultipartFile("photo", "student.png", "image/png", bytes.toByteArray())), null, admin)
                .andExpect(status().isOk());
        call(get(sheet()), null, lecturer).andExpect(jsonPath("$.students.content[0].photoUrl")
                .value(sheet() + "/enrollments/" + enrollment + "/photo"));
        call(get(sheet() + "/enrollments/" + enrollment + "/photo"), null, lecturer)
                .andExpect(status().isOk()).andExpect(content().contentType("image/png"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        db.update("update batch_lecturers set assignment_end_date=? where batch_id=?",
                java.sql.Date.valueOf(today.minusDays(1)), batch);
        call(get(sheet()), null, lecturer).andExpect(status().isForbidden());
        call(get(sheet() + "/enrollments/" + enrollment + "/photo"), null, lecturer).andExpect(status().isForbidden());
    }

    @Test void savedDraftBlocksEditCancelAndRescheduleAndDatabaseEnforcesUniquenessAndBatch() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        mark(enrollment, session);
        var edit = Map.of("batchId", batch, "sessionDate", "2026-07-11", "startTime", "09:00",
                "endTime", "13:00", "version", 0);
        call(put("/api/v1/sessions/" + session), edit, admin).andExpect(status().isConflict());
        call(post("/api/v1/sessions/" + session + "/cancel"), Map.of("reason", "Holiday", "version", 0), admin)
                .andExpect(status().isConflict());
        call(post("/api/v1/sessions/" + session + "/reschedule"), Map.of("newDate", "2026-07-11",
                "newStartTime", "09:00", "newEndTime", "13:00", "reason", "Holiday", "version", 0), admin)
                .andExpect(status().isConflict());
        assertThatThrownBy(() -> mark(enrollment, session))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        long otherSession = body(call(post("/api/v1/sessions"), Map.of("batchId", batch,
                "sessionDate", "2026-07-11", "startTime", "09:00", "endTime", "13:00"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        long otherBatch = anotherBatch();
        long otherEnrollment = enrollIn("Bob", "200012345671", otherBatch);
        assertThatThrownBy(() -> mark(otherEnrollment, otherSession))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test void eligibilityRejectsCancelledSessionsInactiveAndLateEnrollments() throws Exception {
        long active = enroll("Alice", "200012345670", "2026-07-01");
        long late = enroll("Betty", "200012345671", "2026-07-15");
        assertThat(AttendanceEligibility.reason(com.ihm.hotelschool.session.SessionStatus.SCHEDULED,
                LocalDate.parse("2026-07-10"), com.ihm.hotelschool.enrollment.EnrollmentStatus.ACTIVE,
                LocalDate.parse("2026-07-15"))).isEqualTo("ENROLLED_AFTER_SESSION");
        assertThat(AttendanceEligibility.reason(com.ihm.hotelschool.session.SessionStatus.COMPLETED,
                LocalDate.parse("2026-07-10"), com.ihm.hotelschool.enrollment.EnrollmentStatus.ACTIVE,
                LocalDate.parse("2026-07-01"))).isNull();
        db.update("update class_sessions set status='CANCELLED', cancellation_reason='Holiday' where id=?", session);
        var sheet = body(call(get(sheet()), null, admin).andExpect(status().isOk()));
        assertThat(sheet.path("students").path("content").get(0).path("eligible").asBoolean()).isFalse();
        assertThat(sheet.path("students").path("content").get(0).path("ineligibleReason").asText()).isEqualTo("SESSION_INELIGIBLE");
        assertThat(sheet.path("summary").path("eligibleCount").asLong()).isZero();
        assertThatThrownBy(() -> new Attendance(enrollments.findWithStudentAndBatchById(active).orElseThrow(),
                sessions.findWithBatchById(session).orElseThrow(), AttendanceStatus.PRESENT, null, null, null,
                admin, java.time.Instant.now())).isInstanceOf(com.ihm.hotelschool.common.web.ConflictException.class);
        assertThat(late).isPositive();
    }

    @Test void draftSavesEveryStatusAndIdenticalRetryPreservesAuditFields() throws Exception {
        long present = enroll("Alice", "200012345670", "2026-07-01");
        long absent = enroll("Betty", "200012345671", "2026-07-01");
        long late = enroll("Cara", "200012345672", "2026-07-01");
        long excused = enroll("Dana", "200012345673", "2026-07-01");
        var records = List.of(
                Map.of("enrollmentId", present, "status", "PRESENT", "checkInTime", "09:00"),
                Map.of("enrollmentId", absent, "status", "ABSENT", "remarks", "Notified"),
                Map.of("enrollmentId", late, "status", "LATE", "checkInTime", "09:15", "lateMinutes", 15),
                Map.of("enrollmentId", excused, "status", "EXCUSED", "remarks", "Medical"));
        var first = body(call(put(write()), Map.of("records", records), admin).andExpect(status().isOk()));
        assertThat(first.path("createdCount").asInt()).isEqualTo(4);
        assertThat(db.queryForObject("select capture_source from attendance where enrollment_id=?", String.class, present))
                .isEqualTo("MANUAL");
        assertThatThrownBy(() -> db.update("update attendance set capture_source='UNKNOWN' where enrollment_id=?", present))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        var original = db.queryForMap("select marked_by, marked_at, updated_at, version from attendance where enrollment_id=?", late);
        var retry = body(call(put(write()), Map.of("records", records), admin).andExpect(status().isOk()));
        assertThat(retry.path("createdCount").asInt()).isZero();
        assertThat(retry.path("unchangedCount").asInt()).isEqualTo(4);
        assertThat(db.queryForMap("select marked_by, marked_at, updated_at, version from attendance where enrollment_id=?", late))
                .isEqualTo(original);
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", late, "status", "PRESENT"))), admin)
                .andExpect(status().isConflict());
        assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, late)).isEqualTo("LATE");
    }

    @Test void draftValidationIsAtomicAndRejectsDuplicatesAndCrossBatchRows() throws Exception {
        long active = enroll("Alice", "200012345670", "2026-07-01");
        long future = enroll("Betty", "200012345671", "2026-07-15");
        long other = enrollIn("Cara", "200012345672", anotherBatch());
        var good = Map.of("enrollmentId", active, "status", "PRESENT");
        call(put(write()), Map.of("records", List.of(good, Map.of("enrollmentId", future, "status", "ABSENT"))), admin)
                .andExpect(status().isConflict());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isZero();
        call(put(write()), Map.of("records", List.of(good, good)), admin).andExpect(status().isBadRequest());
        call(put(write()), Map.of("records", List.of(good, Map.of("enrollmentId", other, "status", "PRESENT"))), admin)
                .andExpect(status().isNotFound());
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", active, "status", "LATE", "lateMinutes", -1))), admin)
                .andExpect(status().isBadRequest());
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", active, "status", "ABSENT", "checkInTime", "09:05"))), admin)
                .andExpect(status().isBadRequest());
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", active, "status", "PRESENT", "lateMinutes", 5))), admin)
                .andExpect(status().isBadRequest());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isZero();
    }

    @Test void markAllCoversEveryPageAndSkipsExistingAndIneligible() throws Exception {
        for (int i = 0; i < 105; i++) enroll("Student " + i, String.format("2000123%05d", i), "2026-07-01");
        long late = enroll("Late entry", "200099999991", "2026-07-15");
        long suspended = enroll("Suspended entry", "200099999992", "2026-07-01");
        db.update("update enrollments set status='SUSPENDED' where id=?", suspended);
        long existing = db.queryForObject("select id from enrollments where registration_number like 'ATD-01/%' order by id limit 1", Long.class);
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", existing, "status", "EXCUSED"))), admin)
                .andExpect(status().isOk());
        var result = body(call(post(write() + "/mark-all-present"), null, admin).andExpect(status().isOk()));
        assertThat(result.path("createdCount").asInt()).isEqualTo(104);
        assertThat(result.path("skippedExistingCount").asInt()).isEqualTo(1);
        assertThat(result.path("skippedIneligibleCount").asInt()).isEqualTo(2);
        assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, existing)).isEqualTo("EXCUSED");
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isEqualTo(105);
        assertThat(body(call(post(write() + "/mark-all-present"), null, admin).andExpect(status().isOk()))
                .path("skippedExistingCount").asInt()).isEqualTo(105);
        assertThat(late).isPositive();
    }

    @Test void writeRequiresAssignmentAndRejectsSubmittedAndCancelledSessions() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        var mark = Map.of("records", List.of(Map.of("enrollmentId", enrollment, "status", "PRESENT")));
        call(put(write()), mark, lecturer).andExpect(status().isForbidden());
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo")));
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", today.minusDays(1).toString(), "assignmentEndDate", today.plusDays(1).toString(),
                "status", "ACTIVE"), admin).andExpect(status().isCreated());
        call(put(write()), mark, lecturer).andExpect(status().isOk());
        db.update("update batch_lecturers set assignment_end_date=? where batch_id=?", java.sql.Date.valueOf(today.minusDays(1)), batch);
        call(post(write() + "/mark-all-present"), null, lecturer).andExpect(status().isForbidden());
        db.update("update class_sessions set attendance_submitted_at=current_timestamp where id=?", session);
        call(put(write()), mark, admin).andExpect(status().isConflict());
        db.update("delete from attendance");
        db.update("update class_sessions set attendance_submitted_at=null, status='CANCELLED', cancellation_reason='Holiday' where id=?", session);
        call(put(write()), mark, admin).andExpect(status().isConflict());
        call(post(write() + "/mark-all-present"), null, admin).andExpect(status().isConflict());
        db.update("update class_sessions set status='RESCHEDULED', cancellation_reason=null, rescheduling_reason='Moved' where id=?", session);
        call(put(write()), mark, admin).andExpect(status().isConflict());
    }

    @Test void rosterSearchDoesNotChangeWholeClassMarkAllScope() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        var found = body(call(get(sheet() + "?search=alice"), null, admin).andExpect(status().isOk()));
        assertThat(found.path("students").path("totalElements").asInt()).isEqualTo(1);
        assertThat(found.path("students").path("content").get(0).path("enrollmentId").asLong()).isEqualTo(alice);
        var registration = db.queryForObject("select registration_number from enrollments where id=?", String.class, bob);
        assertThat(body(call(get(sheet() + "?search=" + registration), null, admin).andExpect(status().isOk()))
                .path("students").path("content").get(0).path("enrollmentId").asLong()).isEqualTo(bob);
        call(post(write() + "/mark-all-present"), null, admin).andExpect(status().isOk());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isEqualTo(2);
    }

    @Test void activeBranchHeaderMustMatchSessionBranchForWrites() throws Exception {
        long otherBranch = data.branch("OTHER-ATD").getId();
        long superAdmin = data.user("attendance_super", "SUPER_ADMIN", UserStatus.ACTIVE).getId();
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        call(put(write()).header("X-Active-Branch-Id", otherBranch),
                Map.of("records", List.of(Map.of("enrollmentId", enrollment, "status", "PRESENT"))), superAdmin)
                .andExpect(status().isForbidden());
        call(post(write() + "/mark-all-present").header("X-Active-Branch-Id", otherBranch), null, superAdmin)
                .andExpect(status().isForbidden());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isZero();
    }

    @Test void submissionConfirmsWholeClassAbsencesAndPreservesExistingMarks() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        long future = enroll("Future", "200012345672", "2026-07-15");
        long suspended = enroll("Suspended", "200012345673", "2026-07-01");
        db.update("update enrollments set status='SUSPENDED' where id=?", suspended);
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "LATE", "lateMinutes", 5))), admin)
                .andExpect(status().isOk());
        var before = db.queryForMap("select * from attendance where enrollment_id=?", alice);
        var search = body(call(get(sheet() + "?search=Alice&size=1"), null, admin).andExpect(status().isOk()));
        assertThat(search.path("students").path("totalElements").asInt()).isEqualTo(1);
        assertThat(search.path("summary").path("eligibleCount").asLong()).isEqualTo(2);
        var request = Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", false);
        call(post(write() + "/submit"), request, admin).andExpect(status().isConflict());
        // Old clients must not silently confirm the new absent-on-submit behavior.
        call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarked", true), admin)
                .andExpect(status().isConflict());
        assertThat(db.queryForObject("select count(*) from attendance", Integer.class)).isEqualTo(1);
        var result = body(call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true), admin)
                .andExpect(status().isOk()));
        assertThat(result.path("markedCount").asInt()).isEqualTo(2);
        assertThat(result.path("unmarkedCount").asInt()).isZero();
        assertThat(result.path("absentCount").asInt()).isEqualTo(1);
        assertThat(result.path("lateCount").asInt()).isEqualTo(1);
        assertThat(db.queryForMap("select * from attendance where enrollment_id=?", alice)).isEqualTo(before);
        assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, bob)).isEqualTo("ABSENT");
        assertThat(db.queryForObject("select marked_by from attendance where enrollment_id=?", Long.class, bob)).isEqualTo(admin);
        assertThat(db.queryForObject("select count(*) from attendance where enrollment_id in (?,?)", Integer.class, future, suspended)).isZero();
        assertThat(db.queryForObject("select status from class_sessions where id=?", String.class, session)).isEqualTo("SCHEDULED");
        assertThat(db.queryForObject("select count(*) from audit_logs where action='ATTENDANCE_SUBMITTED'", Integer.class)).isEqualTo(1);
        call(post(write() + "/submit"), request, admin).andExpect(status().isConflict());
        long version = db.queryForObject("select version from class_sessions where id=?", Long.class, session);
        call(put(write() + "/" + bob), Map.of("sessionVersion", version, "recordVersion", 0,
                "status", "PRESENT", "reason", "Student attended; scanner was missed"), admin).andExpect(status().isOk());
        assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, bob)).isEqualTo("PRESENT");
    }

    @Test void submissionRejectsEmptyFutureAndChangedCounts() throws Exception {
        call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 0,
                "expectedMarkedCount", 0, "expectedUnmarkedCount", 0, "confirmUnmarkedAsAbsent", true), admin)
                .andExpect(status().isConflict());
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        var stale = Map.of("sessionVersion", 0, "expectedEligibleCount", 1,
                "expectedMarkedCount", 0, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true);
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "PRESENT"))), admin)
                .andExpect(status().isOk());
        call(post(write() + "/submit"), stale, admin).andExpect(status().isConflict());
        db.update("update class_sessions set session_date=? where id=?",
                java.sql.Date.valueOf(LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo"))).plusDays(1)), session);
        call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 1,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 0, "confirmUnmarkedAsAbsent", false), admin)
                .andExpect(status().isConflict());
        assertThat(db.queryForObject("select attendance_submitted_at from class_sessions where id=?", Object.class, session)).isNull();
    }

    @Test void assignedLecturerCanConfirmAnEntireAbsentClassAcrossRosterPages() throws Exception {
        LocalDate today = today();
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", today.minusDays(1).toString(),
                "assignmentEndDate", today.plusDays(1).toString(), "status", "ACTIVE"), admin)
                .andExpect(status().isCreated());
        for (int i = 0; i < 101; i++) enroll("Student " + i, String.valueOf(200012340000L + i), "2026-07-01");
        var result = body(call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 101,
                "expectedMarkedCount", 0, "expectedUnmarkedCount", 101, "confirmUnmarkedAsAbsent", true), lecturer)
                .andExpect(status().isOk()));
        assertThat(result.path("absentCount").asInt()).isEqualTo(101);
        assertThat(result.path("unmarkedCount").asInt()).isZero();
        assertThat(db.queryForObject("select count(*) from attendance where status='ABSENT' and marked_by=?", Integer.class, lecturer)).isEqualTo(101);
    }

    @Test void correctionsPreserveOriginalActorAndRequireCurrentVersionsAndPostSubmissionAdmin() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo")));
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturer,
                "assignmentStartDate", today.minusDays(1).toString(),
                "assignmentEndDate", today.plusDays(1).toString(), "status", "ACTIVE"), admin)
                .andExpect(status().isCreated());
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "PRESENT"))), admin)
                .andExpect(status().isOk());
        var before = db.queryForMap("select marked_by, marked_at from attendance where enrollment_id=?", alice);
        call(put(write() + "/" + alice), Map.of("sessionVersion", 0, "recordVersion", 0,
                "status", "LATE", "lateMinutes", 12), lecturer).andExpect(status().isOk());
        assertThat(db.queryForMap("select marked_by, marked_at from attendance where enrollment_id=?", alice)).isEqualTo(before);
        long correctedSessionVersion = db.queryForObject("select version from class_sessions where id=?", Long.class, session);
        assertThat(correctedSessionVersion).isEqualTo(1);
        call(put(write() + "/" + alice), Map.of("sessionVersion", 0, "recordVersion", 0,
                "status", "ABSENT"), admin).andExpect(status().isConflict());
        call(put(write() + "/" + alice), Map.of("sessionVersion", correctedSessionVersion,
                "recordVersion", 0, "status", "ABSENT"), admin).andExpect(status().isConflict());
        call(post(write() + "/submit"), Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true), admin)
                .andExpect(status().isConflict());
        call(post(write() + "/submit"), Map.of("sessionVersion", correctedSessionVersion, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true), admin)
                .andExpect(status().isOk());
        long version = db.queryForObject("select version from class_sessions where id=?", Long.class, session);
        call(put(write() + "/" + alice), Map.of("sessionVersion", version, "recordVersion", 1,
                "status", "EXCUSED"), admin).andExpect(status().isBadRequest());
        call(put(write() + "/" + alice), Map.of("sessionVersion", version, "recordVersion", 1,
                "status", "EXCUSED", "reason", "Medical note"), lecturer).andExpect(status().isForbidden());
        call(put(write() + "/" + alice), Map.of("sessionVersion", version, "recordVersion", 1,
                "status", "EXCUSED", "reason", "Medical note"), admin).andExpect(status().isOk());
        long nextVersion = db.queryForObject("select version from class_sessions where id=?", Long.class, session);
        call(put(write() + "/" + bob), Map.of("sessionVersion", nextVersion, "recordVersion", 0, "status", "PRESENT",
                "reason", "Missed during marking"), admin).andExpect(status().isOk());
        assertThat(db.queryForObject("select count(*) from attendance where class_session_id=?", Integer.class, session)).isEqualTo(2);
        assertThat(db.queryForObject("select count(*) from audit_logs where action='ATTENDANCE_CORRECTED'", Integer.class)).isEqualTo(3);
    }

    @Test void auditFailureRollsBackSubmissionAndCorrection() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "PRESENT"))), admin)
                .andExpect(status().isOk());
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        db.execute("alter table audit_logs add constraint test_attendance_audit check (action <> 'ATTENDANCE_SUBMITTED')");
        try {
            assertThatThrownBy(() -> call(post(write() + "/submit"), Map.of("sessionVersion", 0,
                    "expectedEligibleCount", 2, "expectedMarkedCount", 1, "expectedUnmarkedCount", 1,
                    "confirmUnmarkedAsAbsent", true), admin)).hasRootCauseInstanceOf(java.sql.SQLException.class);
            assertThat(db.queryForObject("select attendance_submitted_at from class_sessions where id=?", Object.class, session)).isNull();
        } finally {
            db.execute("alter table audit_logs drop constraint test_attendance_audit");
        }
        assertThat(db.queryForObject("select count(*) from attendance where enrollment_id=?", Integer.class, bob)).isZero();
        db.execute("alter table audit_logs add constraint test_attendance_audit check (action <> 'ATTENDANCE_CORRECTED')");
        try {
            assertThatThrownBy(() -> call(put(write() + "/" + alice), Map.of("sessionVersion", 0,
                    "recordVersion", 0, "status", "ABSENT"), admin))
                    .hasRootCauseInstanceOf(java.sql.SQLException.class);
            assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, alice))
                    .isEqualTo("PRESENT");
        } finally {
            db.execute("alter table audit_logs drop constraint test_attendance_audit");
        }
    }

    @Test void draftSaveAndCancellationCannotBothCommit() throws Exception {
        long enrollment = enroll("Alice", "200012345670", "2026-07-01");
        var mark = Map.of("records", List.of(Map.of("enrollmentId", enrollment, "status", "PRESENT")));
        var cancel = Map.of("reason", "Holiday", "version", 0);
        var gate = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> saved = executor.submit(() -> { gate.await(); return call(put(write()), mark, admin).andReturn().getResponse().getStatus(); });
            Future<Integer> cancelled = executor.submit(() -> { gate.await(); return call(post("/api/v1/sessions/" + session + "/cancel"), cancel, admin).andReturn().getResponse().getStatus(); });
            gate.countDown();
            var outcomes = List.of(saved.get(10, TimeUnit.SECONDS), cancelled.get(10, TimeUnit.SECONDS));
            assertThat(outcomes).containsExactlyInAnyOrder(200, 409);
            int rows = db.queryForObject("select count(*) from attendance where class_session_id=?", Integer.class, session);
            String status = db.queryForObject("select status from class_sessions where id=?", String.class, session);
            assertThat(rows == 1 && status.equals("SCHEDULED") || rows == 0 && status.equals("CANCELLED")).isTrue();
        } finally {
            executor.shutdownNow();
        }
    }

    @Test void submissionAndNewDraftCannotBothCommitWithStaleCounts() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        call(put(write()), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "PRESENT"))), admin)
                .andExpect(status().isOk());
        var submit = Map.of("sessionVersion", 0, "expectedEligibleCount", 2,
                "expectedMarkedCount", 1, "expectedUnmarkedCount", 1, "confirmUnmarkedAsAbsent", true);
        var draft = Map.of("records", List.of(Map.of("enrollmentId", bob, "status", "PRESENT")));
        var gate = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> submitted = executor.submit(() -> {
                gate.await(); return call(post(write() + "/submit"), submit, admin).andReturn().getResponse().getStatus();
            });
            Future<Integer> saved = executor.submit(() -> {
                gate.await(); return call(put(write()), draft, admin).andReturn().getResponse().getStatus();
            });
            gate.countDown();
            assertThat(List.of(submitted.get(10, TimeUnit.SECONDS), saved.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
            int marks = db.queryForObject("select count(*) from attendance where class_session_id=?", Integer.class, session);
            boolean isSubmitted = db.queryForObject("select attendance_submitted_at from class_sessions where id=?",
                    Object.class, session) != null;
            assertThat(marks).isEqualTo(2);
            assertThat(db.queryForObject("select status from attendance where enrollment_id=?", String.class, bob))
                    .isEqualTo(isSubmitted ? "ABSENT" : "PRESENT");
        } finally {
            executor.shutdownNow();
        }
    }

    private String sheet() { return "/api/v1/sessions/" + session + "/attendance-sheet"; }
    private String write() { return "/api/v1/sessions/" + session + "/attendance"; }
    private String scan() { return scan(session); }
    private String scan(long sessionId) { return "/api/v1/sessions/" + sessionId + "/attendance/scans"; }
    private LocalDate today() { return LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo"))); }
    private void moveSessionToToday() {
        db.update("update class_sessions set session_date=? where id=?", java.sql.Date.valueOf(today()), session);
    }
    private long studentId(long enrollmentId) {
        return db.queryForObject("select student_id from enrollments where id=?", Long.class, enrollmentId);
    }
    private String issueCard(long enrollmentId) throws Exception {
        long studentId = studentId(enrollmentId);
        call(post("/api/v1/students/" + studentId + "/card"), null, admin).andExpect(status().isOk());
        return cardTokens.unseal(cards.findByStudentId(studentId).orElseThrow());
    }
    private long enroll(String name, String nic, String date) throws Exception { return enrollIn(name, nic, batch, date); }
    private long enrollIn(String name, String nic, long targetBatch) throws Exception { return enrollIn(name, nic, targetBatch, "2026-07-01"); }
    private long enrollIn(String name, String nic, long targetBatch, String date) throws Exception {
        long student = body(call(post("/api/v1/students"), Map.of("fullName", name, "nic", nic,
                "contactNumber", "0771234567", "address", "Colombo"), admin).andExpect(status().isCreated())).path("id").asLong();
        return body(call(post("/api/v1/enrollments"), Map.of("studentId", student, "batchId", targetBatch,
                "enrollmentDate", date), admin).andExpect(status().isCreated())).path("id").asLong();
    }
    private long anotherBatch() throws Exception {
        long course = db.queryForObject("select course_id from course_batches where id=?", Long.class, batch);
        long second = body(call(post("/api/v1/batches"), Map.of("courseId", course, "branchId", 1,
                "batchNumber", "ATD-02", "startDate", "2026-07-01", "endDate", "2026-07-31",
                "durationMonths", 1, "scheduleMode", "MANUAL", "status", "UPCOMING"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        call(put("/api/v1/batches/" + second + "/fee-plan"), Map.of("registrationFee", 100,
                "courseFee", 1000, "examinationFee", 100, "durationMonths", 1, "monthlyDueDay", 15,
                "examinationDueDate", "2026-07-31", "currencyCode", "LKR", "status", "ACTIVE"), admin)
                .andExpect(status().isOk());
        return second;
    }
    private void mark(long enrollment, long sessionId) {
        db.update("insert into attendance (batch_id, enrollment_id, class_session_id, status, marked_by, marked_at, updated_by, updated_at, version) values (?, ?, ?, 'PRESENT', ?, current_timestamp, ?, current_timestamp, 0)",
                batch, enrollment, sessionId, admin, admin);
    }
    private ResultActions call(MockHttpServletRequestBuilder request, Object body, long actor) throws Exception {
        request.with(jwt().jwt(j -> j.claim("userId", actor)));
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        return mvc.perform(request);
    }
    private JsonNode body(ResultActions result) throws Exception { return json.readTree(result.andReturn().getResponse().getContentAsString()); }
}
