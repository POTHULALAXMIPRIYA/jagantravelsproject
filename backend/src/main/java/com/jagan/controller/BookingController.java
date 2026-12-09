package com.jagan.controller;

import java.time.LocalDate;
import java.time.Period;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.Booking;
import com.jagan.entity.Bus;
import com.jagan.entity.User;
import com.jagan.repository.BookingRepository;
import com.jagan.repository.BusRepository;
import com.jagan.repository.UserRepository;
import com.jagan.service.MailService;

import com.jagan.entity.FailedBooking;
import com.jagan.entity.BookingIntent;
import com.jagan.repository.FailedBookingRepository;
import com.jagan.repository.BookingIntentRepository;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    @Autowired
    private com.jagan.service.BookingService bookingService;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private MailService mailService;

    @Autowired
    private com.jagan.service.DailyAggregationService dailyAggregationService;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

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

    @PostMapping("/intent")
    public BookingIntent saveOrUpdateIntent(@RequestBody BookingIntent intent) {
        return bookingService.saveOrUpdateIntent(intent);
    }

    @PostMapping
    public Booking bookTicket(@RequestBody Booking booking) {
        System.out.println("BOOK TICKET API HIT");
        return bookingService.bookTicket(booking);
    }

    @Autowired
    private com.jagan.repository.CancelledTripRepository cancelledTripRepository;

    @PostMapping("/cancel-trip")
    public String cancelTrip(@RequestParam Long busId, @RequestParam String journeyDate, @RequestParam String reason) {
        Bus bus = busRepository.findById(busId)
                .orElseThrow(() -> new RuntimeException("Bus not found"));

        com.jagan.entity.CancelledTrip ct = cancelledTripRepository.findByBusIdAndJourneyDate(busId, journeyDate)
                .orElse(new com.jagan.entity.CancelledTrip());
        ct.setBusId(busId);
        ct.setBusName(bus.getBusName());
        ct.setJourneyDate(journeyDate);
        ct.setReason(reason);
        cancelledTripRepository.save(ct);

        List<Booking> bookings = bookingRepository.findAll();
        int count = 0;
        for (Booking booking : bookings) {
            if (booking.getBusId().equals(busId) && booking.getJourneyDate().equals(journeyDate) && "CONFIRMED".equals(booking.getStatus())) {
                booking.setStatus("TRIP_CANCELLED");
                bookingRepository.save(booking);
                
                try {
                    User user = userRepository.findById(booking.getUserId()).orElse(null);
                    if (user != null && user.getEmail() != null) {
                        mailService.sendSimpleMail(
                            user.getEmail(),
                            "🚌 Trip Cancelled: " + bus.getBusName(),
                            "Dear " + user.getFullName() + ",\n\n" +
                            "We regret to inform you that your journey from " + booking.getFromCity() + " to " + booking.getToCity() + " on " + journeyDate + " in " + bus.getBusName() + " has been cancelled due to: " + reason + ".\n\n" +
                            "You can reschedule this ticket to another available bus or request a full refund through your dashboard.\n\n" +
                            "Regards,\nJagan Travels Team"
                        );
                    }
                } catch (Exception e) {
                    System.out.println("Error sending cancellation email: " + e.getMessage());
                }
                count++;
            }
        }
        // Real-time Daily Analytics aggregation trigger for cancellation
        try {
            dailyAggregationService.aggregateRouteData(parseDate(journeyDate));
            System.out.println("Live aggregation triggered for cancelled route on: " + journeyDate);
        } catch (Exception e) {
            System.err.println("Failed to trigger live aggregation on cancelTrip: " + e.getMessage());
        }

        return "Trip cancelled successfully. " + count + " bookings updated.";
    }

    @PostMapping("/refund/{id}")
    public Booking refundBooking(@PathVariable Long id) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Booking not found"));
        
        if (!"TRIP_CANCELLED".equals(booking.getStatus())) {
            throw new RuntimeException("Only bookings from cancelled trips can be refunded");
        }

        booking.setStatus("REFUNDED");
        Booking saved = bookingRepository.save(booking);

        com.jagan.entity.CancelledTrip ct = cancelledTripRepository.findByBusIdAndJourneyDate(booking.getBusId(), booking.getJourneyDate()).orElse(null);
        if (ct != null) {
            ct.setTotalRefundedAmount(ct.getTotalRefundedAmount() + booking.getFare());
            cancelledTripRepository.save(ct);
        }

        try {
            User user = userRepository.findById(booking.getUserId()).orElse(null);
            if (user != null && user.getEmail() != null) {
                mailService.sendSimpleMail(
                    user.getEmail(),
                    "💰 Refund Processed - Jagan Travels",
                    "Dear " + user.getFullName() + ",\n\n" +
                    "Your refund of ₹" + booking.getFare() + " for Booking ID: " + booking.getBookingId() + " has been processed successfully.\n\n" +
                    "Thank you for your patience.\n\n" +
                    "Regards,\nJagan Travels Team"
                );
            }
        } catch (Exception e) {
            System.out.println("Error sending refund email: " + e.getMessage());
        }

        return saved;
    }

    @PostMapping("/reschedule/{id}")
    public Booking rescheduleBooking(
            @PathVariable Long id, 
            @RequestParam Long newBusId, 
            @RequestParam String newSeatNumber,
            @RequestParam double newFare,
            @RequestParam(required = false) String newBoardingPoint,
            @RequestParam(required = false) String newDroppingPoint) {
            
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Booking not found"));

        if (!"TRIP_CANCELLED".equals(booking.getStatus())) {
            throw new RuntimeException("Only bookings from cancelled trips can be rescheduled");
        }

        double fareDifference = newFare - booking.getFare();
        
        booking.setBusId(newBusId);
        booking.setSeatNumber(newSeatNumber);
        booking.setFare(newFare);
        if (newBoardingPoint != null) {
            booking.setBoardingPoint(newBoardingPoint);
        }
        if (newDroppingPoint != null) {
            booking.setDroppingPoint(newDroppingPoint);
        }
        booking.setStatus("CONFIRMED");
        Booking saved = bookingRepository.save(booking);

        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                User user = userRepository.findById(booking.getUserId()).orElse(null);
                Bus bus = busRepository.findById(newBusId).orElse(null);
                if (user != null && user.getEmail() != null && bus != null) {
                    String diffMessage = "";
                    if (fareDifference > 0) {
                        diffMessage = "You paid an additional fare difference of ₹" + fareDifference + ".";
                    } else if (fareDifference < 0) {
                        diffMessage = "A refund of ₹" + Math.abs(fareDifference) + " for the fare difference has been initiated.";
                    } else {
                        diffMessage = "No extra payment or refund was required.";
                    }

                    mailService.sendSimpleMail(
                        user.getEmail(),
                        "🔄 Reschedule Successful - Jagan Travels",
                        "Dear " + user.getFullName() + ",\n\n" +
                        "Your booking has been rescheduled successfully!\n\n" +
                        "New Details:\n" +
                        "- Bus: " + bus.getBusName() + "\n" +
                        "- Seat: " + newSeatNumber + "\n" +
                        "- Journey Date: " + booking.getJourneyDate() + "\n" +
                        "- Boarding Point: " + booking.getBoardingPoint() + "\n" +
                        "- Dropping Point: " + booking.getDroppingPoint() + "\n\n" +
                        diffMessage + "\n\n" +
                        "Regards,\nJagan Travels Team"
                    );
                }
            } catch (Exception e) {
                System.out.println("Error sending reschedule email async: " + e.getMessage());
            }
        });

        return saved;
    }

    @GetMapping("/cancelled-trips")
    public List<com.jagan.entity.CancelledTrip> getCancelledTrips() {
        return cancelledTripRepository.findAll();
    }

    @GetMapping
    public List<Booking> getAllBookings() {
        List<Booking> list = bookingRepository.findAll();
        for (Booking b : list) {
            enrichBooking(b);
        }
        return list;
    }

    @GetMapping("/user/{userId}")
    public List<Booking> getUserBookings(@PathVariable Long userId) {
        List<Booking> list = bookingRepository.findByUserId(userId);
        for (Booking b : list) {
            enrichBooking(b);
        }
        return list;
    }

    private void enrichBooking(Booking b) {
        if ("TRIP_CANCELLED".equals(b.getStatus())) {
            cancelledTripRepository.findByBusIdAndJourneyDate(b.getBusId(), b.getJourneyDate())
                .ifPresent(ct -> b.setAdminCancelReason(ct.getReason()));
        }
        
        // Resolve user_id if null using booking intent, email, or mobile number
        if (b.getUserId() == null) {
            if (b.getBookingIntentId() != null) {
                bookingIntentRepository.findById(b.getBookingIntentId()).ifPresent(bi -> {
                    if (bi.getUserId() != null) {
                        b.setUserId(bi.getUserId());
                    }
                });
            }
        }
        if (b.getUserId() == null) {
            if (b.getEmail() != null && !b.getEmail().trim().isEmpty() && !"N/A".equalsIgnoreCase(b.getEmail())) {
                userRepository.findByEmail(b.getEmail().trim()).ifPresent(u -> b.setUserId(u.getId()));
            }
        }
        if (b.getUserId() == null) {
            if (b.getPhoneNumber() != null && !b.getPhoneNumber().trim().isEmpty() && !"N/A".equalsIgnoreCase(b.getPhoneNumber())) {
                userRepository.findByMobile(b.getPhoneNumber().trim()).ifPresent(u -> b.setUserId(u.getId()));
            }
        }
        if (b.getUserId() == null) {
            if (b.getRegisteredMobile() != null && !b.getRegisteredMobile().trim().isEmpty() && !"N/A".equalsIgnoreCase(b.getRegisteredMobile())) {
                userRepository.findByMobile(b.getRegisteredMobile().trim()).ifPresent(u -> b.setUserId(u.getId()));
            }
        }

        // Enrich from User entity
        if (b.getUserId() != null) {
            userRepository.findById(b.getUserId()).ifPresent(u -> {
                if (b.getPassengerName() == null || b.getPassengerName().trim().isEmpty() || "N/A".equalsIgnoreCase(b.getPassengerName())) {
                    if (u.getFullName() != null) {
                        b.setPassengerName(u.getFullName());
                    }
                }
                if (b.getGender() == null || b.getGender().trim().isEmpty() || "N/A".equalsIgnoreCase(b.getGender())) {
                    if (u.getGender() != null) {
                        b.setGender(u.getGender());
                    }
                }
                if (b.getEmail() == null || b.getEmail().trim().isEmpty() || "N/A".equalsIgnoreCase(b.getEmail())) {
                    if (u.getEmail() != null) {
                        b.setEmail(u.getEmail());
                    }
                }
                if (b.getPhoneNumber() == null || b.getPhoneNumber().trim().isEmpty() || "N/A".equalsIgnoreCase(b.getPhoneNumber())) {
                    if (u.getMobile() != null) {
                        b.setPhoneNumber(u.getMobile());
                    }
                }
                if (b.getRegisteredMobile() == null || b.getRegisteredMobile().trim().isEmpty()) {
                    if (u.getMobile() != null) {
                        b.setRegisteredMobile(u.getMobile());
                    }
                }
                if (b.getAge() == null || b.getAge() == 0) {
                    if (u.getDob() != null) {
                        int age = java.time.Period.between(u.getDob(), java.time.LocalDate.now()).getYears();
                        b.setAge(age);
                    }
                }
            });
        }
    }

    // Returns list of booked seat numbers for a bus on a specific date
    // Used by frontend seat map to show real occupied seats from DB
    @GetMapping("/booked-seats")
    public List<String> getBookedSeats(
            @RequestParam Long busId,
            @RequestParam String journeyDate) {
        return bookingRepository.findBookedSeatsByBusIdAndDate(busId, journeyDate);
    }

    @GetMapping("/popular-routes")
    public List<java.util.Map<String, Object>> getPopularRoutes(
            @RequestParam(required = false) Long userId) {
        java.util.Map<String, java.util.Map<String, Object>> routeMap = new java.util.LinkedHashMap<>();

        if (userId != null) {
            java.util.Map<String, Integer> routeCounts = new java.util.HashMap<>();
            java.util.Map<String, Booking> sampleBookings = new java.util.HashMap<>();

            for (Booking b : bookingRepository.findAll()) {
                if (b.getUserId() != null && b.getUserId().equals(userId)
                        && "CONFIRMED".equalsIgnoreCase(b.getStatus())) {
                    String from = b.getFromCity();
                    String to = b.getToCity();
                    if (from != null && to != null && !from.isBlank() && !to.isBlank()) {
                        String key = from + "|" + to;
                        routeCounts.put(key, routeCounts.getOrDefault(key, 0) + 1);
                        sampleBookings.putIfAbsent(key, b);
                    }
                }
            }

            routeCounts.entrySet().stream()
                .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
                .limit(4)
                .forEach(entry -> {
                    Booking sample = sampleBookings.get(entry.getKey());
                    java.util.Map<String, Object> card = new java.util.LinkedHashMap<>();
                    card.put("from", sample.getFromCity());
                    card.put("to", sample.getToCity());
                    card.put("price", "₹" + (sample.getFare() > 0 ? (int) sample.getFare() : 650));
                    card.put("duration", "7h 00m");
                    card.put("buses", "Frequent Service");
                    routeMap.put(entry.getKey(), card);
                });
        }

        if (routeMap.size() < 4) {
            for (Bus bus : busRepository.findAll()) {
                if (routeMap.size() >= 4) break;
                String from = bus.getSource();
                String to = bus.getDestination();
                if (from == null || to == null || from.isBlank() || to.isBlank()) continue;
                String key = from + "|" + to;
                if (!routeMap.containsKey(key)) {
                    java.util.Map<String, Object> card = new java.util.LinkedHashMap<>();
                    card.put("from", from);
                    card.put("to", to);
                    card.put("price", "₹" + (bus.getFare() > 0 ? (int) bus.getFare() : 650));
                    card.put("duration", "7h 00m");
                    card.put("buses", "Daily Service");
                    routeMap.put(key, card);
                }
            }
        }

        return new java.util.ArrayList<>(routeMap.values());
    }
}