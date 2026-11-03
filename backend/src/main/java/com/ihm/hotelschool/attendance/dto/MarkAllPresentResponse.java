package com.ihm.hotelschool.attendance.dto;

public record MarkAllPresentResponse(int createdCount, int skippedExistingCount, int skippedIneligibleCount) {}
