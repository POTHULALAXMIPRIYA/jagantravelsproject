package com.jagan.controller;

import com.jagan.dto.PricingContextDTO;
import com.jagan.entity.Bus;
import com.jagan.entity.RouteMaster;
import com.jagan.repository.BusRepository;
import com.jagan.repository.RouteMasterRepository;
import com.jagan.service.PricingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/dynamic-pricing")
public class DynamicPricingController {

    @Autowired
    private com.jagan.repository.BookingRepository bookingRepository;

    @Autowired
    private com.jagan.repository.BookingIntentRepository bookingIntentRepository;

    @Autowired
    private PricingService pricingService;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private com.jagan.repository.PricingHistoryLogRepository pricingHistoryLogRepository;

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    @Autowired(required = false)
    private com.jagan.service.PriceLockService priceLockService;

    @GetMapping("/dataset")
    public List<Map<String, Object>> getDataset() {
        List<Bus> buses = busRepository.findAll();
        List<Map<String, Object>> list = new java.util.ArrayList<>();
        
        for (Bus bus : buses) {
            Map<String, Object> map = new java.util.HashMap<>();
            map.put("source", bus.getSource() != null ? bus.getSource() : "N/A");
            map.put("destination", bus.getDestination() != null ? bus.getDestination() : "N/A");
            
            // Current travel date
            String ymdDate = java.time.LocalDate.now().toString();
            map.put("travel_date", ymdDate);
            
            // 1. Capacity & occupancy
            int capacity = bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 40;
            List<com.jagan.entity.Booking> bookingsList = bookingRepository.findAll();
            long bookedSeatsCount = 0;
            if (bookingsList != null) {
                bookedSeatsCount = bookingsList.stream()
                    .filter(b -> b.getBusId() != null && b.getBusId().equals(bus.getId()) && "CONFIRMED".equalsIgnoreCase(b.getStatus()))
                    .count();
            }
            double currentOccupancy = capacity > 0 ? (((double) bookedSeatsCount / capacity) * 100.0) : 0.0;
            map.put("occupancy_pct", Math.round(currentOccupancy * 100.0) / 100.0);
            
            // 2. Searches & Bookings indicators
            long searchCountsVal = bookingIntentRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(bus.getSource(), bus.getDestination()).size();
            long bookingCountsVal = bookedSeatsCount;
            long seatSelectionCountsVal = Math.round(searchCountsVal * 0.15);
            map.put("search_count_last_hour", searchCountsVal);
            
            // 3. Build live context for PricingService
            PricingContextDTO context = new PricingContextDTO();
            context.setSearchCounts((int) searchCountsVal);
            context.setBookingCounts((int) bookingCountsVal);
            context.setSeatSelections((int) seatSelectionCountsVal);
            context.setOccupancyPercentage(currentOccupancy);
            context.setAvailableSeatsForDate(Math.max(0, capacity - (int) bookedSeatsCount));
            context.setTotalSeatsForDate(capacity);
            context.setAdminSimulationStatus(true); // skips writing history records during dataset loads
            
            // Parse departure time
            java.time.LocalTime depTime = java.time.LocalTime.of(20, 0);
            try {
                if (bus.getDepartureTime() != null) {
                    depTime = java.time.LocalTime.parse(bus.getDepartureTime());
                }
            } catch (Exception e) {}
            
            // Calculate live fare using Unified Pricing Service
            PricingService.FareBreakdown breakdown = pricingService.calculateFare(bus, ymdDate, depTime, context);
            
            map.put("base_fare", breakdown.baseFare);
            map.put("final_fare", breakdown.finalFare);
            
            double base = breakdown.baseFare > 0 ? breakdown.baseFare : 1.0;
            double pct = Math.max(0.0, ((breakdown.finalFare - base) / base) * 100.0);
            map.put("increase_percentage", Math.round(pct * 100.0) / 100.0);
            map.put("demand_score", breakdown.demandScore);
            map.put("festival", breakdown.festivalIncrease > 0 ? "Active" : "None");
            map.put("day", java.time.LocalDate.now().getDayOfWeek().toString().toLowerCase());
            map.put("dynamic_pricing_reason", breakdown.pricingReason != null ? breakdown.pricingReason : "Normal Pricing");
            
            list.add(map);
        }
        return list;
    }

