package com.ihm.hotelschool.attendance;

import com.ihm.hotelschool.attendance.dto.OverdueWarningResponse;
import com.ihm.hotelschool.enrollment.Enrollment;
import com.ihm.hotelschool.finance.StudentChargeRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AttendanceOverdueService {
    private final StudentChargeRepository charges;
    private final Clock clock;
    private final ZoneId zone;

    public AttendanceOverdueService(StudentChargeRepository charges, Clock clock,
            @Value("${app.timezone:Asia/Colombo}") String timezone) {
        this.charges = charges;
        this.clock = clock;
        this.zone = ZoneId.of(timezone);
    }

    public Map<Long, OverdueWarningResponse> forEnrollments(List<Enrollment> enrollments) {
        if (enrollments.isEmpty()) return Map.of();
        var byId = enrollments.stream().collect(Collectors.toMap(Enrollment::getId, Function.identity()));
        return charges.overdueTotals(List.copyOf(byId.keySet()), LocalDate.now(clock.withZone(zone)))
                .stream().collect(Collectors.toMap(StudentChargeRepository.OverdueTotal::getEnrollmentId,
                        row -> new OverdueWarningResponse(row.getTotalAmount(),
                                byId.get(row.getEnrollmentId()).getCurrencyCode())));
    }
}
