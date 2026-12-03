package com.jagan.controller;

import com.jagan.dto.PricingContextDTO;
import com.jagan.entity.Bus;
import com.jagan.entity.PricingRuleConfig;
import com.jagan.repository.BusRepository;
import com.jagan.repository.PricingRuleConfigRepository;
import com.jagan.service.PricingService;
import com.jagan.service.DynamicPricingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/dynamic-pricing")
@CrossOrigin(origins = "*")
public class DynamicPricingController {

    @Autowired
    private DynamicPricingService dynamicPricingService;

    @Autowired
    private com.jagan.repository.BookingRepository bookingRepository;

    @Autowired
    private com.jagan.repository.BookingIntentRepository bookingIntentRepository;

    @Autowired
    private PricingRuleConfigRepository pricingRuleConfigRepository;

    @Autowired
    private PricingService pricingService;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private com.jagan.repository.PricingHistoryLogRepository pricingHistoryLogRepository;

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

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        List<Map<String, Object>> dataset = getDataset();
        Map<String, Object> stats = new java.util.HashMap<>();
        
        if (dataset.isEmpty()) {
            stats.put("totalRecords", 0);
            stats.put("avgBaseFare", 0);
            stats.put("avgFinalFare", 0);
            stats.put("avgIncreasePct", 0.0);
            stats.put("avgDemandScore", 0);
            stats.put("avgOccupancy", 0);
            stats.put("festivalTripsCount", 0);
            return stats;
        }

        double totalBase = 0;
        double totalFinal = 0;
        double totalInc = 0;
        double totalDemand = 0;
        double totalOcc = 0;
        long festCount = 0;

        for (Map<String, Object> r : dataset) {
            totalBase += ((Number) r.get("base_fare")).doubleValue();
            totalFinal += ((Number) r.get("final_fare")).doubleValue();
            totalInc += ((Number) r.get("increase_percentage")).doubleValue();
            totalDemand += ((Number) r.get("demand_score")).doubleValue();
            totalOcc += ((Number) r.get("occupancy_pct")).doubleValue();
            if ("Active".equalsIgnoreCase((String) r.get("festival"))) {
                festCount++;
            }
        }

        int count = dataset.size();
        stats.put("totalRecords", count);
        stats.put("avgBaseFare", Math.round(totalBase / count));
        stats.put("avgFinalFare", Math.round(totalFinal / count));
        stats.put("avgIncreasePct", Math.round((totalInc / count) * 100.0) / 100.0);
        stats.put("avgDemandScore", Math.round(totalDemand / count));
        stats.put("avgOccupancy", Math.round(totalOcc / count));
        stats.put("festivalTripsCount", festCount);

        return stats;
    }

    @GetMapping("/rules")
    public List<PricingRuleConfig> getRules() {
        return pricingRuleConfigRepository.findAll();
    }

    @PostMapping("/rules")
    public PricingRuleConfig updateRule(@RequestBody PricingRuleConfig rule) {
        PricingRuleConfig existing = pricingRuleConfigRepository.findByRuleName(rule.getRuleName())
                .orElse(rule);
        existing.setActive(rule.getActive());
        existing.setPercentage(rule.getPercentage());
        return pricingRuleConfigRepository.save(existing);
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
            bus.setAvailableSeats(Math.max(0, totalSeats - bookedSeats));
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
        result.put("demandScore", breakdown.demandScore);
        result.put("velocityRatio", breakdown.velocityRatio);
        result.put("isFlashSale", breakdown.isFlashSale);

        return result;
    }
}
