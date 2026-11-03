package com.ihm.hotelschool.attendance.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record AttendanceSubmitRequest(@NotNull @PositiveOrZero Long sessionVersion,
        @NotNull @PositiveOrZero Long expectedEligibleCount,
        @NotNull @PositiveOrZero Long expectedMarkedCount,
        @NotNull @PositiveOrZero Long expectedUnmarkedCount,
        boolean confirmUnmarkedAsAbsent) {}
