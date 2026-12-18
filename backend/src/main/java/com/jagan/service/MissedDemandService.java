package com.jagan.service;

import com.jagan.entity.*;
import com.jagan.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class MissedDemandService {

    private static final long DEMO_USER_ID = -1L;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

    @Autowired
    private FailedBookingRepository failedBookingRepository;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    @Autowired
    private FleetService fleetService;

    private static class Bucket {
        String originCity;
        String destinationCity;
        LocalDate date;
        int totalSearches;
        int soldOutSearches;
        int criticalLowSeatSearches;
        int requestedSeatsMissed;
        int failedSeatAttempts;
        int failedSeatsCount;
        int scheduledTotalSeats;
        int bookedSeats;
        int openSeatsNow;
        int scheduledBuses;
        boolean weekendFlag;
        boolean festivalFlag;
    }

    public Map<String, Object> getMissedDemandReport(String routeCode, int days, LocalDate startDate, String mode) {
        LocalDate effectiveStart = startDate != null ? startDate : LocalDate.now();
        int safeDays = Math.max(1, Math.min(30, days));
        LocalDate effectiveEnd = effectiveStart.plusDays(safeDays - 1);

        List<RouteMaster> activeRoutes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        Map<String, RouteMaster> routeByPair = new LinkedHashMap<>();
        for (RouteMaster rm : activeRoutes) {
            routeByPair.put(FleetService.formatRoute(rm.getOriginCity(), rm.getDestinationCity()).toLowerCase(), rm);
        }

        List<BookingIntent> intents = bookingIntentRepository.findByJourneyDateBetween(effectiveStart, effectiveEnd);
        List<FailedBooking> failedBookings = failedBookingRepository.findByJourneyDateBetween(effectiveStart, effectiveEnd);
        List<TripSchedule> schedules = tripScheduleRepository.findByJourneyDateBetween(effectiveStart, effectiveEnd);

        Map<String, Bucket> buckets = new LinkedHashMap<>();

        for (TripSchedule ts : schedules) {
            if ("CANCELLED".equalsIgnoreCase(ts.getScheduleStatus()) || ts.getJourneyDate() == null) continue;
            String normOrigin = FleetService.normalizeCity(ts.getSourceCity());
            String normDest = FleetService.normalizeCity(ts.getDestinationCity());
            String key = normOrigin.toLowerCase() + "->" + normDest.toLowerCase() + "|" + ts.getJourneyDate();
            Bucket b = buckets.computeIfAbsent(key, k -> {
                Bucket nb = new Bucket();
                nb.originCity = normOrigin;
                nb.destinationCity = normDest;
                nb.date = ts.getJourneyDate();
                return nb;
            });
            b.scheduledTotalSeats += ts.getTotalSeats() != null ? ts.getTotalSeats() : 0;
            b.bookedSeats += ts.getBookedSeats() != null ? ts.getBookedSeats() : 0;
            b.openSeatsNow += ts.getAvailableSeats() != null ? ts.getAvailableSeats() : 0;
            b.scheduledBuses += 1;
        }

        for (BookingIntent bi : intents) {
            if (bi.getSource() == null || bi.getDestination() == null || bi.getJourneyDate() == null) continue;
            String normOrigin = FleetService.normalizeCity(bi.getSource());
            String normDest = FleetService.normalizeCity(bi.getDestination());
            String key = normOrigin.toLowerCase() + "->" + normDest.toLowerCase() + "|" + bi.getJourneyDate();
            Bucket b = buckets.computeIfAbsent(key, k -> {
                Bucket nb = new Bucket();
                nb.originCity = normOrigin;
                nb.destinationCity = normDest;
                nb.date = bi.getJourneyDate();
                return nb;
            });

            b.totalSearches += 1;
            if (Boolean.TRUE.equals(bi.getWeekendFlag())) b.weekendFlag = true;
            if (Boolean.TRUE.equals(bi.getFestivalFlag())) b.festivalFlag = true;

            int pax = bi.getPassengerCount() != null && bi.getPassengerCount() > 0 ? bi.getPassengerCount() : 1;
            boolean isSoldOut = Boolean.TRUE.equals(bi.getSoldOutSearch())
                    || (bi.getOpenSeatsAtSearch() != null && bi.getOpenSeatsAtSearch() <= 0)
                    || (bi.getAvailableBusCount() != null && bi.getAvailableBusCount() == 0);
            boolean isCritical = !isSoldOut && bi.getOpenSeatsAtSearch() != null
                    && bi.getOpenSeatsAtSearch() > 0 && bi.getOpenSeatsAtSearch() <= 5;

            if (isSoldOut) {
                b.soldOutSearches += 1;
                b.requestedSeatsMissed += pax;
            } else if (isCritical) {
                b.criticalLowSeatSearches += 1;
            }
        }

        for (FailedBooking fb : failedBookings) {
            if (fb.getSource() == null || fb.getDestination() == null || fb.getJourneyDate() == null) continue;
            String reason = fb.getFailureReason() != null ? fb.getFailureReason().toLowerCase() : "";
            if (!reason.contains("seat") && !reason.contains("full") && !reason.contains("sold")) continue;

            String normOrigin = FleetService.normalizeCity(fb.getSource());
            String normDest = FleetService.normalizeCity(fb.getDestination());
            String key = normOrigin.toLowerCase() + "->" + normDest.toLowerCase() + "|" + fb.getJourneyDate();
            Bucket b = buckets.computeIfAbsent(key, k -> {
                Bucket nb = new Bucket();
                nb.originCity = normOrigin;
                nb.destinationCity = normDest;
                nb.date = fb.getJourneyDate();
                return nb;
            });
            b.failedSeatAttempts += 1;
            b.failedSeatsCount += (fb.getPassengerCount() != null && fb.getPassengerCount() > 0 ? fb.getPassengerCount() : 1);
        }

        boolean soldOutOnly = "SOLD_OUT".equalsIgnoreCase(mode);
        List<Map<String, Object>> items = new ArrayList<>();
        int totalSoldOutSearches = 0;
        int totalCriticalSearches = 0;
        int totalFailedAttempts = 0;
        int totalMissedPassengers = 0;
        long totalMissedRevenue = 0L;

        for (Bucket b : buckets.values()) {
            boolean currentlySoldOut = b.scheduledTotalSeats > 0 && b.openSeatsNow <= 0;
            boolean hasSignal = b.soldOutSearches > 0 || b.failedSeatAttempts > 0 || b.criticalLowSeatSearches > 0 || currentlySoldOut;
            if (!hasSignal) continue;
            if (soldOutOnly && b.soldOutSearches == 0 && b.failedSeatAttempts == 0 && !currentlySoldOut) continue;

            String pairKey = FleetService.formatRoute(b.originCity, b.destinationCity).toLowerCase();
            RouteMaster rm = routeByPair.get(pairKey);
            String rCode = rm != null ? rm.getRouteCode() : "OTHER";

            if (routeCode != null && !routeCode.isBlank() && !"ALL".equalsIgnoreCase(routeCode)
                    && !rCode.equalsIgnoreCase(routeCode.trim())) {
                continue;
            }

            double baseFare = rm != null && rm.getBaseFareInr() != null ? rm.getBaseFareInr() : 1050.0;
            int seatsPerBus = rm != null && rm.getSeatsPerBus() != null ? rm.getSeatsPerBus() : 40;

            int missedPassengers = (b.requestedSeatsMissed > 0 ? b.requestedSeatsMissed : b.soldOutSearches) + b.failedSeatsCount;
            long missedRevenue = Math.round(missedPassengers * baseFare);
            int busesSuggested = missedPassengers > 0
                    ? Math.max(1, (int) Math.ceil((double) missedPassengers / Math.max(1, seatsPerBus)))
                    : (currentlySoldOut ? 1 : 0);

            String priority;
            if (b.soldOutSearches >= 15 || b.failedSeatAttempts >= 5 || (currentlySoldOut && b.soldOutSearches >= 5)) {
                priority = "HIGH";
            } else if (b.soldOutSearches >= 1 || b.failedSeatAttempts >= 1 || currentlySoldOut) {
                priority = "MEDIUM";
            } else {
                priority = "LOW";
            }

            Map<String, Object> avail = fleetService.getRouteAvailability(b.originCity, b.destinationCity, b.date, "21:30", "04:45");
            int reserveFreeCount = ((Number) avail.getOrDefault("reserveBusesFreeCount", 0)).intValue();
            int freePrefDrivers = ((Number) avail.getOrDefault("driversFreePreferredCount", 0)).intValue();
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> freeReserve = (List<Map<String, Object>>) avail.getOrDefault("reserveBusesFree", Collections.emptyList());
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> freeDrivers = (List<Map<String, Object>>) avail.getOrDefault("freeDriversRanked", Collections.emptyList());

            String recBus = !freeReserve.isEmpty() ? String.valueOf(freeReserve.get(0).get("busCode")) : "None free";
            String recDriver = !freeDrivers.isEmpty() ? String.valueOf(freeDrivers.get(0).get("name")) : "None free";

            String statusLabel = currentlySoldOut ? "SOLD_OUT" : (b.soldOutSearches > 0 ? "SOLD_OUT_WINDOW" : "CRITICAL_LOW");
            String dow = b.date.getDayOfWeek().name().substring(0, 1) + b.date.getDayOfWeek().name().substring(1, 3).toLowerCase();

            List<String> notes = new ArrayList<>();
            if (b.soldOutSearches > 0) notes.add(b.soldOutSearches + " searches when 0 seats left");
            if (b.failedSeatAttempts > 0) notes.add(b.failedSeatAttempts + " checkout blocks");
            if (currentlySoldOut) notes.add("Currently 0/" + b.scheduledTotalSeats + " seats open");
            else if (b.scheduledTotalSeats > 0) notes.add(b.openSeatsNow + "/" + b.scheduledTotalSeats + " seats left");
            if (b.festivalFlag) notes.add("Festival demand");
            else if (b.weekendFlag || b.date.getDayOfWeek().getValue() >= 5) notes.add("Weekend rush");

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("routeCode", rCode);
            item.put("routeLabel", b.originCity + " ➔ " + b.destinationCity);
            item.put("originCity", b.originCity);
            item.put("destinationCity", b.destinationCity);
            item.put("date", b.date.toString());
            item.put("dayOfWeek", dow);
            item.put("totalSearches", b.totalSearches);
            item.put("soldOutSearches", b.soldOutSearches);
            item.put("criticalLowSeatSearches", b.criticalLowSeatSearches);
            item.put("failedSeatAttempts", b.failedSeatAttempts);
            item.put("estimatedMissedPassengers", missedPassengers);
            item.put("estimatedMissedRevenueInr", missedRevenue);
            item.put("baseFareInr", Math.round(baseFare));
            item.put("scheduledBuses", b.scheduledBuses);
            item.put("scheduledTotalSeats", b.scheduledTotalSeats);
            item.put("openSeatsNow", b.openSeatsNow);
            item.put("recommendedExtraBuses", busesSuggested);
            item.put("reserveBusesFreeCount", reserveFreeCount);
            item.put("freePreferredDriversCount", freePrefDrivers);
            item.put("recommendedReserveBus", recBus);
            item.put("recommendedDriver", recDriver);
            item.put("priority", priority);
            item.put("status", statusLabel);
            item.put("summaryReason", String.join(" · ", notes));

            items.add(item);

            totalSoldOutSearches += b.soldOutSearches;
            totalCriticalSearches += b.criticalLowSeatSearches;
            totalFailedAttempts += b.failedSeatAttempts;
            totalMissedPassengers += missedPassengers;
            totalMissedRevenue += missedRevenue;
        }

        items.sort((a, b) -> {
            int scoreA = ((Number) a.get("soldOutSearches")).intValue() + ((Number) a.get("failedSeatAttempts")).intValue() * 2;
            int scoreB = ((Number) b.get("soldOutSearches")).intValue() + ((Number) b.get("failedSeatAttempts")).intValue() * 2;
            if (scoreA != scoreB) return Integer.compare(scoreB, scoreA);
            long revA = ((Number) a.get("estimatedMissedRevenueInr")).longValue();
            long revB = ((Number) b.get("estimatedMissedRevenueInr")).longValue();
            if (revA != revB) return Long.compare(revB, revA);
            return String.valueOf(a.get("date")).compareTo(String.valueOf(b.get("date")));
        });

        String topRoute = !items.isEmpty() ? String.valueOf(items.get(0).get("routeLabel")) : "None yet";

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("startDate", effectiveStart.toString());
        result.put("endDate", effectiveEnd.toString());
        result.put("totalOpportunities", items.size());
        result.put("totalSoldOutSearches", totalSoldOutSearches);
        result.put("totalCriticalSearches", totalCriticalSearches);
        result.put("totalFailedSeatAttempts", totalFailedAttempts);
        result.put("totalEstimatedMissedPassengers", totalMissedPassengers);
        result.put("totalMissedRevenueInr", totalMissedRevenue);
        result.put("topMissedRoute", topRoute);
        result.put("items", items);
        return result;
    }

    @Transactional
    public Map<String, Object> dispatchExtraBus(Map<String, Object> payload) {
        String originCity = String.valueOf(payload.getOrDefault("originCity", ""));
        String destinationCity = String.valueOf(payload.getOrDefault("destinationCity", ""));
        LocalDate journeyDate = LocalDate.parse(String.valueOf(payload.get("date")));
        String routeCode = String.valueOf(payload.getOrDefault("routeCode", ""));

        if (originCity.isBlank() || destinationCity.isBlank()) {
            throw new IllegalArgumentException("Route origin and destination are required.");
        }

        Map<String, Object> avail = fleetService.getRouteAvailability(originCity, destinationCity, journeyDate, "21:30", "04:45");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> reserveFree = (List<Map<String, Object>>) avail.getOrDefault("reserveBusesFree", Collections.emptyList());
        if (reserveFree.isEmpty()) {
            throw new IllegalArgumentException("No free reserve buses are available on " + journeyDate + ".");
        }

        Long chosenBusId = Long.valueOf(String.valueOf(reserveFree.get(0).get("id")));
        String chosenBusCode = String.valueOf(reserveFree.get(0).get("busCode"));
        double routeFare = routeMasterRepository.findByRouteCode(routeCode)
                .map(RouteMaster::getBaseFareInr)
                .orElse(1100.0);

        fleetService.createExtraSchedule(chosenBusId, originCity, destinationCity, journeyDate, "21:30", "04:45", routeFare);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> freeDrivers = (List<Map<String, Object>>) avail.getOrDefault("freeDriversRanked", Collections.emptyList());
        String msg;
        if (!freeDrivers.isEmpty()) {
            Long drvId = Long.valueOf(String.valueOf(freeDrivers.get(0).get("id")));
            String drvName = String.valueOf(freeDrivers.get(0).get("name"));
            fleetService.assignDriver(drvId, chosenBusId, journeyDate);
            msg = "Dispatched reserve bus " + chosenBusCode + " with driver " + drvName + " for "
                    + originCity + " -> " + destinationCity + " on " + journeyDate + ".";
        } else {
            msg = "Dispatched reserve bus " + chosenBusCode + " for " + originCity + " -> " + destinationCity + " on " + journeyDate + ".";
        }

        return Map.of("status", "DISPATCHED", "message", msg, "busCode", chosenBusCode);
    }

    @Transactional
    public Map<String, Object> simulatePocSoldOutSearches(LocalDate baseDate) {
        LocalDate start = baseDate != null ? baseDate : LocalDate.now();
        clearDemoSearches();

        List<RouteMaster> routes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        if (routes.isEmpty()) {
            throw new IllegalStateException("No active POC routes found.");
        }

        int[] offsets = {2, 3, 5};
        int[] searchCounts = {34, 22, 14};
        int[] failCounts = {6, 4, 2};

        int createdIntents = 0;
        int createdFails = 0;
        int scenarios = Math.min(3, routes.size());

        for (int i = 0; i < scenarios; i++) {
            RouteMaster rm = routes.get(i * 2 < routes.size() ? i * 2 : i);
            LocalDate jDate = start.plusDays(offsets[i]);

            // Mark scheduled trips on that route+date full so openSeatsNow == 0 matches live search
            List<TripSchedule> scheds = tripScheduleRepository.findBySourceCityIgnoreCaseAndDestinationCityIgnoreCaseAndJourneyDate(
                    rm.getOriginCity(), rm.getDestinationCity(), jDate);
            Long sampleBusId = 1L;
            for (TripSchedule ts : scheds) {
                sampleBusId = ts.getBusId();
                int tot = ts.getTotalSeats() != null ? ts.getTotalSeats() : 40;
                ts.setBookedSeats(tot);
                ts.setAvailableSeats(0);
                tripScheduleRepository.save(ts);
            }

            for (int s = 0; s < searchCounts[i]; s++) {
                BookingIntent bi = new BookingIntent();
                bi.setUserId(DEMO_USER_ID);
                bi.setSource(FleetService.normalizeCity(rm.getOriginCity()));
                bi.setDestination(FleetService.normalizeCity(rm.getDestinationCity()));
                bi.setJourneyDate(jDate);
                bi.setSearchTimestamp(LocalDateTime.now().minusMinutes(s * 3L));
                bi.setPassengerCount((s % 4 == 0) ? 2 : 1);
                bi.setBusType("ALL");
                bi.setAvailableBusCount(0);
                bi.setOpenSeatsAtSearch(0);
                bi.setSoldOutSearch(true);
                bi.setBookingCompleted(false);
                bi.setStatus(IntentStatus.SEARCHED);
                bi.setConfidenceScore(0.20);
                bi.setWeekendFlag(jDate.getDayOfWeek().getValue() >= 5);
                bi.setFestivalFlag(false);
                bookingIntentRepository.save(bi);
                createdIntents++;
            }

            for (int f = 0; f < failCounts[i]; f++) {
                FailedBooking fb = new FailedBooking();
                fb.setUserId(DEMO_USER_ID);
                fb.setBusId(sampleBusId);
                fb.setSource(FleetService.normalizeCity(rm.getOriginCity()));
                fb.setDestination(FleetService.normalizeCity(rm.getDestinationCity()));
                fb.setJourneyDate(jDate);
                fb.setTimestamp(LocalDateTime.now().minusMinutes(f * 5L));
                fb.setFailureReason("No seats available");
                fb.setPassengerCount(1);
                failedBookingRepository.save(fb);
                createdFails++;
            }
        }

        return Map.of(
                "status", "SIMULATED",
                "message", "Simulated " + createdIntents + " sold-out searches and " + createdFails + " failed checkout attempts across " + scenarios + " upcoming trips.",
                "createdIntents", createdIntents,
                "createdFailedBookings", createdFails
        );
    }

    @Transactional
    public Map<String, Object> clearDemoSearches() {
        List<BookingIntent> demoIntents = bookingIntentRepository.findAll().stream()
                .filter(b -> b.getUserId() != null && b.getUserId().equals(DEMO_USER_ID))
                .toList();
        bookingIntentRepository.deleteAll(demoIntents);

        List<FailedBooking> demoFails = failedBookingRepository.findAll().stream()
                .filter(f -> f.getUserId() != null && f.getUserId().equals(DEMO_USER_ID))
                .toList();
        failedBookingRepository.deleteAll(demoFails);

        return Map.of("status", "CLEARED", "removedIntents", demoIntents.size(), "removedFailedBookings", demoFails.size());
    }
}
