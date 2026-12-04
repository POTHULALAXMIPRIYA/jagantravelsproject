package com.jagan.repository;

import com.jagan.entity.DriverAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DriverAssignmentRepository extends JpaRepository<DriverAssignment, Long> {
    List<DriverAssignment> findByJourneyDateOrderByJourneyDateAscDepartureTimeAsc(LocalDate journeyDate);
    List<DriverAssignment> findAllByOrderByJourneyDateDescDepartureTimeAsc();
    List<DriverAssignment> findByDriverIdAndJourneyDate(Long driverId, LocalDate journeyDate);
    Optional<DriverAssignment> findByBusIdAndJourneyDate(Long busId, LocalDate journeyDate);
    void deleteByDriverId(Long driverId);
    void deleteByBusId(Long busId);
}
