package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.AttendanceRecordRowResponse;
import com.ihm.hotelschool.attendance.dto.BatchAttendancePercentagesResponse;
import com.ihm.hotelschool.attendance.dto.IncompleteSessionResponse;
import com.ihm.hotelschool.common.security.ActiveBranchContextService;
import com.ihm.hotelschool.common.web.PageResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/attendance")
class AttendanceOverviewController {
    private final AttendanceOverviewService service;
    private final ActiveBranchContextService branches;

    AttendanceOverviewController(AttendanceOverviewService service, ActiveBranchContextService branches) {
        this.service = service;
        this.branches = branches;
    }

    @GetMapping("/batches/{batchId}/percentages")
    BatchAttendancePercentagesResponse percentages(@PathVariable Long batchId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @RequestParam(required = false) String search, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, Authentication auth, HttpServletRequest request) {
        branches.activeBranchId(request, auth);
        return service.percentages(batchId, dateFrom, dateTo, search, page, size, auth);
    }

    @GetMapping("/records")
    PageResponse<AttendanceRecordRowResponse> records(@RequestParam(required = false) Long branchId,
            @RequestParam(required = false) Long batchId, @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @RequestParam(required = false) String search, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, Authentication auth, HttpServletRequest request) {
        Long activeBranch = branches.activeBranchId(request, auth).orElse(null);
        return service.records(branchId == null ? activeBranch : branchId, batchId, status, dateFrom, dateTo,
                search, page, size, auth);
    }

    @GetMapping("/incomplete-sessions")
    PageResponse<IncompleteSessionResponse> incompleteSessions(@RequestParam(required = false) Long branchId,
            @RequestParam(required = false) Long batchId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            Authentication auth, HttpServletRequest request) {
        Long activeBranch = branches.activeBranchId(request, auth).orElse(null);
        return service.incompleteSessions(branchId == null ? activeBranch : branchId, batchId, dateFrom, dateTo,
                page, size, auth);
    }
}