    @PostMapping("/simulate")
    public Map<String, Object> simulateFare(
            @RequestParam String source,
            @RequestParam String destination,
            @RequestParam String travelDate,
            @RequestBody PricingContextDTO context) {

        // Find any bus matching source and destination to get base fare, default to dummy bus if empty
        Bus bus = busRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(source, destination)
                .stream().findFirst().orElse(null);

        if (bus == null) {
            bus = new Bus();
            bus.setId(999L);
            bus.setBusName("Simulator Promo AC Bus");
            bus.setSource(source);
            bus.setDestination(destination);
            bus.setFare(context.getSearchCounts() != null && context.getSearchCounts() > 0 ? 1000.0 : 800.0);
            bus.setTotalSeats(36);
            bus.setAvailableSeats(36);
            bus.setDepartureTime("22:00");
        }

        // Override available seats to match selected occupancy in simulator context
        if (context.getOccupancyPercentage() != null) {
            double occ = context.getOccupancyPercentage();
            int totalSeats = bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 36;
            int bookedSeats = (int) Math.round((occ / 100.0) * totalSeats);
            int avail = Math.max(0, totalSeats - bookedSeats);
            bus.setAvailableSeats(avail);
            context.setAvailableSeatsForDate(avail);
            context.setTotalSeatsForDate(totalSeats);
        }

        context.setAdminSimulationStatus(true); // Disable database logging for simulator

        PricingService.FareBreakdown breakdown = pricingService.calculateFare(
                bus,
                travelDate,
                LocalTime.of(22, 0),
                context
        );

        Map<String, Object> result = new HashMap<>();
        result.put("source", source);
        result.put("destination", destination);
        result.put("baseFare", breakdown.baseFare);
        result.put("finalFare", breakdown.finalFare);
        result.put("totalSurgePct", breakdown.totalSurgePct);
        result.put("totalDiscountPct", breakdown.totalDiscountPct);
        result.put("basis", breakdown.pricingReason);
        result.put("demandScore", (int) breakdown.demandScore);
        result.put("velocityRatio", breakdown.velocityRatio);
        result.put("isFlashSale", breakdown.isFlashSale);

        return result;
    }

    @GetMapping("/route-rules")
    public List<Map<String, Object>> getRoutePricingRules() {
        List<RouteMaster> routes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        List<Map<String, Object>> out = new ArrayList<>();
        for (RouteMaster rm : routes) {
            out.add(toRouteRuleResponse(rm));
        }
        return out;
    }

