package com.jagan.service;

import com.jagan.entity.DailyAnalytics;
import com.jagan.entity.Booking;
import com.jagan.entity.Bus;
import com.jagan.entity.BookingIntent;
import com.jagan.entity.FailedBooking;
import com.jagan.repository.DailyAnalyticsRepository;
import com.jagan.repository.BookingRepository;
import com.jagan.repository.BusRepository;
import com.jagan.repository.BookingIntentRepository;
import com.jagan.repository.FailedBookingRepository;
import com.jagan.dto.FestivalResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class DailyAggregationService {

    @Autowired
    private DailyAnalyticsRepository dailyAnalyticsRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

    @Autowired
    private FailedBookingRepository failedBookingRepository;

    @Autowired
    private FestivalService festivalService;

    public void aggregateRouteData(LocalDate date) {
        Set<String> activeRoutes = new HashSet<>();

        // From Booking Intents
        try {
            bookingIntentRepository.findAll().stream()
                .filter(i -> date.equals(i.getJourneyDate()) && i.getSource() != null && i.getDestination() != null)
                .forEach(i -> activeRoutes.add(i.getSource().trim() + "-" + i.getDestination().trim()));
        } catch (Exception e) {}

        // From Bookings
        try {
            bookingRepository.findAll().stream()
                .filter(b -> parseLocalDate(b.getJourneyDate()).equals(date) && b.getFromCity() != null && b.getToCity() != null)
                .forEach(b -> activeRoutes.add(b.getFromCity().trim() + "-" + b.getToCity().trim()));
        } catch (Exception e) {}

        // From Failed Bookings
        try {
            failedBookingRepository.findAll().stream()
                .filter(fb -> date.equals(fb.getJourneyDate()) && fb.getSource() != null && fb.getDestination() != null)
                .forEach(fb -> activeRoutes.add(fb.getSource().trim() + "-" + fb.getDestination().trim()));
        } catch (Exception e) {}

        for (String rStr : activeRoutes) {
            String[] parts = rStr.split("-");
            if (parts.length != 2) continue;
            String source = parts[0].trim();
            String destination = parts[1].trim();
            String routeLabel = source + " - " + destination;

            aggregateForRouteAndDate(source, destination, routeLabel, date);
        }
    }

    private void aggregateForRouteAndDate(String source, String destination, String routeLabel, LocalDate date) {
        // 1. Booking intents
        List<BookingIntent> routeIntents = bookingIntentRepository.findAll().stream()
                .filter(i -> source.equalsIgnoreCase(i.getSource())
                        && destination.equalsIgnoreCase(i.getDestination())
                        && date.equals(i.getJourneyDate()))
                .collect(Collectors.toList());

        long intentsCount = routeIntents.size();

        // 2. Successful Bookings (Must match an intent linked by bookingIntentId)
        List<Booking> routeBookings = bookingRepository.findAll().stream()
                .filter(b -> source.equalsIgnoreCase(b.getFromCity())
                        && destination.equalsIgnoreCase(b.getToCity())
                        && parseLocalDate(b.getJourneyDate()).equals(date)
                        && b.getBookingIntentId() != null)
                .collect(Collectors.toList());

        long successful = routeBookings.size();

        // 3. Abandoned Bookings (BookingIntent in ABANDONED status)
        long abandoned = routeIntents.stream()
                .filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.ABANDONED)
                .count();

        // 4. Cancelled tickets (from failed_booking records!)
        long cancelled = failedBookingRepository.findAll().stream()
                .filter(fb -> source.equalsIgnoreCase(fb.getSource())
                        && destination.equalsIgnoreCase(fb.getDestination())
                        && date.equals(fb.getJourneyDate()))
                .count();

        // 5. Scheduled Buses & Seats
        List<Bus> scheduledBuses = busRepository.findAll().stream()
                .filter(b -> source.equalsIgnoreCase(b.getSource()) && destination.equalsIgnoreCase(b.getDestination()))
                .collect(Collectors.toList());

        int totalSeats = scheduledBuses.stream().mapToInt(Bus::getTotalSeats).sum();
        if (totalSeats == 0) totalSeats = 100;

        int bookingCount = routeBookings.size();
        int totalPassengers = 0;
        int seatsBooked = 0;
        for (Booking b : routeBookings) {
            int passengers = 0;
            if (b.getSeatNumber() != null && !b.getSeatNumber().trim().isEmpty()) {
                String[] seatsArray = b.getSeatNumber().split(",");
                for (String s : seatsArray) {
                    if (s != null && !s.trim().isEmpty() && !s.trim().equalsIgnoreCase("null")) {
                        passengers++;
                    }
                }
            }
            totalPassengers += passengers;
            seatsBooked += passengers;
        }

        double occupancy = ((double) seatsBooked / totalSeats) * 100.0;
        occupancy = Math.min(100.0, Math.max(0.0, occupancy));

        double revenue = routeBookings.stream().mapToDouble(Booking::getFare).sum();
        double avgFare = totalPassengers > 0 ? (revenue / totalPassengers) : 0.0;

        // Peak booking hour
        int peakHour = 20;
        if (!routeIntents.isEmpty()) {
            try {
                Map<Integer, Long> hourCounts = routeIntents.stream()
                        .filter(i -> i.getSearchTimestamp() != null)
                        .collect(Collectors.groupingBy(i -> i.getSearchTimestamp().getHour(), Collectors.counting()));
                if (!hourCounts.isEmpty()) {
                    peakHour = hourCounts.entrySet().stream()
                            .max(Map.Entry.comparingByValue())
                            .get().getKey();
                }
            } catch (Exception e) {}
        }

        java.time.DayOfWeek day = date.getDayOfWeek();
        boolean weekend = day == java.time.DayOfWeek.FRIDAY || day == java.time.DayOfWeek.SATURDAY || day == java.time.DayOfWeek.SUNDAY;
        
        boolean festival = false;
        try {
            FestivalResponse fest = festivalService.getFestivalDetails(source, destination, date);
            if (fest != null && fest.isFestivalAvailable()) {
                festival = true;
            }
        } catch (Exception e) {}

        // KPIs
        long bookedIntentsCount = routeIntents.stream()
                .filter(i -> Boolean.TRUE.equals(i.getBookingCompleted()) || i.getStatus() == com.jagan.entity.IntentStatus.BOOKED)
                .count();

        // Payment timeouts (from PAYMENT_TIMEOUT records in booking_intent)
        long paymentTimeouts = routeIntents.stream()
                .filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.PAYMENT_TIMEOUT)
                .count();

        // Save daily analytics
        DailyAnalytics da = dailyAnalyticsRepository.findByRouteAndDate(routeLabel, date)
                .orElse(new DailyAnalytics());
        da.setRoute(routeLabel);
        da.setDate(date);
        da.setTotalBookingIntents((int) intentsCount);
        da.setSuccessfulBookings((int) bookedIntentsCount);
        da.setFailedBookings((int) paymentTimeouts); // Payment timeouts
        da.setCancelledBookings((int) cancelled);    // Cancelled tickets
        da.setAbandonedBookings((int) abandoned);    // Abandoned journeys
        da.setTotalPassengers(totalPassengers);
        da.setSeatsBooked(seatsBooked);
        da.setTotalSeatsAvailable(totalSeats);
        da.setOccupancyPercentage(Math.round(occupancy * 10.0) / 10.0);
        da.setRevenue(revenue);
        da.setAverageFare(Math.round(avgFare * 10.0) / 10.0);
        da.setPeakBookingHour(peakHour);
        da.setWeekendFlag(weekend);
        da.setFestivalFlag(festival);
        da.setAvailableBusCount(scheduledBuses.size());

        double conversion = intentsCount == 0 ? 0.0 : ((double) bookedIntentsCount / intentsCount) * 100.0;
        conversion = Math.min(100.0, Math.max(0.0, conversion));
        da.setConversionRate(Math.round(conversion * 10.0) / 10.0);
        da.setSearchCount((int) intentsCount);
        da.setBookingCount(bookingCount);
        
        double perBus = scheduledBuses.isEmpty() ? 0.0 : (double) successful / scheduledBuses.size();
        da.setBookingsPerBus(Math.round(perBus * 10.0) / 10.0);

        System.out.println("Before DailyAnalytics save");
        dailyAnalyticsRepository.save(da);
        System.out.println("After DailyAnalytics save");
    }

    private LocalDate parseLocalDate(String dateStr) {
        try {
            if (dateStr.contains("-")) {
                String[] parts = dateStr.split("-");
                if (parts[0].length() == 4) {
                    return LocalDate.parse(dateStr);
                } else {
                    return LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
                }
            }
            return LocalDate.parse(dateStr);
        } catch (Exception e) {
            return LocalDate.now();
        }
    }

    public void backfillHistory(int days) {
        System.out.println("Automatic history backfill disabled.");
    }
}
