package com.jagan.service;

import com.jagan.entity.*;
import com.jagan.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.Optional;
import java.util.List;

@Service
public class BookingService {

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

    @Autowired
    private FailedBookingRepository failedBookingRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MailService mailService;

    @Autowired
    private DailyAggregationService dailyAggregationService;

    @Autowired
    private PredictionScheduler predictionScheduler;

    @Autowired
    private FleetService fleetService;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    private LocalDate parseDate(String travelDate) {
        try {
            if (travelDate.contains("-")) {
                String[] parts = travelDate.split("-");
                if (parts[0].length() == 4) {
                    return LocalDate.parse(travelDate);
                } else {
                    return LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
                }
            }
            return LocalDate.parse(travelDate);
        } catch (Exception e) {
            return LocalDate.now();
        }
    }

    @Transactional
    public BookingIntent saveOrUpdateIntent(BookingIntent request) {
        if (request.getSource() == null || request.getDestination() == null 
                || request.getSource().equalsIgnoreCase(request.getDestination())
                || request.getJourneyDate() == null) {
            System.out.println("Invalid search/intent request ignored (Source = Destination or missing data).");
            return null;
        }

        // Discard/abandon other active searches for the same user if they changed parameters
        try {
            bookingIntentRepository.findAll().stream()
                .filter(i -> i.getUserId() != null && i.getUserId().equals(request.getUserId())
                        && i.getStatus() != IntentStatus.BOOKED
                        && i.getStatus() != IntentStatus.EXPIRED
                        && i.getStatus() != IntentStatus.ABANDONED
                        && (!i.getSource().equalsIgnoreCase(request.getSource())
                            || !i.getDestination().equalsIgnoreCase(request.getDestination())
                            || !i.getJourneyDate().equals(request.getJourneyDate())))
                .forEach(i -> {
                    i.setStatus(IntentStatus.ABANDONED);
                    i.setConfidenceScore(0.00);
                    bookingIntentRepository.save(i);
                    System.out.println("Marked historical uncompleted intent ID: " + i.getId() + " as ABANDONED due to search changes.");
                });
        } catch (Exception e) {
            System.err.println("Error marking previous intents as ABANDONED: " + e.getMessage());
        }

        // 10 minutes duplicate prevention window
        LocalDateTime threshold = LocalDateTime.now().minusMinutes(10);
        
        Optional<BookingIntent> existing = bookingIntentRepository.findAll().stream()
                .filter(i -> i.getUserId() != null && i.getUserId().equals(request.getUserId())
                        && i.getSource().equalsIgnoreCase(request.getSource())
                        && i.getDestination().equalsIgnoreCase(request.getDestination())
                        && i.getJourneyDate().equals(request.getJourneyDate())
                        && i.getSearchTimestamp().isAfter(threshold)
                        && i.getStatus() != IntentStatus.BOOKED
                        && i.getStatus() != IntentStatus.EXPIRED
                        && i.getStatus() != IntentStatus.ABANDONED)
                .findFirst();

        BookingIntent intent;
        if (existing.isPresent()) {
            intent = existing.get();
            System.out.println("Updating existing BookingIntent ID: " + intent.getId() + " to status " + request.getStatus());
        } else {
            intent = new BookingIntent();
            intent.setUserId(request.getUserId());
            intent.setSource(request.getSource());
            intent.setDestination(request.getDestination());
            intent.setJourneyDate(request.getJourneyDate());
            System.out.println("Creating new BookingIntent for status " + request.getStatus());
        }

        intent.setSearchTimestamp(LocalDateTime.now());
        intent.setStatus(request.getStatus());
        intent.setAvailableBusCount(request.getAvailableBusCount() != null ? request.getAvailableBusCount() : 1);
        intent.setPassengerCount(request.getPassengerCount() != null ? request.getPassengerCount() : 1);
        intent.setBusType(request.getBusType() != null ? request.getBusType() : "ALL");
        intent.setBookingCompleted(false);

        // Assign confidence scores
        if (request.getStatus() == IntentStatus.SEARCHED) {
            intent.setConfidenceScore(0.20);
        } else if (request.getStatus() == IntentStatus.VIEWED_BUS) {
            intent.setConfidenceScore(0.50);
            intent.setSelectedBusId(request.getSelectedBusId());
        } else if (request.getStatus() == IntentStatus.SEAT_SELECTED) {
            intent.setConfidenceScore(0.80);
            intent.setSelectedBusId(request.getSelectedBusId());
        } else if (request.getStatus() == IntentStatus.BOOKED) {
            intent.setConfidenceScore(1.00);
            intent.setBookingCompleted(true);
        } else {
            intent.setConfidenceScore(0.00);
        }

        return bookingIntentRepository.save(intent);
    }

