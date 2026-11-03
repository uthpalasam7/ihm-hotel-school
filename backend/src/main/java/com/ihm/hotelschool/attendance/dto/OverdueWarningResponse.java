package com.ihm.hotelschool.attendance.dto;

import java.math.BigDecimal;

public record OverdueWarningResponse(BigDecimal totalAmount, String currencyCode) {}
