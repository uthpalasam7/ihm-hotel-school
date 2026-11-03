package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.attendance.AttendanceStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;

public record AttendanceCorrectionRequest(@NotNull @PositiveOrZero Long sessionVersion,
        @PositiveOrZero Long recordVersion, @NotNull AttendanceStatus status,
        LocalTime checkInTime, Integer lateMinutes, @Size(max = 2000) String remarks,
        @Size(max = 2000) String reason) {}
