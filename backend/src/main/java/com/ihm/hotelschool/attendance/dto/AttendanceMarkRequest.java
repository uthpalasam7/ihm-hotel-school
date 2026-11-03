package com.ihm.hotelschool.attendance.dto;

import com.ihm.hotelschool.attendance.AttendanceStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;

public record AttendanceMarkRequest(@NotNull @Positive Long enrollmentId,
        @NotNull AttendanceStatus status, LocalTime checkInTime, Integer lateMinutes,
        @Size(max = 2000) String remarks) {}
