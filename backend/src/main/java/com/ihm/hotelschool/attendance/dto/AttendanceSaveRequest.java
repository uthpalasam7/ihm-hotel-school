package com.ihm.hotelschool.attendance.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record AttendanceSaveRequest(@NotEmpty @Size(max = 500) List<@Valid AttendanceMarkRequest> records) {}
