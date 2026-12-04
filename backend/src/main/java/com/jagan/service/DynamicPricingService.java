package com.jagan.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jagan.entity.Bus;
import com.jagan.dto.FestivalResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import java.io.InputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.*;

@Service
public class DynamicPricingService {

    @Autowired
    private FestivalService festivalService;

    private List<Map<String, Object>> pricingDataset = new ArrayList<>();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @PostConstruct
    public void init() {
        try {
            ClassPathResource resource = new ClassPathResource("dynamic_pricing.json");
            try (InputStream is = resource.getInputStream()) {
                pricingDataset = objectMapper.readValue(is, new TypeReference<List<Map<String, Object>>>() {});
                System.out.println("Successfully loaded " + pricingDataset.size() + " dynamic pricing dataset records.");
            }
        } catch (Exception e) {
            System.err.println("Failed to load dynamic pricing dataset: " + e.getMessage());
            e.printStackTrace();
        }
    }

    public List<Map<String, Object>> getFullDataset() {
        return pricingDataset;
    }

    public Map<String, Object> getPricingStats() {
        Map<String, Object> stats = new HashMap<>();
        if (pricingDataset.isEmpty()) {
            return stats;
        }

        double totalBaseFare = 0;
        double totalFinalFare = 0;
        double totalIncreasePct = 0;
        double totalDemandScore = 0;
        double totalOccupancy = 0;

        for (Map<String, Object> row : pricingDataset) {
            totalBaseFare += ((Number) row.get("base_fare")).doubleValue();
            totalFinalFare += ((Number) row.get("final_fare")).doubleValue();
            totalIncreasePct += ((Number) row.get("increase_percentage")).doubleValue();
            totalDemandScore += ((Number) row.get("demand_score")).doubleValue();
            totalOccupancy += ((Number) row.get("occupancy_pct")).doubleValue();
        }

        int count = pricingDataset.size();
        stats.put("totalRecords", count);
        stats.put("avgBaseFare", Math.round(totalBaseFare / count));
        stats.put("avgFinalFare", Math.round(totalFinalFare / count));
        stats.put("avgIncreasePct", Math.round((totalIncreasePct / count) * 100.0) / 100.0);
        stats.put("avgDemandScore", Math.round(totalDemandScore / count));
        stats.put("avgOccupancy", Math.round(totalOccupancy / count));

        long festivalTrips = pricingDataset.stream()
                .filter(row -> row.get("festival") != null && !row.get("festival").toString().isEmpty())
                .count();
        stats.put("festivalTripsCount", festivalTrips);

        return stats;
    }

    public double calculateDynamicFare(Bus bus, String travelDate) {
        System.out.println("Travel Date = " + travelDate);
        LocalDate date = null;
        try {
            if (travelDate.contains("-")) {
                String[] parts = travelDate.split("-");
                if (parts[0].length() == 4) {
                    date = LocalDate.parse(travelDate);
                } else {
                    date = LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
                }
            } else {
                date = LocalDate.parse(travelDate);
            }
        } catch (Exception e) {
            System.err.println("Error parsing travelDate: " + travelDate + ", defaulting to today");
            date = LocalDate.now();
        }

        System.out.println(date);
        System.out.println(date.getDayOfWeek());

        // 1. Base Fare
        double baseFare = bus.getFare();

        // 2. Weekend Percentage
        double weekendPct = 0.0;
        switch(date.getDayOfWeek()){
            case FRIDAY:
                weekendPct = 5;
                break;
            case SATURDAY:
                weekendPct = 8;
                break;
            case SUNDAY:
                weekendPct = 12;
                break;
            case THURSDAY:
                weekendPct = 3;
                break;
            case WEDNESDAY:
                weekendPct = 2;
                break;
            default:
                weekendPct = 0;
        }

        System.out.println("Weekend Percentage = " + weekendPct);

        // 3. Festival Percentage
        double festivalPct = 0.0;
        boolean hasFest = false;
        try {
            FestivalResponse festResponse = festivalService.getFestivalDetails(bus.getSource(), bus.getDestination(), date);
            if (festResponse != null && festResponse.isFestivalAvailable()) {
                festivalPct = festResponse.getDynamicPricePercentage();
                hasFest = true;
            }
        } catch (Exception e) {
            System.err.println("Error getting festival details: " + e.getMessage());
        }

        // 4. Occupancy Percentage
        double occupancyRate = 0.0;
        if (bus.getTotalSeats() > 0) {
            occupancyRate = ((double) (bus.getTotalSeats() - bus.getAvailableSeats()) / bus.getTotalSeats()) * 100.0;
        }
        double occupancyPct = 0.0;
        if (occupancyRate > 80) {
            occupancyPct = 10.0;
        } else if (occupancyRate > 65) {
            occupancyPct = 5.0;
        }

        // 5. Demand Percentage
        java.time.DayOfWeek day = date.getDayOfWeek();
        boolean isWeekendVal = day == java.time.DayOfWeek.FRIDAY || day == java.time.DayOfWeek.SATURDAY || day == java.time.DayOfWeek.SUNDAY;
        double demandScore = 50.0 + (isWeekendVal ? 15.0 : 0.0) + (hasFest ? 25.0 : 0.0);
        double demandPct = 0.0;
        if (demandScore > 80) {
            demandPct = 10.0;
        } else if (demandScore >= 65) {
            demandPct = 5.0;
        }

        // Total Percentage
        double totalPercentage = festivalPct + weekendPct + occupancyPct + demandPct;

        System.out.println("Base Fare = " + baseFare);
        System.out.println("Total Percentage = " + totalPercentage);

        // Final Fare calculation
        double increaseAmount = baseFare * totalPercentage / 100.0;
        System.out.println("Increase Amount = " + increaseAmount);
        double finalFare = baseFare + increaseAmount;

        System.out.println("Returning Fare = " + finalFare);

        // Required Prints
        System.out.println("Travel Date = " + travelDate);
        System.out.println(date);
        System.out.println(date.getDayOfWeek());
        System.out.println("Weekend Percentage = " + weekendPct);

        System.out.println("Travel Date = " + travelDate);
        System.out.println("Parsed Date = " + date);
        System.out.println("Day Of Week = " + date.getDayOfWeek());
        System.out.println("Weekend Percentage = " + weekendPct);
        System.out.println("Festival Percentage = " + festivalPct);
        System.out.println("Total Percentage = " + totalPercentage);
        System.out.println("Final Fare = " + finalFare);

        System.out.println("=== Dynamic Pricing ===");
        System.out.println("Travel Date = " + travelDate);
        System.out.println("Day = " + date.getDayOfWeek());
        System.out.println("Festival % = " + festivalPct);
        System.out.println("Weekend % = " + weekendPct);
        System.out.println("Occupancy % = " + occupancyPct);
        System.out.println("Demand % = " + demandPct);
        System.out.println("Total % = " + totalPercentage);
        System.out.println("Final Fare = " + finalFare);

        return finalFare;
    }

