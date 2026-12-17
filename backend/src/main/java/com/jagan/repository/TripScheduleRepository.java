package com.jagan.repository;

import com.jagan.entity.TripSchedule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface TripScheduleRepository extends JpaRepository<TripSchedule, Long> {
    Optional<TripSchedule> findByBusIdAndJourneyDate(Long busId, LocalDate journeyDate);
    List<TripSchedule> findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(LocalDate journeyDate);
    List<TripSchedule> findBySourceCityIgnoreCaseAndDestinationCityIgnoreCaseAndJourneyDate(
            String sourceCity, String destinationCity, LocalDate journeyDate);
    List<TripSchedule> findByJourneyDateBetween(LocalDate startDate, LocalDate endDate);
    List<TripSchedule> findByBusId(Long busId);
}
