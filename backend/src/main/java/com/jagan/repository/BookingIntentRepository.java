package com.jagan.repository;

import com.jagan.entity.BookingIntent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface BookingIntentRepository extends JpaRepository<BookingIntent, Long> {
    List<BookingIntent> findBySourceIgnoreCaseAndDestinationIgnoreCase(String source, String destination);
    List<BookingIntent> findByJourneyDate(LocalDate date);
    List<BookingIntent> findByJourneyDateBetween(LocalDate start, LocalDate end);
    List<BookingIntent> findByJourneyDateBetweenAndStatusIn(LocalDate start, LocalDate end, List<com.jagan.entity.IntentStatus> statuses);

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent", nativeQuery = true)
    long countTotalBookingIntents();

    @org.springframework.data.jpa.repository.Query(value = "SELECT CONCAT(source, ' - ', destination) AS route, COUNT(*) AS searches FROM booking_intent WHERE source IS NOT NULL AND destination IS NOT NULL AND TRIM(source) != '' AND TRIM(destination) != '' GROUP BY source, destination", nativeQuery = true)
    List<Object[]> getRouteSearches();

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE search_timestamp >= ?1", nativeQuery = true)
    long countSearchesAfter(java.time.LocalDateTime timestamp);

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE status = 'ABANDONED'", nativeQuery = true)
    long countAbandonedBookingIntents();


    @org.springframework.data.jpa.repository.Query(value = "SELECT DATE(search_timestamp) AS sdate, COUNT(*) FROM booking_intent GROUP BY sdate", nativeQuery = true)
    List<Object[]> getDailySearchStats();

    @org.springframework.data.jpa.repository.Query(value = "SELECT HOUR(search_timestamp) AS hr, COUNT(*) FROM booking_intent GROUP BY hr", nativeQuery = true)
    List<Object[]> getSearchHoursDistribution();

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE DATE(search_timestamp) >= STR_TO_DATE(?1, '%Y-%m-%d') AND DATE(search_timestamp) <= STR_TO_DATE(?2, '%Y-%m-%d')", nativeQuery = true)
    long countBookingIntentsBetweenDates(String startDate, String endDate);

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE status = 'ABANDONED' AND DATE(search_timestamp) >= STR_TO_DATE(?1, '%Y-%m-%d') AND DATE(search_timestamp) <= STR_TO_DATE(?2, '%Y-%m-%d')", nativeQuery = true)
    long countAbandonedBookingIntentsBetweenDates(String startDate, String endDate);
}
