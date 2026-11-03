package com.ihm.hotelschool.finance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface StudentChargeRepository extends JpaRepository<StudentCharge, Long> {
    Page<StudentCharge> findByEnrollmentId(Long enrollmentId, Pageable pageable);

    interface OverdueTotal {
        Long getEnrollmentId();
        BigDecimal getTotalAmount();
    }

    @Query("""
            select c.enrollment.id as enrollmentId, sum(c.finalPayableAmount) as totalAmount
            from StudentCharge c
            where c.enrollment.id in :enrollmentIds and c.dueDate < :today
              and c.finalPayableAmount > 0
              and c.status not in ('PAID', 'WAIVED', 'CANCELLED')
            group by c.enrollment.id
            """)
    List<OverdueTotal> overdueTotals(List<Long> enrollmentIds, LocalDate today);
}
