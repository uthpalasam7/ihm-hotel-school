package com.ihm.hotelschool.attendance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record AttendanceScanRequest(
        @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}", message = "QR token is invalid") String token,
        @NotNull CaptureMethod captureMethod) {
    public enum CaptureMethod { CAMERA, USB_SCANNER }
}
