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
import com.ihm.hotelschool.user.UserStatus;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Phase 8.7: attendance percentages, absent/late and incomplete-sheet views, full manual-plus-scan workflow. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AttendanceOverviewTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired AuthTestData data;
    @Autowired Clock clock;
    @Autowired StudentCardRepository cards;
    @Autowired CardTokenCodec cardTokens;
    long admin, lecturer, batch;

    @BeforeEach void setup() throws Exception {
        cleanup();
        admin = data.user("overview_admin", "ADMIN", UserStatus.ACTIVE).getId();
        lecturer = data.user("overview_lecturer", "LECTURER", UserStatus.ACTIVE).getId();
        long course = body(call(post("/api/v1/courses"), Map.of("name", "Overview course", "shortCode", "OVR", "status", "ACTIVE"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        batch = body(call(post("/api/v1/batches"), Map.of("courseId", course, "branchId", 1,
                "batchNumber", "OVR-01", "startDate", "2026-07-01", "endDate", "2026-07-31",
                "durationMonths", 1, "scheduleMode", "MANUAL", "status", "UPCOMING"), admin)
                .andExpect(status().isCreated())).path("id").asLong();
        call(put("/api/v1/batches/" + batch + "/fee-plan"), Map.of("registrationFee", 100,
                "courseFee", 1000, "examinationFee", 100, "durationMonths", 1, "monthlyDueDay", 15,
                "examinationDueDate", "2026-07-31", "currencyCode", "LKR", "status", "ACTIVE"), admin)
                .andExpect(status().isOk());
    }

    @AfterEach void cleanup() {
        for (var table : List.of("attendance", "class_sessions", "batch_schedules", "document_deliveries",
                "student_card_events", "student_cards", "student_charges", "enrollments", "batch_lecturers",
                "fee_plans", "course_batches", "courses", "refresh_tokens", "audit_logs", "students",
                "user_roles", "user_branches", "users")) db.update("delete from " + table);
        db.update("delete from branches where id <> 1");
        db.update("update branches set status='ACTIVE' where id=1");
    }

    @Test void fullManualAndScanWorkflowProducesStatedPercentagesAndViews() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long bob = enroll("Bob", "200012345671", "2026-07-01");
        long cara = enroll("Cara", "200012345672", "2026-07-01");
        long dan = enroll("Dan", "200012345673", "2026-07-15");
        long scanned = session("2026-07-05");
        long earlier = session("2026-07-12");
        long cancelled = session("2026-07-14");
        long draftOnly = session("2026-07-16");
        long future = session("2026-07-20");
        // Scans are only accepted on the class date, so hold the scanned class today.
        db.update("update class_sessions set session_date=? where id=?", java.sql.Date.valueOf(today()), scanned);
        db.update("update class_sessions set session_date=? where id=?", java.sql.Date.valueOf(today().plusDays(2)), future);
        assign(lecturer);

        // Class today: Alice scans in with a phone camera, Bob is marked Late manually, the rest
        // become Absent only after explicit submission confirmation.
        String token = issueCard(alice);
        call(post("/api/v1/sessions/" + scanned + "/attendance/scans"), Map.of("token", token, "captureMethod", "CAMERA"), lecturer)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.result").value("SAVED"));
        call(put(write(scanned)), Map.of("records", List.of(Map.of("enrollmentId", bob, "status", "LATE", "lateMinutes", 12))), lecturer)
                .andExpect(status().isOk());
        submit(scanned, lecturer);
        assertThat(statusOf(cara, scanned)).isEqualTo("ABSENT");
        assertThat(statusOf(dan, scanned)).isEqualTo("ABSENT");

        // Earlier class: Mark All Present, then corrections before submission. Dan was not yet enrolled.
        call(post(write(earlier) + "/mark-all-present"), null, admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(3)).andExpect(jsonPath("$.skippedIneligibleCount").value(1));
        correct(earlier, bob, "ABSENT");
        correct(earlier, cara, "EXCUSED");
        submit(earlier, admin);

        // A cancelled class and a draft-only class must not count; the draft class is incomplete.
        call(post("/api/v1/sessions/" + cancelled + "/cancel"), Map.of("reason", "Kitchen maintenance", "version", 0), admin)
                .andExpect(status().isOk());
        call(put(write(draftOnly)), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "ABSENT"))), admin)
                .andExpect(status().isOk());

        var result = body(call(get(percentages()), null, lecturer).andExpect(status().isOk()));
        assertThat(result.path("submittedSessionCount").asLong()).isEqualTo(2);
        assertThat(result.path("incompleteSessionCount").asLong()).isEqualTo(1);
        assertThat(result.path("excludedSessionCount").asLong()).isEqualTo(1);
        assertThat(result.path("presentCount").asLong()).isEqualTo(2);
        assertThat(result.path("lateCount").asLong()).isEqualTo(1);
        assertThat(result.path("absentCount").asLong()).isEqualTo(3);
        assertThat(result.path("excusedCount").asLong()).isEqualTo(1);
        assertThat(result.path("attendancePercentage").decimalValue()).isEqualByComparingTo("50.0");
        assertThat(result.path("calculation").asText()).contains("Excused marks are excluded from both");
        var rows = byName(result.path("students").path("content"));
        assertRow(rows.get("Alice"), 2, 0, 0, 0, "100.0");
        assertRow(rows.get("Bob"), 0, 1, 1, 0, "50.0");
        assertRow(rows.get("Cara"), 0, 0, 1, 1, "0.0");
        assertRow(rows.get("Dan"), 0, 0, 1, 0, "0.0");
        assertThat(rows.get("Cara").path("countedMarks").asLong()).isEqualTo(1);
        assertThat(rows.get("Dan").path("unmarkedCount").asLong()).isZero();
        assertThat(result.toString()).doesNotContain("overdue", "Amount", "nic", "payment", "discount");

        // Search and paging change only the rows, not the batch totals.
        var searched = body(call(get(percentages() + "?search=bo&size=1"), null, admin).andExpect(status().isOk()));
        assertThat(searched.path("students").path("totalElements").asLong()).isEqualTo(1);
        assertThat(searched.path("students").path("content").get(0).path("studentName").asText()).isEqualTo("Bob");
        assertThat(searched.path("absentCount").asLong()).isEqualTo(3);

        // A date range limited to the earlier class.
        var ranged = body(call(get(percentages() + "?dateFrom=2026-07-12&dateTo=2026-07-31"), null, admin).andExpect(status().isOk()));
        assertThat(ranged.path("submittedSessionCount").asLong()).isEqualTo(1);
        assertThat(ranged.path("attendancePercentage").decimalValue()).isEqualByComparingTo("50.0");
        assertThat(byName(ranged.path("students").path("content")).get("Dan").path("attendancePercentage").isNull()).isTrue();

        var absent = body(call(get("/api/v1/attendance/records?status=ABSENT&batchId=" + batch), null, lecturer).andExpect(status().isOk()));
        assertThat(absent.path("totalElements").asLong()).isEqualTo(4);
        var draftRow = find(absent.path("content"), "sessionId", draftOnly);
        assertThat(draftRow.path("studentName").asText()).isEqualTo("Alice");
        assertThat(draftRow.path("attendanceSubmitted").asBoolean()).isFalse();
        assertThat(find(absent.path("content"), "sessionId", earlier).path("studentName").asText()).isEqualTo("Bob");
        var lateRows = body(call(get("/api/v1/attendance/records?status=late"), null, lecturer).andExpect(status().isOk()));
        assertThat(lateRows.path("totalElements").asLong()).isEqualTo(1);
        assertThat(lateRows.path("content").get(0).path("lateMinutes").asInt()).isEqualTo(12);
        assertThat(lateRows.path("content").get(0).path("attendanceSubmitted").asBoolean()).isTrue();
        var searchedAbsent = body(call(get("/api/v1/attendance/records?status=ABSENT&search=OVR-01/0003"), null, admin)
                .andExpect(status().isOk()));
        assertThat(searchedAbsent.path("content")).allSatisfy(row -> assertThat(row.path("studentName").asText()).isEqualTo("Cara"));

        var incomplete = body(call(get("/api/v1/attendance/incomplete-sessions"), null, lecturer).andExpect(status().isOk()));
        assertThat(incomplete.path("totalElements").asLong()).isEqualTo(1);
        var row = incomplete.path("content").get(0);
        assertThat(row.path("sessionId").asLong()).isEqualTo(draftOnly);
        assertThat(row.path("eligibleCount").asLong()).isEqualTo(4);
        assertThat(row.path("markedCount").asLong()).isEqualTo(1);
        assertThat(row.path("unmarkedCount").asLong()).isEqualTo(3);
        assertThat(row.path("batchNumber").asText()).isEqualTo("OVR-01");
    }

    @Test void viewsRequireBranchAndCurrentAssignmentAndScopeLists() throws Exception {
        long alice = enroll("Alice", "200012345670", "2026-07-01");
        long held = session("2026-07-05");
        call(put(write(held)), Map.of("records", List.of(Map.of("enrollmentId", alice, "status", "ABSENT"))), admin)
                .andExpect(status().isOk());
        data.branch("OTHER-OVR");
        long otherAdmin = data.user("other_overview_admin", "ADMIN", UserStatus.ACTIVE, "OTHER-OVR").getId();

        call(get(percentages()), null, lecturer).andExpect(status().isForbidden());
        call(get(percentages()), null, otherAdmin).andExpect(status().isForbidden());
        call(get("/api/v1/attendance/records?status=ABSENT&batchId=" + batch), null, lecturer).andExpect(status().isForbidden());
        call(get("/api/v1/attendance/incomplete-sessions?batchId=" + batch), null, otherAdmin).andExpect(status().isForbidden());
        // Without a batch filter, out-of-scope users get empty, correctly counted pages.
        call(get("/api/v1/attendance/records?status=ABSENT"), null, lecturer).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        call(get("/api/v1/attendance/incomplete-sessions"), null, otherAdmin).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        call(get("/api/v1/attendance/incomplete-sessions"), null, admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        assign(lecturer);
        call(get(percentages()), null, lecturer).andExpect(status().isOk());
        call(get("/api/v1/attendance/records?status=ABSENT"), null, lecturer).andExpect(jsonPath("$.totalElements").value(1));
        call(get("/api/v1/attendance/incomplete-sessions"), null, lecturer).andExpect(jsonPath("$.totalElements").value(1));
        db.update("update batch_lecturers set assignment_end_date=? where batch_id=?",
                java.sql.Date.valueOf(today().minusDays(1)), batch);
        call(get(percentages()), null, lecturer).andExpect(status().isForbidden());
        call(get("/api/v1/attendance/records?status=ABSENT"), null, lecturer).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void inputValidationUsesStandardErrors() throws Exception {
        call(get("/api/v1/attendance/records"), null, admin).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").exists());
        call(get("/api/v1/attendance/records?status=MAYBE"), null, admin).andExpect(status().isBadRequest());
        call(get("/api/v1/attendance/records?status=ABSENT&dateFrom=2026-07-10&dateTo=2026-07-01"), null, admin)
                .andExpect(status().isBadRequest());
        call(get("/api/v1/attendance/incomplete-sessions?page=-1"), null, admin).andExpect(status().isBadRequest());
        call(get(percentages() + "?size=0"), null, admin).andExpect(status().isBadRequest());
        call(get(percentages() + "?search=" + "x".repeat(101)), null, admin).andExpect(status().isBadRequest());
        call(get("/api/v1/attendance/batches/999999/percentages"), null, admin).andExpect(status().isNotFound());
        var empty = body(call(get(percentages()), null, admin).andExpect(status().isOk()));
        assertThat(empty.path("attendancePercentage").isNull()).isTrue();
        assertThat(empty.path("students").path("totalElements").asLong()).isZero();
    }

    @Test void percentageRoundsToOneDecimalAndIsNullWithoutCountedMarks() {
        assertThat(AttendanceOverviewService.percentage(2, 3)).isEqualByComparingTo("66.7");
        assertThat(AttendanceOverviewService.percentage(1, 3)).isEqualByComparingTo("33.3");
        assertThat(AttendanceOverviewService.percentage(0, 0)).isNull();
        assertThat(AttendanceOverviewService.percentage(5, 5)).isEqualByComparingTo("100.0");
    }

    private String percentages() { return "/api/v1/attendance/batches/" + batch + "/percentages"; }
    private String write(long sessionId) { return "/api/v1/sessions/" + sessionId + "/attendance"; }
    private LocalDate today() { return LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo"))); }

    private long session(String date) throws Exception {
        return body(call(post("/api/v1/sessions"), Map.of("batchId", batch, "sessionDate", date,
                "startTime", "09:00", "endTime", "13:00"), admin).andExpect(status().isCreated())).path("id").asLong();
    }

    private void assign(long lecturerId) throws Exception {
        call(post("/api/v1/batches/" + batch + "/lecturers"), Map.of("lecturerUserId", lecturerId,
                "assignmentStartDate", today().minusDays(1).toString(),
                "assignmentEndDate", today().plusDays(5).toString(), "status", "ACTIVE"), admin)
                .andExpect(status().isCreated());
    }

    private void submit(long sessionId, long actor) throws Exception {
        var sheet = body(call(get("/api/v1/sessions/" + sessionId + "/attendance-sheet"), null, actor).andExpect(status().isOk()));
        var summary = sheet.path("summary");
        call(post(write(sessionId) + "/submit"), Map.of("sessionVersion", sheet.path("session").path("version").asLong(),
                "expectedEligibleCount", summary.path("eligibleCount").asLong(),
                "expectedMarkedCount", summary.path("markedCount").asLong(),
                "expectedUnmarkedCount", summary.path("unmarkedCount").asLong(),
                "confirmUnmarkedAsAbsent", summary.path("unmarkedCount").asLong() > 0), actor)
                .andExpect(status().isOk());
    }

    private void correct(long sessionId, long enrollmentId, String status) throws Exception {
        long sessionVersion = db.queryForObject("select version from class_sessions where id=?", Long.class, sessionId);
        long recordVersion = db.queryForObject("select version from attendance where class_session_id=? and enrollment_id=?",
                Long.class, sessionId, enrollmentId);
        var request = new HashMap<String, Object>();
        request.put("sessionVersion", sessionVersion);
        request.put("recordVersion", recordVersion);
        request.put("status", status);
        call(put(write(sessionId) + "/" + enrollmentId), request, admin).andExpect(status().isOk());
    }

    private String statusOf(long enrollmentId, long sessionId) {
        return db.queryForObject("select status from attendance where enrollment_id=? and class_session_id=?",
                String.class, enrollmentId, sessionId);
    }

    private String issueCard(long enrollmentId) throws Exception {
        long studentId = db.queryForObject("select student_id from enrollments where id=?", Long.class, enrollmentId);
        call(post("/api/v1/students/" + studentId + "/card"), null, admin).andExpect(status().isOk());
        return cardTokens.unseal(cards.findByStudentId(studentId).orElseThrow());
    }

    private long enroll(String name, String nic, String date) throws Exception {
        long student = body(call(post("/api/v1/students"), Map.of("fullName", name, "nic", nic,
                "contactNumber", "0771234567", "address", "Colombo"), admin).andExpect(status().isCreated())).path("id").asLong();
        return body(call(post("/api/v1/enrollments"), Map.of("studentId", student, "batchId", batch,
                "enrollmentDate", date), admin).andExpect(status().isCreated())).path("id").asLong();
    }

    private static void assertRow(JsonNode row, long present, long late, long absent, long excused, String percentage) {
        assertThat(row.path("presentCount").asLong()).isEqualTo(present);
        assertThat(row.path("lateCount").asLong()).isEqualTo(late);
        assertThat(row.path("absentCount").asLong()).isEqualTo(absent);
        assertThat(row.path("excusedCount").asLong()).isEqualTo(excused);
        assertThat(row.path("attendancePercentage").decimalValue()).isEqualByComparingTo(percentage);
    }

    private static Map<String, JsonNode> byName(JsonNode rows) {
        var result = new HashMap<String, JsonNode>();
        rows.forEach(row -> result.put(row.path("studentName").asText(), row));
        return result;
    }

    private static JsonNode find(JsonNode rows, String field, long value) {
        var matches = new ArrayList<JsonNode>();
        rows.forEach(row -> { if (row.path(field).asLong() == value) matches.add(row); });
        assertThat(matches).hasSize(1);
        return matches.get(0);
    }

    private ResultActions call(MockHttpServletRequestBuilder request, Object body, long actor) throws Exception {
        request.with(jwt().jwt(j -> j.claim("userId", actor)));
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        return mvc.perform(request);
    }

    private JsonNode body(ResultActions result) throws Exception { return json.readTree(result.andReturn().getResponse().getContentAsString()); }
}
