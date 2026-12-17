package com.jagan.repository;

import com.jagan.entity.PricingHistoryLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PricingHistoryLogRepository extends JpaRepository<PricingHistoryLog, Long> {
    List<PricingHistoryLog> findByBusId(Long busId);
    List<PricingHistoryLog> findTop200ByOrderByPricingTimestampDescIdDesc();
    List<PricingHistoryLog> findTop1ByBusIdAndTravelDateOrderByPricingTimestampDescIdDesc(Long busId, String travelDate);
}