    @Transactional
    public Booking bookTicket(Booking booking) {
        System.out.println("========================================");
        System.out.println("BOOK TICKET SERVICE FLOW RUNNING");
        System.out.println("========================================");

        Bus bus = busRepository.findById(booking.getBusId())
                .orElseThrow(() -> new RuntimeException("Bus not found"));

        // 1. Check capacity (per-date TripSchedule first, fallback to global Bus seats)
        LocalDate parsedJourneyDate = parseDate(booking.getJourneyDate());
        Optional<TripSchedule> scheduleOpt = tripScheduleRepository.findByBusIdAndJourneyDate(bus.getId(), parsedJourneyDate);
        int currentAvail = scheduleOpt.map(TripSchedule::getAvailableSeats).orElse(bus.getAvailableSeats());
        if (currentAvail <= 0 || (scheduleOpt.isPresent() && "CANCELLED".equalsIgnoreCase(scheduleOpt.get().getScheduleStatus()))) {
            FailedBooking fb = new FailedBooking();
            fb.setUserId(booking.getUserId());
            fb.setBusId(booking.getBusId());
            fb.setSource(booking.getFromCity());
            fb.setDestination(booking.getToCity());
            fb.setJourneyDate(parseDate(booking.getJourneyDate()));
            fb.setTimestamp(LocalDateTime.now());
            fb.setFailureReason("No seats available");
            fb.setPassengerCount(1);
            failedBookingRepository.save(fb);
            throw new RuntimeException("Booking failed: No seats available");
        }

        // 2. Check duplicate seat
        boolean seatBooked = bookingRepository.findAll().stream()
                .anyMatch(b -> b.getBusId().equals(booking.getBusId()) 
                    && b.getJourneyDate().equals(booking.getJourneyDate()) 
                    && b.getSeatNumber().equalsIgnoreCase(booking.getSeatNumber())
                    && "CONFIRMED".equals(b.getStatus()));
        if (seatBooked) {
            FailedBooking fb = new FailedBooking();
            fb.setUserId(booking.getUserId());
            fb.setBusId(booking.getBusId());
            fb.setSource(booking.getFromCity());
            fb.setDestination(booking.getToCity());
            fb.setJourneyDate(parseDate(booking.getJourneyDate()));
            fb.setTimestamp(LocalDateTime.now());
            fb.setFailureReason("Seat already booked");
            fb.setPassengerCount(1);
            failedBookingRepository.save(fb);
            throw new RuntimeException("Booking failed: Seat already booked");
        }

        // 3. Simulate payment transaction / checkout failures (5% rate)
        if (Math.random() < 0.05) {
            FailedBooking fb = new FailedBooking();
            fb.setUserId(booking.getUserId());
            fb.setBusId(booking.getBusId());
            fb.setSource(booking.getFromCity());
            fb.setDestination(booking.getToCity());
            fb.setJourneyDate(parseDate(booking.getJourneyDate()));
            fb.setTimestamp(LocalDateTime.now());
            fb.setFailureReason(Math.random() < 0.5 ? "Payment failure" : "Booking timeout");
            fb.setPassengerCount(1);
            failedBookingRepository.save(fb);
            throw new RuntimeException("Booking failed: Payment transaction failed");
        }
        // Find matching BookingIntent
        Long resolvedIntentId = null;
        try {
            LocalDate jDate = parseDate(booking.getJourneyDate());
            Optional<BookingIntent> intentOpt = bookingIntentRepository.findAll().stream()
                .filter(i -> i.getUserId() != null && i.getUserId().equals(booking.getUserId())
                    && booking.getFromCity() != null && booking.getFromCity().equalsIgnoreCase(i.getSource())
                    && booking.getToCity() != null && booking.getToCity().equalsIgnoreCase(i.getDestination())
                    && i.getJourneyDate().equals(jDate)
                    && i.getStatus() != IntentStatus.BOOKED
                    && i.getStatus() != IntentStatus.EXPIRED
                    && i.getStatus() != IntentStatus.ABANDONED)
                .findFirst();

            if (intentOpt.isPresent()) {
                BookingIntent intent = intentOpt.get();
                intent.setBookingCompleted(true);
                intent.setStatus(IntentStatus.BOOKED);
                intent.setConfidenceScore(1.00);
                intent.setSelectedBusId(booking.getBusId());
                bookingIntentRepository.save(intent);
                resolvedIntentId = intent.getId();
                System.out.println("Matched and linked BookingIntent ID: " + resolvedIntentId);
            }
        } catch(Exception e) {
            System.out.println("Error matching intent: " + e.getMessage());
        }

        booking.setBookingIntentId(resolvedIntentId);
        booking.setStatus("CONFIRMED");
        if (booking.getBookingId() == null || booking.getBookingId().trim().isEmpty()) {
            booking.setBookingId("JT" + (10000 + (int)(Math.random() * 90000)));
        }
        if (booking.getTripId() == null || booking.getTripId().trim().isEmpty()) {
            booking.setTripId("JT" + (10000 + (int)(Math.random() * 90000)));
        }

        Booking savedBooking = bookingRepository.save(booking);

        // Sync per-date TripSchedule seat inventory in PostgreSQL
        try {
            int seatCount = 1;
            if (savedBooking.getSeatNumber() != null && !savedBooking.getSeatNumber().isBlank()) {
                seatCount = (int) java.util.Arrays.stream(savedBooking.getSeatNumber().split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty() && !s.equalsIgnoreCase("null"))
                        .count();
                if (seatCount <= 0) seatCount = 1;
            }
            fleetService.onSeatsBooked(bus.getId(), parsedJourneyDate, seatCount);
        } catch (Exception e) {
            System.err.println("Failed to sync trip_schedules on booking: " + e.getMessage());
        }

        // Update User Loyalty stats dynamically
        try {
            Long userId = savedBooking.getUserId();
            if (userId != null) {
                userRepository.findById(userId).ifPresent(user -> {
                    List<Booking> userBookings = bookingRepository.findByUserId(userId);
                    long confirmedCount = userBookings.stream()
                            .filter(b -> "CONFIRMED".equalsIgnoreCase(b.getStatus()) || "COMPLETED".equalsIgnoreCase(b.getStatus()))
                            .count();
                    double totalSpent = userBookings.stream()
                            .filter(b -> "CONFIRMED".equalsIgnoreCase(b.getStatus()) || "COMPLETED".equalsIgnoreCase(b.getStatus()))
                            .mapToDouble(Booking::getFare)
                            .sum();

                    user.setTotalTrips((int) confirmedCount);
                    user.setTotalMoneySpent(totalSpent);
                    user.setRewardPoints((int) (totalSpent / 10.0)); // 1 point per 10 rupees spent

                    String level = "Bronze";
                    if (confirmedCount >= 20) {
                        level = "Platinum";
                    } else if (confirmedCount >= 10) {
                        level = "Gold";
                    } else if (confirmedCount >= 5) {
                        level = "Silver";
                    }
                    user.setLoyaltyLevel(level);
                    userRepository.save(user);
                    System.out.println("✓ Loyalty updated for user ID: " + userId + " to level: " + level);
                });
            }
        } catch (Exception e) {
            System.err.println("Failed to update user loyalty: " + e.getMessage());
        }

        // Email Notification (run asynchronously to avoid blocking the API response)
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                User user = userRepository.findById(savedBooking.getUserId())
                        .orElseThrow(() -> new RuntimeException("User not found"));
                int age = 0;
                if (user.getDob() != null) {
                    age = Period.between(user.getDob(), LocalDate.now()).getYears();
                }
                mailService.sendBookingMail(
                        user.getEmail(),
                        user.getFullName(),
                        savedBooking.getFromCity(),
                        savedBooking.getToCity(),
                        savedBooking.getSeatNumber(),
                        savedBooking.getFare(),
                        savedBooking.getJourneyDate(),
                        bus.getBusName(),
                        bus.getBusType(),
                        savedBooking.getBoardingPoint(),
                        savedBooking.getDroppingPoint(),
                        bus.getDepartureTime(),
                        bus.getArrivalTime(),
                        savedBooking.getGender(),
                        savedBooking.getAge(),
                        savedBooking.getOfferName(),
                        savedBooking.getOfferAmount(),
                        savedBooking.getTotalSavings(),
                        savedBooking.getBookingId()
                );
            } catch (Exception e) {
                System.err.println("Failed to send confirmation mail async: " + e.getMessage());
            }
        });

        // Real-time Daily Analytics aggregation trigger (run asynchronously to avoid blocking)
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                dailyAggregationService.aggregateRouteData(parseDate(booking.getJourneyDate()));
                System.out.println("DAILY ANALYTICS UPDATED ASYNC");
                try {
                    predictionScheduler.generateAndStoreAllPredictions();
                    System.out.println("PREDICTION HISTORY UPDATED LIVE ASYNC");
                } catch (Exception pe) {
                    System.err.println("Failed to trigger live prediction: " + pe.getMessage());
                }
            } catch (Exception e) {
                System.err.println("Failed to trigger live aggregation on bookTicket: " + e.getMessage());
            }
        });

        return savedBooking;
    }
}
