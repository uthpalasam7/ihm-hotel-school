package com.ihm.hotelschool.attendance.dto;

import java.time.LocalDate;
import java.time.LocalTime;

/** A held (today or earlier), attendance-eligible session whose sheet has not been submitted. */
public record IncompleteSessionResponse(Long sessionId, LocalDate sessionDate, LocalTime startTime,
        LocalTime endTime, Long batchId, String batchNumber, String courseName, Long lecturerId,
        String lecturerName, String topic, long eligibleCount, long markedCount, long unmarkedCount) {}