    @PutMapping("/route-rules/{routeCode}")
    public ResponseEntity<?> updateRoutePricingRule(@PathVariable String routeCode, @RequestBody Map<String, Object> body) {
        RouteMaster rm = routeMasterRepository.findByRouteCode(routeCode.trim().toUpperCase())
                .orElse(null);
        if (rm == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Route not found: " + routeCode));
        }

        double minFare = body.get("minFareInr") instanceof Number ? ((Number) body.get("minFareInr")).doubleValue() : rm.getMinFareInr();
        double baseFare = body.get("baseFareInr") instanceof Number ? ((Number) body.get("baseFareInr")).doubleValue() : rm.getBaseFareInr();
        double maxFare = body.get("maxFareInr") instanceof Number ? ((Number) body.get("maxFareInr")).doubleValue() : rm.getMaxFareInr();

        if (minFare <= 0 || baseFare < minFare || maxFare < baseFare) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Fare limits must satisfy: 0 < Min Fare <= Base Fare <= Max Fare."
            ));
        }

        double earlyBird = body.get("earlyBirdDiscountPct") instanceof Number
                ? Math.max(0, Math.min(40, ((Number) body.get("earlyBirdDiscountPct")).doubleValue()))
                : (rm.getEarlyBirdDiscountPct() != null ? rm.getEarlyBirdDiscountPct() : 10.0);
        double lowLoad = body.get("lowLoadDiscountPct") instanceof Number
                ? Math.max(0, Math.min(40, ((Number) body.get("lowLoadDiscountPct")).doubleValue()))
                : (rm.getLowLoadDiscountPct() != null ? rm.getLowLoadDiscountPct() : 10.0);
        double scarcity = body.get("scarcitySurgePct") instanceof Number
                ? Math.max(0, Math.min(50, ((Number) body.get("scarcitySurgePct")).doubleValue()))
                : (rm.getScarcitySurgePct() != null ? rm.getScarcitySurgePct() : 15.0);
        boolean autoEnabled = body.get("autoRulesEnabled") instanceof Boolean
                ? (Boolean) body.get("autoRulesEnabled")
                : !Boolean.FALSE.equals(rm.getAutoRulesEnabled());

        double prevBase = rm.getBaseFareInr() != null ? rm.getBaseFareInr() : baseFare;

        rm.setMinFareInr(Math.round(minFare * 100.0) / 100.0);
        rm.setBaseFareInr(Math.round(baseFare * 100.0) / 100.0);
        rm.setMaxFareInr(Math.round(maxFare * 100.0) / 100.0);
        rm.setEarlyBirdDiscountPct(earlyBird);
        rm.setLowLoadDiscountPct(lowLoad);
        rm.setScarcitySurgePct(scarcity);
        rm.setAutoRulesEnabled(autoEnabled);

        RouteMaster saved = routeMasterRepository.save(rm);
        if (pricingHistoryLogRepository != null) {
            try {
                com.jagan.entity.PricingHistoryLog ruleLog = new com.jagan.entity.PricingHistoryLog();
                ruleLog.setBusId(0L);
                ruleLog.setBusName("All Route Buses (" + saved.getRouteCode() + ")");
                ruleLog.setRoute(saved.getOriginCity() + " - " + saved.getDestinationCity());
                ruleLog.setTravelDate("ALL");
                ruleLog.setBaseFare(saved.getBaseFareInr());
                ruleLog.setPreviousFare(prevBase);
                ruleLog.setFinalFare(saved.getBaseFareInr());
                ruleLog.setChangeType("ROUTE_RULE_UPDATE");
                ruleLog.setChangeReason(String.format(
                        "Updated limits: ₹%.0f - ₹%.0f | EarlyBird %.0f%% | LowLoad %.0f%% | Scarcity +%.0f%% | Auto=%s",
                        saved.getMinFareInr(), saved.getMaxFareInr(), earlyBird, lowLoad, scarcity, autoEnabled ? "ON" : "OFF"));
                ruleLog.setChangedBy("Admin");
                ruleLog.setPricingTimestamp(java.time.LocalDateTime.now());
                pricingHistoryLogRepository.save(ruleLog);
            } catch (Exception ignored) {
            }
        }
        return ResponseEntity.ok(toRouteRuleResponse(saved));
    }

    @GetMapping("/route-rules/{routeCode}/preview")
    public ResponseEntity<?> getRouteCurvePreview(@PathVariable String routeCode) {
        RouteMaster rm = routeMasterRepository.findByRouteCode(routeCode.trim().toUpperCase())
                .orElse(null);
        if (rm == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Route not found: " + routeCode));
        }
        int totalSeats = rm.getSeatsPerBus() != null && rm.getSeatsPerBus() > 0 ? rm.getSeatsPerBus() : 40;
        int[] daysBuckets = {20, 10, 3, 1};
        int[] seatsBuckets = {Math.round(totalSeats * 0.75f), Math.round(totalSeats * 0.45f), 8, 3};

        List<Map<String, Object>> matrix = new ArrayList<>();
        for (int dbd : daysBuckets) {
            LocalDate targetDate = LocalDate.now().plusDays(dbd);
            List<Map<String, Object>> cells = new ArrayList<>();
            for (int seatsLeft : seatsBuckets) {
                PricingService.FareBreakdown fb = simulateRouteSample(rm, targetDate, seatsLeft, totalSeats);
                cells.add(Map.of(
                        "seatsLeft", seatsLeft,
                        "fare", fb.finalFare,
                        "reason", fb.pricingReason
                ));
            }
            matrix.add(Map.of("daysBeforeDeparture", dbd, "date", targetDate.toString(), "cells", cells));
        }

        return ResponseEntity.ok(Map.of(
                "routeCode", rm.getRouteCode(),
                "routeLabel", rm.getOriginCity() + " ➔ " + rm.getDestinationCity(),
                "minFareInr", rm.getMinFareInr(),
                "baseFareInr", rm.getBaseFareInr(),
                "maxFareInr", rm.getMaxFareInr(),
                "totalSeats", totalSeats,
                "seatsBuckets", seatsBuckets,
                "matrix", matrix
        ));
    }

    private PricingService.FareBreakdown simulateRouteSample(RouteMaster rm, LocalDate date, int seatsLeft, int totalSeats) {
        Bus simBus = new Bus();
        simBus.setId(0L);
        simBus.setBusName(rm.getRouteCode() + " Preview Bus");
        simBus.setSource(rm.getOriginCity());
        simBus.setDestination(rm.getDestinationCity());
        simBus.setFare(rm.getBaseFareInr() != null ? rm.getBaseFareInr() : 1000.0);
        simBus.setTotalSeats(totalSeats);
        simBus.setAvailableSeats(seatsLeft);
        simBus.setDepartureTime("22:00");

        PricingContextDTO ctx = new PricingContextDTO();
        ctx.setAdminSimulationStatus(true);
        ctx.setAvailableSeatsForDate(seatsLeft);
        ctx.setTotalSeatsForDate(totalSeats);
        double occPct = totalSeats > 0 ? ((double) (totalSeats - seatsLeft) / totalSeats) * 100.0 : 50.0;
        ctx.setOccupancyPercentage(occPct);
        ctx.setSearchCounts(12);
        ctx.setBookingCounts(Math.max(1, (totalSeats - seatsLeft) / 4));
        return pricingService.calculateFare(simBus, date.toString(), LocalTime.of(22, 0), ctx);
    }

    private Map<String, Object> toRouteRuleResponse(RouteMaster rm) {
        int totalSeats = rm.getSeatsPerBus() != null && rm.getSeatsPerBus() > 0 ? rm.getSeatsPerBus() : 40;
        LocalDate today = LocalDate.now();

        double earlyFare = simulateRouteSample(rm, today.plusDays(20), Math.round(totalSeats * 0.8f), totalSeats).finalFare;
        double normalFare = simulateRouteSample(rm, today.plusDays(7), Math.round(totalSeats * 0.5f), totalSeats).finalFare;
        double emptyCloseFare = simulateRouteSample(rm, today.plusDays(1), Math.round(totalSeats * 0.8f), totalSeats).finalFare;
        double scarcityFare = simulateRouteSample(rm, today.plusDays(1), 3, totalSeats).finalFare;

        Map<String, Object> row = new LinkedHashMap<>();
        row.put("routeCode", rm.getRouteCode());
        row.put("originCity", rm.getOriginCity());
        row.put("destinationCity", rm.getDestinationCity());
        row.put("routeLabel", rm.getOriginCity() + " ➔ " + rm.getDestinationCity());
        row.put("minFareInr", rm.getMinFareInr());
        row.put("baseFareInr", rm.getBaseFareInr());
        row.put("maxFareInr", rm.getMaxFareInr());
        row.put("earlyBirdDiscountPct", rm.getEarlyBirdDiscountPct() != null ? rm.getEarlyBirdDiscountPct() : 10.0);
        row.put("lowLoadDiscountPct", rm.getLowLoadDiscountPct() != null ? rm.getLowLoadDiscountPct() : 10.0);
        row.put("scarcitySurgePct", rm.getScarcitySurgePct() != null ? rm.getScarcitySurgePct() : 15.0);
        row.put("autoRulesEnabled", !Boolean.FALSE.equals(rm.getAutoRulesEnabled()));
        row.put("previewEarly20d", earlyFare);
        row.put("previewNormal7d", normalFare);
        row.put("previewLowLoad1d", emptyCloseFare);
        row.put("previewScarcity3Seats", scarcityFare);
        return row;
    }

    // ---------- Feature 6: Manual Price Lock & Change History ----------

    @GetMapping("/locks")
    public List<com.jagan.entity.ManualPriceLock> listActiveLocks() {
        return priceLockService != null ? priceLockService.getActiveLocks() : java.util.Collections.emptyList();
    }

    @PostMapping("/locks")
    public ResponseEntity<?> createPriceLock(@RequestBody Map<String, Object> payload) {
        try {
            return ResponseEntity.ok(priceLockService.lockFare(payload));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not lock fare: " + ex.getMessage()));
        }
    }

    @DeleteMapping("/locks/{id}")
    public ResponseEntity<?> removePriceLock(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(priceLockService.unlockFare(id));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not unlock fare: " + ex.getMessage()));
        }
    }

    @GetMapping("/history")
    public List<com.jagan.entity.PricingHistoryLog> getPriceChangeHistory(
            @RequestParam(defaultValue = "ALL") String changeType,
            @RequestParam(required = false) String route,
            @RequestParam(required = false) String travelDate,
            @RequestParam(required = false) String q) {
        return priceLockService != null
                ? priceLockService.getPriceHistory(changeType, route, travelDate, q)
                : java.util.Collections.emptyList();
    }
}
