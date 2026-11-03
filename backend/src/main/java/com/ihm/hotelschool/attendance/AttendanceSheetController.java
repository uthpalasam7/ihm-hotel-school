package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.AttendanceSheetResponse;
import com.ihm.hotelschool.common.security.ActiveBranchContextService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sessions/{sessionId}/attendance-sheet")
class AttendanceSheetController {
    private final AttendanceSheetService service;
    private final ActiveBranchContextService branches;

    AttendanceSheetController(AttendanceSheetService service, ActiveBranchContextService branches) {
        this.service = service; this.branches = branches;
    }

    @GetMapping
    AttendanceSheetResponse sheet(@PathVariable Long sessionId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, @RequestParam(required = false) String search,
            Authentication auth, HttpServletRequest request) {
        branches.activeBranchId(request, auth);
        return service.sheet(sessionId, page, size, search, auth);
    }

    @GetMapping("/enrollments/{enrollmentId}/photo")
    ResponseEntity<Resource> photo(@PathVariable Long sessionId, @PathVariable Long enrollmentId,
            Authentication auth, HttpServletRequest request) {
        branches.activeBranchId(request, auth);
        var photo = service.photo(sessionId, enrollmentId, auth);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.mediaType()))
                .contentLength(photo.content().length)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename("student-thumbnail." + photo.extension()).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(new ByteArrayResource(photo.content()));
    }
}
