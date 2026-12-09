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


    @org.springframework.data.jpa.repository.Query(value = "SELECT CAST(search_timestamp AS DATE) AS sdate, COUNT(*) FROM booking_intent GROUP BY sdate", nativeQuery = true)
    List<Object[]> getDailySearchStats();

    @org.springframework.data.jpa.repository.Query(value = "SELECT CAST(EXTRACT(HOUR FROM search_timestamp) AS INTEGER) AS hr, COUNT(*) FROM booking_intent GROUP BY hr", nativeQuery = true)
    List<Object[]> getSearchHoursDistribution();

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE CAST(search_timestamp AS DATE) >= TO_DATE(?1, 'YYYY-MM-DD') AND CAST(search_timestamp AS DATE) <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countBookingIntentsBetweenDates(String startDate, String endDate);

    @org.springframework.data.jpa.repository.Query(value = "SELECT COUNT(*) FROM booking_intent WHERE status = 'ABANDONED' AND CAST(search_timestamp AS DATE) >= TO_DATE(?1, 'YYYY-MM-DD') AND CAST(search_timestamp AS DATE) <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countAbandonedBookingIntentsBetweenDates(String startDate, String endDate);

}
