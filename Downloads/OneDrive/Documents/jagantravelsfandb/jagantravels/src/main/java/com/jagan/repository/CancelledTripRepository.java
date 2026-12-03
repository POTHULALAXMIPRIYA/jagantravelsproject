package com.jagan.repository;

import com.jagan.entity.CancelledTrip;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface CancelledTripRepository extends JpaRepository<CancelledTrip, Long> {
    Optional<CancelledTrip> findByBusIdAndJourneyDate(Long busId, String journeyDate);
}
