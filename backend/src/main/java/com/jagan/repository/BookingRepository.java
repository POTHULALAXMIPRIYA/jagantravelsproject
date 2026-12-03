package com.jagan.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.jagan.entity.Booking;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    List<Booking> findByUserId(Long userId);

    @Query(value =
            "SELECT boarding_point FROM bookings " +
            "WHERE user_id = ?1 AND from_city = ?2 AND to_city = ?3 AND status IN ('CONFIRMED', 'COMPLETED') " +
            "GROUP BY boarding_point " +
            "ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 1",
            nativeQuery = true)
    String getPreferredBoardingPoint(Long userId, String fromCity, String toCity);

    @Query(value =
            "SELECT dropping_point FROM bookings " +
            "WHERE user_id = ?1 AND from_city = ?2 AND to_city = ?3 AND status IN ('CONFIRMED', 'COMPLETED') " +
            "GROUP BY dropping_point " +
            "ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 1",
            nativeQuery = true)
    String getPreferredDroppingPoint(Long userId, String fromCity, String toCity);

    @Query(value =
            "SELECT boarding_point FROM bookings " +
            "WHERE user_id = ?1 AND status IN ('CONFIRMED', 'COMPLETED') " +
            "GROUP BY boarding_point " +
            "ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 1",
            nativeQuery = true)
    String getPreferredBoardingPoint(Long userId);

    @Query(value =
            "SELECT dropping_point FROM bookings " +
            "WHERE user_id = ?1 AND status IN ('CONFIRMED', 'COMPLETED') " +
            "GROUP BY dropping_point " +
            "ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 1",
            nativeQuery = true)
    String getPreferredDroppingPoint(Long userId);

    @Query(value =
            "SELECT city, COUNT(*) AS trips FROM (" +
            "SELECT from_city AS city FROM bookings WHERE user_id = ?1 " +
            "UNION ALL " +
            "SELECT to_city AS city FROM bookings WHERE user_id = ?1 " +
            ") cities " +
            "WHERE city IS NOT NULL " +
            "AND TRIM(city) <> '' " +
            "GROUP BY city " +
            "ORDER BY trips DESC",
            nativeQuery = true)
    List<Object[]> getMostVisitedCities(Long userId);

    // Returns booked seat numbers for a specific bus on a specific journey date
    @Query(value =
            "SELECT seat_number FROM bookings " +
            "WHERE bus_id = ?1 AND journey_date = ?2 " +
            "AND status = 'CONFIRMED'",
            nativeQuery = true)
    List<String> findBookedSeatsByBusIdAndDate(Long busId, String journeyDate);

    // Count confirmed bookings for a specific journey date
    @Query(value =
            "SELECT COUNT(*) FROM bookings " +
            "WHERE journey_date = ?1 " +
            "AND status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled')",
            nativeQuery = true)
    long countConfirmedBookingsByDate(String journeyDate);

    // Sum fare revenue for confirmed bookings on a specific journey date
    @Query(value =
            "SELECT COALESCE(SUM(fare), 0) FROM bookings " +
            "WHERE journey_date = ?1 " +
            "AND status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled')",
            nativeQuery = true)
    double sumRevenueByDate(String journeyDate);

    // Count distinct passengers (seats) for a specific journey date
    @Query(value =
            "SELECT COUNT(*) FROM bookings " +
            "WHERE journey_date = ?1 " +
            "AND status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled')",
            nativeQuery = true)
    long countPassengersByDate(String journeyDate);

    List<Booking> findByJourneyDate(String journeyDate);

    List<Booking> findByJourneyDateAndStatusNotIn(String journeyDate, List<String> statuses);

    @Query(value = "SELECT COUNT(*) FROM bookings", nativeQuery = true)
    long countTotalBookings();

    @Query(value = "SELECT COUNT(*) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED')", nativeQuery = true)
    long countConfirmedBookings();

    @Query(value = "SELECT COALESCE(SUM(fare), 0) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED')", nativeQuery = true)
    double sumTotalRevenue();

    @Query(value = "SELECT COUNT(DISTINCT user_id) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED')", nativeQuery = true)
    long countTotalPassengers();

    @Query(value = "SELECT COUNT(*) FROM bookings WHERE status IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED')", nativeQuery = true)
    long countCancelledBookings();

    @Query(value = "SELECT CONCAT(from_city, ' - ', to_city) AS route, COUNT(*) AS bookings, SUM(fare) AS revenue FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND from_city IS NOT NULL AND to_city IS NOT NULL AND TRIM(from_city) != '' AND TRIM(to_city) != '' GROUP BY from_city, to_city", nativeQuery = true)
    List<Object[]> getRouteBookingsAndRevenue();

    @Query(value = "SELECT CONCAT(from_city, ' - ', to_city) AS route, COALESCE(SUM(CHAR_LENGTH(seat_number) - CHAR_LENGTH(REPLACE(seat_number, ',', '')) + 1), 0) AS passengers FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND seat_number IS NOT NULL AND TRIM(seat_number) != '' AND from_city IS NOT NULL AND to_city IS NOT NULL AND TRIM(from_city) != '' AND TRIM(to_city) != '' GROUP BY from_city, to_city", nativeQuery = true)
    List<Object[]> getRoutePassengers();

    @Query(value = "SELECT COUNT(DISTINCT user_id) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND journey_date ~ '^\\d{4}-\\d{2}-\\d{2}$' AND TO_DATE(journey_date, 'YYYY-MM-DD') >= TO_DATE(?1, 'YYYY-MM-DD') AND TO_DATE(journey_date, 'YYYY-MM-DD') <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countPassengersBetweenDates(String startDate, String endDate);

    @Query(value = "SELECT COALESCE(SUM(fare), 0) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND journey_date ~ '^\\d{4}-\\d{2}-\\d{2}$' AND TO_DATE(journey_date, 'YYYY-MM-DD') >= TO_DATE(?1, 'YYYY-MM-DD') AND TO_DATE(journey_date, 'YYYY-MM-DD') <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    double sumRevenueBetweenDates(String startDate, String endDate);

    @Query(value = "SELECT journey_date, COUNT(*), SUM(fare) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') GROUP BY journey_date", nativeQuery = true)
    List<Object[]> getDailyBookingAndRevenueStats();

    @Query(value = "SELECT COUNT(*) FROM bookings WHERE status NOT IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND journey_date ~ '^\\d{4}-\\d{2}-\\d{2}$' AND TO_DATE(journey_date, 'YYYY-MM-DD') >= TO_DATE(?1, 'YYYY-MM-DD') AND TO_DATE(journey_date, 'YYYY-MM-DD') <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countConfirmedBookingsBetweenDates(String startDate, String endDate);

    @Query(value = "SELECT COUNT(*) FROM bookings WHERE status IN ('CANCELLED', 'TRIP_CANCELLED', 'AdminCancelled', 'REFUNDED') AND journey_date ~ '^\\d{4}-\\d{2}-\\d{2}$' AND TO_DATE(journey_date, 'YYYY-MM-DD') >= TO_DATE(?1, 'YYYY-MM-DD') AND TO_DATE(journey_date, 'YYYY-MM-DD') <= TO_DATE(?2, 'YYYY-MM-DD')", nativeQuery = true)
    long countCancelledBookingsBetweenDates(String startDate, String endDate);
}