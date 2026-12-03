package com.jagan.repository;

import com.jagan.entity.FailedBooking;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface FailedBookingRepository extends JpaRepository<FailedBooking, Long> {
    List<FailedBooking> findByJourneyDate(LocalDate date);
    List<FailedBooking> findByJourneyDateBetween(LocalDate start, LocalDate end);

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM failed_booking", nativeQuery = true)
    long countTotalFailedBookings();

    @org.springframework.data.jpa.repository.Query(value = "SELECT CONCAT(source, ' - ', destination) AS route, COUNT(*) AS failed FROM failed_booking WHERE source IS NOT NULL AND destination IS NOT NULL AND TRIM(source) != '' AND TRIM(destination) != '' GROUP BY source, destination", nativeQuery = true)
    List<Object[]> getRouteFailedBookings();

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM failed_booking WHERE CAST(timestamp AS DATE) >= TO_DATE(?1, 'YYYY-MM-DD') AND CAST(timestamp AS DATE) <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countFailedBookingsBetweenDates(String startDate, String endDate);
}
