package com.jagan.repository;

import com.jagan.entity.ManualPriceLock;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ManualPriceLockRepository extends JpaRepository<ManualPriceLock, Long> {
    Optional<ManualPriceLock> findByBusIdAndJourneyDate(Long busId, LocalDate journeyDate);
    Optional<ManualPriceLock> findByBusIdAndJourneyDateAndActiveTrue(Long busId, LocalDate journeyDate);
    List<ManualPriceLock> findByActiveTrueOrderByJourneyDateAscBusCodeAsc();
}