    public Map<String, Object> predictDynamicPrice(String source, String destination, String travelDate,
                                                  int occupancyPct, String festival, String weather,
                                                  double baseFare) {
        LocalDate date = null;
        try {
            if (travelDate.contains("-")) {
                String[] parts = travelDate.split("-");
                if (parts[0].length() == 4) {
                    date = LocalDate.parse(travelDate);
                } else {
                    date = LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
                }
            } else {
                date = LocalDate.parse(travelDate);
            }
        } catch (Exception e) {
            System.err.println("Error parsing travelDate: " + travelDate + ", defaulting to Friday");
            date = LocalDate.now();
        }

        double weekPct = 0.0;
        switch(date.getDayOfWeek()){
            case FRIDAY:
                weekPct = 5;
                break;
            case SATURDAY:
                weekPct = 8;
                break;
            case SUNDAY:
                weekPct = 12;
                break;
            case THURSDAY:
                weekPct = 3;
                break;
            case WEDNESDAY:
                weekPct = 2;
                break;
            default:
                weekPct = 0;
        }

        double festivalPct = 0.0;
        boolean hasFest = festival != null && !festival.trim().isEmpty();
        if (hasFest) {
            String festLower = festival.toLowerCase().trim();
            if (festLower.contains("sankranti") || festLower.contains("onam")) {
                festivalPct = 30.0;
            } else if (festLower.contains("diwali")) {
                festivalPct = 35.0;
            } else if (festLower.contains("dussehra") || festLower.contains("ugadi") || festLower.contains("ganesh")) {
                festivalPct = 25.0;
            } else if (festLower.contains("christmas") || festLower.contains("bhogi") || festLower.contains("kanuma") || festLower.contains("holi")) {
                festivalPct = 20.0;
            } else if (festLower.contains("independence")) {
                festivalPct = 15.0;
            } else {
                festivalPct = 10.0;
            }
        }

        double occupancyPctVal = 0.0;
        if (occupancyPct > 80) {
            occupancyPctVal = 10.0;
        } else if (occupancyPct > 65) {
            occupancyPctVal = 5.0;
        }

        double demandPct = 0.0;
        if (occupancyPct > 70) {
            demandPct = 5.0;
        }

        double totalPct = festivalPct + weekPct + occupancyPctVal + demandPct;
        if (totalPct < 0) totalPct = 0;

        String pricingReason = "Normal Pricing";
        java.time.DayOfWeek day = date.getDayOfWeek();
        boolean isWeekend = day == java.time.DayOfWeek.FRIDAY || day == java.time.DayOfWeek.SATURDAY || day == java.time.DayOfWeek.SUNDAY;

        if (hasFest && isWeekend && occupancyPct > 70) {
            pricingReason = "Festival + Weekend + High Demand";
        } else if (hasFest && isWeekend) {
            pricingReason = "Festival + Weekend";
        } else if (hasFest && occupancyPct > 70) {
            pricingReason = "Festival + High Occupancy";
        } else if (isWeekend && occupancyPct > 70) {
            pricingReason = "Weekend + High Demand";
        } else if (hasFest) {
            pricingReason = "Festival";
        } else if (isWeekend) {
            pricingReason = "Weekend";
        } else {
            pricingReason = "Normal Pricing";
        }

        double priceIncreaseAmount = (baseFare * totalPct) / 100.0;
        double finalFare = baseFare + priceIncreaseAmount;

        Map<String, Object> result = new HashMap<>();
        result.put("source", source);
        result.put("destination", destination);
        result.put("baseFare", baseFare);
        result.put("predictedIncreasePct", Math.round(totalPct * 100.0) / 100.0);
        result.put("predictedFinalFare", (double) Math.round(finalFare));
        result.put("basis", pricingReason);
        result.put("demandScore", (int)(50 + (occupancyPct * 0.5)));

        return result;
    }
}
