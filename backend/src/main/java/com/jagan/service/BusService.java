package com.jagan.service;

import com.jagan.controller.SearchRequest;
import com.jagan.dto.BusSearchResponse;
import com.jagan.entity.BoardingPoint;
import com.jagan.entity.DroppingPoint;
import com.jagan.entity.Bus;
import com.jagan.repository.BusRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class BusService {

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private PricingService pricingService;

    @Autowired
    private com.jagan.repository.BookingIntentRepository bookingIntentRepository;

    @Autowired
    private com.jagan.service.FestivalService festivalService;

    @Autowired
    private com.jagan.repository.BookingRepository bookingRepository;

    @Autowired
    private com.jagan.repository.UserRepository userRepository;

    @Autowired
    private com.jagan.repository.TripScheduleRepository tripScheduleRepository;

    // Backward compatibility for old API
    public List<Bus> searchBuses(String source, String destination, String travelDate) {
        System.out.println("=== BusService Backward Compatible Search ===");
        System.out.println("incoming SearchRequest: null");
        System.out.println("source: " + source);
        System.out.println("destination: " + destination);
        System.out.println("sourceCity: null");
        System.out.println("destinationCity: null");
        System.out.println("boardingPoint: null");
        System.out.println("droppingPoint: null");
        System.out.println("travelDate: " + travelDate);

        String trimmedSource = source != null ? source.trim() : "";
        String trimmedDestination = destination != null ? destination.trim() : "";
        String formattedDate = (travelDate != null && !travelDate.isBlank()) ? parseDate(travelDate).toString() : LocalDate.now().toString();
        LocalDate parsedTravelDate = parseDate(formattedDate);

        // Filter buses for route, keeping active buses + any reserve/extra bus explicitly scheduled on parsedTravelDate
        List<Bus> candidateBuses = new ArrayList<>();
        Set<Long> seenBusIds = new HashSet<>();
        for (Bus b : busRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(trimmedSource, trimmedDestination)) {
            Optional<com.jagan.entity.TripSchedule> schedOpt = tripScheduleRepository.findByBusIdAndJourneyDate(b.getId(), parsedTravelDate);
            if ("RESERVE".equalsIgnoreCase(b.getFleetStatus())) {
                if (schedOpt.isPresent() && !"CANCELLED".equalsIgnoreCase(schedOpt.get().getScheduleStatus())) {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                }
            } else {
                if (schedOpt.isEmpty() || !"CANCELLED".equalsIgnoreCase(schedOpt.get().getScheduleStatus())) {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                }
            }
        }
        for (com.jagan.entity.TripSchedule ts : tripScheduleRepository.findBySourceCityIgnoreCaseAndDestinationCityIgnoreCaseAndJourneyDate(
                trimmedSource, trimmedDestination, parsedTravelDate)) {
            if (!"CANCELLED".equalsIgnoreCase(ts.getScheduleStatus()) && !seenBusIds.contains(ts.getBusId())) {
                busRepository.findById(ts.getBusId()).ifPresent(b -> {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                });
            }
        }
        List<Bus> buses = candidateBuses;
        
        for (Bus bus : buses) {
            PricingService.FareBreakdown fareBreakdown = pricingService.calculateFare(bus, travelDate, null);
            bus.setFare(fareBreakdown.finalFare);
        }
        return buses;
    }

    private static class BusAndBoarding {
        final Bus bus;
        final BoardingPoint selectedBoarding;
        BusAndBoarding(Bus bus, BoardingPoint selectedBoarding) {
            this.bus = bus;
            this.selectedBoarding = selectedBoarding;
        }
    }

    private static class BusAndPoints {
        final Bus bus;
        final BoardingPoint selectedBoarding;
        final DroppingPoint selectedDropping;
        BusAndPoints(Bus bus, BoardingPoint selectedBoarding, DroppingPoint selectedDropping) {
            this.bus = bus;
            this.selectedBoarding = selectedBoarding;
            this.selectedDropping = selectedDropping;
        }
    }

    private boolean isParamEmpty(String param) {
        return param == null || param.trim().isEmpty() || param.trim().equalsIgnoreCase("null") || param.trim().equalsIgnoreCase("undefined");
    }

    // New API search with Boarding/Dropping points and time validation
    public List<BusSearchResponse> searchBusesV2(SearchRequest request) {
        System.out.println("=== BusService V2 Search: " + request + " ===");
        System.out.println("incoming SearchRequest: " + request);
        System.out.println("source: " + (request != null ? request.getSource() : null));
        System.out.println("destination: " + (request != null ? request.getDestination() : null));
        System.out.println("sourceCity: " + (request != null ? request.getSourceCity() : null));
        System.out.println("destinationCity: " + (request != null ? request.getDestinationCity() : null));
        System.out.println("boardingPoint: " + (request != null ? request.getBoardingPoint() : null));
        System.out.println("droppingPoint: " + (request != null ? request.getDroppingPoint() : null));
        System.out.println("travelDate: " + (request != null ? request.getTravelDate() : null));
        System.out.println("SEARCH SERVICE HIT");

        String sourceCity = request != null ? request.getSourceCity() : null;
        String destinationCity = request != null ? request.getDestinationCity() : null;
        String boardingPointParam = request != null ? request.getBoardingPoint() : null;
        String droppingPointParam = request != null ? request.getDroppingPoint() : null;
        String travelDate = request != null ? request.getTravelDate() : null;

        String trimmedSource = sourceCity != null ? sourceCity.trim() : "";
        String trimmedDestination = destinationCity != null ? destinationCity.trim() : "";

        String formattedDate = (travelDate != null && !travelDate.isBlank()) ? parseDate(travelDate).toString() : LocalDate.now().toString();
        LocalDate parsedTravelDate = parseDate(formattedDate);

        // Filter buses for route, keeping active buses + any reserve/extra bus explicitly scheduled on parsedTravelDate
        List<Bus> candidateBuses = new ArrayList<>();
        Set<Long> seenBusIds = new HashSet<>();
        for (Bus b : busRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(trimmedSource, trimmedDestination)) {
            Optional<com.jagan.entity.TripSchedule> schedOpt = tripScheduleRepository.findByBusIdAndJourneyDate(b.getId(), parsedTravelDate);
            if ("RESERVE".equalsIgnoreCase(b.getFleetStatus())) {
                if (schedOpt.isPresent() && !"CANCELLED".equalsIgnoreCase(schedOpt.get().getScheduleStatus())) {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                }
            } else {
                if (schedOpt.isEmpty() || !"CANCELLED".equalsIgnoreCase(schedOpt.get().getScheduleStatus())) {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                }
            }
        }
        for (com.jagan.entity.TripSchedule ts : tripScheduleRepository.findBySourceCityIgnoreCaseAndDestinationCityIgnoreCaseAndJourneyDate(
                trimmedSource, trimmedDestination, parsedTravelDate)) {
            if (!"CANCELLED".equalsIgnoreCase(ts.getScheduleStatus()) && !seenBusIds.contains(ts.getBusId())) {
                busRepository.findById(ts.getBusId()).ifPresent(b -> {
                    candidateBuses.add(b);
                    seenBusIds.add(b.getId());
                });
            }
        }
        List<Bus> buses = candidateBuses;
        System.out.println("Buses immediately after repository query: " + buses.size());

        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();

        // 1. Boarding point filtering
        List<BusAndBoarding> afterBoarding = new ArrayList<>();
        for (Bus bus : buses) {
            BoardingPoint selectedBoarding = null;
            if (!isParamEmpty(boardingPointParam)) {
                String cleanBP = boardingPointParam.trim().toLowerCase();
                if (cleanBP.contains(",")) {
                    cleanBP = cleanBP.split(",")[0].trim();
                }
                String finalCleanBP = cleanBP;
                selectedBoarding = bus.getBoardingPoints().stream()
                        .filter(bp -> bp.getBoardingPoint().toLowerCase().contains(finalCleanBP)
                                   || finalCleanBP.contains(bp.getBoardingPoint().toLowerCase()))
                        .findFirst().orElse(null);
                
                if (selectedBoarding != null) {
                    afterBoarding.add(new BusAndBoarding(bus, selectedBoarding));
                }
            } else {
                afterBoarding.add(new BusAndBoarding(bus, null));
            }
        }
        System.out.println("Buses after boarding point filtering: " + afterBoarding.size());

        // 2. Dropping point filtering
        List<BusAndPoints> afterDropping = new ArrayList<>();
        for (BusAndBoarding bab : afterBoarding) {
            Bus bus = bab.bus;
            DroppingPoint selectedDropping = null;
            if (!isParamEmpty(droppingPointParam)) {
                String cleanDP = droppingPointParam.trim().toLowerCase();
                if (cleanDP.contains(",")) {
                    cleanDP = cleanDP.split(",")[0].trim();
                }
                String finalCleanDP = cleanDP;
                selectedDropping = bus.getDroppingPoints().stream()
                        .filter(dp -> dp.getDroppingPoint().toLowerCase().contains(finalCleanDP)
                                   || finalCleanDP.contains(dp.getDroppingPoint().toLowerCase()))
                        .findFirst().orElse(null);
                
                if (selectedDropping != null) {
                    afterDropping.add(new BusAndPoints(bus, bab.selectedBoarding, selectedDropping));
                }
            } else {
                afterDropping.add(new BusAndPoints(bus, bab.selectedBoarding, null));
            }
        }
        System.out.println("Buses after dropping point filtering: " + afterDropping.size());

        // 3. Boarding time validation
        List<BusAndPoints> afterTime = new ArrayList<>();
        boolean isToday = false;
        if (travelDate != null && !travelDate.trim().isEmpty() && !travelDate.trim().equalsIgnoreCase("null") && !travelDate.trim().equalsIgnoreCase("undefined")) {
            LocalDate parsedDate = parseDate(travelDate);
            if (parsedDate.isEqual(today)) {
                isToday = true;
            }
        }

        for (BusAndPoints bap : afterDropping) {
            Bus bus = bap.bus;
            if (isToday) {
                LocalTime checkTime = null;
                if (bap.selectedBoarding != null) {
                    checkTime = bap.selectedBoarding.getBoardingTime();
                } else if (bus.getBoardingPoints() != null && !bus.getBoardingPoints().isEmpty()) {
                    checkTime = bus.getBoardingPoints().stream()
                            .min(Comparator.comparing(BoardingPoint::getSequenceNo))
                            .map(BoardingPoint::getBoardingTime).orElse(null);
                }
                
                if (checkTime == null) {
                    checkTime = parseTime(bus.getDepartureTime());
                }

                if (now.isAfter(checkTime)) {
                    continue;
                }
            }
            afterTime.add(bap);
        }
        System.out.println("Buses after boarding time validation: " + afterTime.size());

        // 4. Map to BusSearchResponse
        List<BusSearchResponse> responses = new ArrayList<>();
        for (BusAndPoints bap : afterTime) {
            Bus bus = bap.bus;
            LocalTime pricingBoardingTime = bap.selectedBoarding != null ? bap.selectedBoarding.getBoardingTime() : null;

            BusSearchResponse resp = new BusSearchResponse();
            resp.setId(bus.getId());
            resp.setBusName(bus.getBusName());
            resp.setSource(bus.getSource());
            resp.setDestination(bus.getDestination());
            resp.setDepartureTime(bus.getDepartureTime());
            resp.setArrivalTime(bus.getArrivalTime());

            Optional<com.jagan.entity.TripSchedule> schedOpt = tripScheduleRepository.findByBusIdAndJourneyDate(bus.getId(), parsedTravelDate);
            int totalSeats = schedOpt.map(com.jagan.entity.TripSchedule::getTotalSeats)
                    .orElse(bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 36);
            List<com.jagan.entity.Booking> activeDbBookings = bookingRepository.findByJourneyDate(formattedDate);
            long bookedSeatsCount = 0;
            if (activeDbBookings != null) {
                for (com.jagan.entity.Booking b : activeDbBookings) {
                    if (b.getBusId() != null && b.getBusId().equals(bus.getId()) &&
                        "CONFIRMED".equalsIgnoreCase(b.getStatus())) {
                        if (b.getSeatNumber() != null && !b.getSeatNumber().trim().isEmpty()) {
                            String[] seatsArray = b.getSeatNumber().split(",");
                            for (String s : seatsArray) {
                                if (s != null && !s.trim().isEmpty() && !s.trim().equalsIgnoreCase("null")) {
                                    bookedSeatsCount++;
                                }
                            }
                        } else {
                            bookedSeatsCount++;
                        }
                    }
                }
            }
            int dynamicAvailable = Math.max(0, totalSeats - (int) bookedSeatsCount);
            double currentOccupancy = ((double) (totalSeats - dynamicAvailable) / totalSeats) * 100.0;

            // Gather recent search and booking indicators for Demand Score
            long searchCountsVal = bookingIntentRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(bus.getSource(), bus.getDestination()).size();
            long bookingCountsVal = activeDbBookings != null ? activeDbBookings.stream().filter(b -> b.getBusId().equals(bus.getId())).count() : 0;
            
            // Calculate Recent Bookings in last 15 minutes for Velocity surge
            java.time.LocalDateTime minutesAgo15 = java.time.LocalDateTime.now().minusMinutes(15);
            long recentBookings15m = 0;
            if (activeDbBookings != null) {
                recentBookings15m = activeDbBookings.stream()
                        .filter(b -> b.getBusId().equals(bus.getId()) && b.getBookingTimestamp() != null && b.getBookingTimestamp().isAfter(minutesAgo15))
                        .count();
            }
            double velocityRatioVal = ((double) recentBookings15m / totalSeats) * 100.0;

            String loyaltyLevel = "Bronze";
            if (request != null && request.getUserId() != null) {
                loyaltyLevel = userRepository.findById(request.getUserId()).map(com.jagan.entity.User::getLoyaltyLevel).orElse("Bronze");
            }

            com.jagan.dto.PricingContextDTO context = new com.jagan.dto.PricingContextDTO();
            context.setUserId(request != null ? request.getUserId() : null);
            context.setPassengerCount(request != null && request.getPassengerCount() != null ? request.getPassengerCount() : 1);
            context.setSearchCounts((int) searchCountsVal);
            context.setBookingCounts((int) bookingCountsVal);
            context.setOccupancyPercentage(currentOccupancy);
            context.setVelocityRatio(velocityRatioVal);
            context.setLoyaltyLevel(loyaltyLevel);

            PricingService.FareBreakdown breakdown = pricingService.calculateFare(bus, travelDate, pricingBoardingTime, context);

            resp.setAvailableSeats(dynamicAvailable);
            resp.setTotalSeats(totalSeats);
            resp.setRating(4.5);
            
            resp.setBaseFare(breakdown.baseFare);
            resp.setFestivalIncrease(breakdown.festivalIncrease);
            resp.setWeekendIncrease(breakdown.weekendIncrease);
            resp.setTimeDiscount(breakdown.timeDiscount);
            resp.setSeatSurcharge(breakdown.seatSurcharge);
            resp.setFinalFare(breakdown.finalFare);
            resp.setPricingReason(breakdown.pricingReason);

            resp.setBoardingPoints(bus.getBoardingPoints());
            resp.setDroppingPoints(bus.getDroppingPoints());

            responses.add(resp);
        }
        System.out.println("Buses before returning the response: " + responses.size());

        return responses;
    }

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

    private LocalTime parseTime(String timeStr) {
        try {
            if (timeStr == null || timeStr.trim().isEmpty()) return LocalTime.of(20, 0);
            String cleanTime = timeStr.trim();
            if (cleanTime.toLowerCase().contains("pm") || cleanTime.toLowerCase().contains("am")) {
                DateTimeFormatter f = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH);
                return LocalTime.parse(cleanTime, f);
            }
            return LocalTime.parse(cleanTime);
        } catch (Exception e) {
            return LocalTime.of(20, 0);
        }
    }
}
