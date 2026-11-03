package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.*;
import com.ihm.hotelschool.common.security.ActiveBranchContextService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@RestController
@RequestMapping("/api/v1/sessions/{sessionId}/attendance")
class AttendanceWriteController {
    private final AttendanceWriteService service;
    private final ActiveBranchContextService branches;

    AttendanceWriteController(AttendanceWriteService service, ActiveBranchContextService branches) {
        this.service = service; this.branches = branches;
    }

    @PutMapping
    AttendanceSaveResponse saveDraft(@PathVariable Long sessionId, @Valid @RequestBody AttendanceSaveRequest body,
            Authentication auth, HttpServletRequest request) {
        return service.saveDraft(sessionId, body, branches.activeBranchId(request, auth), auth);
    }

    @PostMapping("/mark-all-present")
    MarkAllPresentResponse markAllPresent(@PathVariable Long sessionId,
            Authentication auth, HttpServletRequest request) {
        return service.markAllPresent(sessionId, branches.activeBranchId(request, auth), auth);
    }

    @PostMapping("/scans")
    ResponseEntity<AttendanceScanResponse> scan(@PathVariable Long sessionId,
            @Valid @RequestBody AttendanceScanRequest body, Authentication auth, HttpServletRequest request) {
        var result = service.scan(sessionId, body, branches.activeBranchId(request, auth), auth);
        return ResponseEntity.status(result.result() == AttendanceScanResponse.Result.SAVED
                ? HttpStatus.CREATED : HttpStatus.OK).body(result);
    }

    @PostMapping("/submit")
    AttendanceSummaryResponse submit(@PathVariable Long sessionId, @Valid @RequestBody AttendanceSubmitRequest body,
            Authentication auth, HttpServletRequest request) {
        return service.submit(sessionId, body, branches.activeBranchId(request, auth), auth, request);
    }

    @PutMapping("/{enrollmentId}")
    AttendanceRecordResponse correct(@PathVariable Long sessionId, @PathVariable Long enrollmentId,
            @Valid @RequestBody AttendanceCorrectionRequest body, Authentication auth, HttpServletRequest request) {
        return service.correct(sessionId, enrollmentId, body, branches.activeBranchId(request, auth), auth, request);
    }
}
