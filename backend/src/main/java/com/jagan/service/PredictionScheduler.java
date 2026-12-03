package com.jagan.service;

import com.jagan.entity.Bus;
import com.jagan.entity.PredictionHistory;
import com.jagan.repository.BusRepository;
import com.jagan.repository.PredictionHistoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Component
public class PredictionScheduler {

    @Autowired
    private DailyAggregationService dailyAggregationService;

    @Autowired
    private PredictionEngine predictionEngine;

    @Autowired
    private PredictionHistoryRepository predictionHistoryRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private com.jagan.repository.BookingRepository bookingRepository;

    @Autowired
    private com.jagan.repository.DailyAnalyticsRepository dailyAnalyticsRepository;

    @Autowired
    private com.jagan.repository.BookingIntentRepository bookingIntentRepository;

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

    // Automated scheduler and startup hooks removed. Generate predictions programmatically.

    public void generateAndStoreAllPredictions() {
        List<com.jagan.entity.DailyAnalytics> analyticsList = dailyAnalyticsRepository.findAll();
        Set<String> routesSet = analyticsList.stream()
                .map(da -> {
                    String r = da.getRoute();
                    if (r != null && r.contains(" - ")) {
                        String[] parts = r.split(" - ");
                        return parts[0].trim() + "-" + parts[1].trim();
                    }
                    return r;
                })
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        List<Bus> buses = busRepository.findAll();

        LocalDate today = LocalDate.now();
        List<LocalDate> targetDates = Arrays.asList(
            today.plusDays(1), // Tomorrow
            today.plusWeeks(1), // Next Week
            today.plusMonths(1) // Next Month
        );

        for (String rStr : routesSet) {
            String[] parts = rStr.split("-");
            if (parts.length != 2) continue;
            String source = parts[0].trim();
            String destination = parts[1].trim();
            String routeLabel = source + " - " + destination;

            for (LocalDate date : targetDates) {
                // Check capacity
                int totalCapacity = buses.stream()
                        .filter(b -> b.getSource().equalsIgnoreCase(source) && b.getDestination().equalsIgnoreCase(destination))
                        .mapToInt(Bus::getTotalSeats)
                        .sum();
                if (totalCapacity == 0) totalCapacity = 100;

                List<com.jagan.entity.DailyAnalytics> historical = dailyAnalyticsRepository.findByRoute(routeLabel);
                int recordsCount = (historical != null) ? historical.size() : 0;

                Map<String, Object> details = ((RegressionPredictionEngine) predictionEngine).getPredictionDetails(source, destination, date);
                int predicted = (Integer) details.get("predicted");
                double confidence = predictionEngine.getConfidenceScore(source, destination, date);
                
                double trendFactor = (Double) details.get("trendFactor");
                double festivalFactor = (Double) details.get("festivalFactor");
                double weekendFactor = (Double) details.get("weekendFactor");
                double occupancyFactor = (Double) details.get("occupancyFactor");
                double conversionFactor = (Double) details.get("conversionFactor");
                double avgOccupancy = (Double) details.get("averageOccupancy");
                String festivalName = (String) details.get("festivalName");
                String explanation = (String) details.get("explanation");

                String recommendationStr = "Maintain current fleet";
                String recommendationStatusStr = "MAINTAIN";
                int recommendedBuses = 0;

                if (recordsCount < 7) {
                    predicted = 0;
                    recommendationStr = "Maintain current fleet. Reason: Insufficient historical data to recommend changes.";
                    explanation = String.format("Prediction Status:\nInsufficient historical data\n\nHistorical Records:\n%d of 7\n\nConfidence:\n%.0f%%", recordsCount, confidence);
                } else {
                    if (predicted > totalCapacity + 30) {
                        recommendedBuses = (int) Math.ceil((double) (predicted - totalCapacity) / 40.0);
                        recommendationStr = "Add " + recommendedBuses + " buses";
                        recommendationStatusStr = "ADD_BUSES";
                        if (!"None".equalsIgnoreCase(festivalName)) {
                            recommendationStr += ". Reason: Expected demand exceeds capacity by " + (predicted - totalCapacity) + " passengers due to historical " + festivalName + " travel patterns and increasing booking trends.";
                        } else {
                            recommendationStr += ". Reason: Expected demand exceeds capacity by " + (predicted - totalCapacity) + " passengers due to increasing booking trends.";
                        }
                    } else if (predicted > totalCapacity) {
                        recommendedBuses = 1;
                        recommendationStr = "Increase AC Sleeper capacity";
                        recommendationStatusStr = "INCREASE_CAPACITY";
                        if (!"None".equalsIgnoreCase(festivalName)) {
                            recommendationStr += ". Reason: Expected demand exceeds capacity by " + (predicted - totalCapacity) + " passengers due to historical " + festivalName + " travel patterns and high occupancy rates (" + Math.round(avgOccupancy) + "%).";
                        } else {
                            recommendationStr += ". Reason: Expected demand exceeds capacity by " + (predicted - totalCapacity) + " passengers due to high occupancy rates (" + Math.round(avgOccupancy) + "%).";
                        }
                    } else if (predicted < totalCapacity * 0.5 && totalCapacity > 40) {
                        recommendedBuses = -1;
                        recommendationStr = "Reduce one bus due to low demand";
                        recommendationStatusStr = "REDUCE_FLEET";
                        recommendationStr += ". Reason: Expected occupancy is low (" + Math.round((double) predicted / totalCapacity * 100.0) + "%) and demand trend is declining.";
                    } else {
                        recommendationStr += ". Reason: Current capacity of " + totalCapacity + " seats matches expected demand of " + predicted + " passengers.";
                    }
                }

                PredictionHistory ph = predictionHistoryRepository.findByRouteAndPredictionDate(routeLabel, date)
                        .orElse(new PredictionHistory());

                ph.setRoute(routeLabel);
                ph.setPredictionDate(date);
                ph.setPredictedPassengers(predicted);
                
                // Calculate actual bookings count from the database
                long actualCount = 0;
                try {
                    actualCount = bookingRepository.findAll().stream()
                        .filter(b -> source.equalsIgnoreCase(b.getFromCity())
                            && destination.equalsIgnoreCase(b.getToCity())
                            && parseLocalDate(b.getJourneyDate()).equals(date)
                            && ("CONFIRMED".equals(b.getStatus()) || "COMPLETED".equals(b.getStatus())))
                        .count();
                } catch (Exception e) {
                    System.err.println("Error querying actual bookings: " + e.getMessage());
                }
                ph.setActualPassengers((int) actualCount);
                
                // Accuracy calculations using (Actual / Predicted) * 100
                if (ph.getPredictedPassengers() > 0) {
                    double accuracy = ((double) ph.getActualPassengers() / ph.getPredictedPassengers()) * 100.0;
                    ph.setPredictionAccuracy(Math.round(Math.min(100.0, Math.max(0.0, accuracy)) * 10.0) / 10.0);
                } else {
                    ph.setPredictionAccuracy(ph.getActualPassengers() == 0 ? 100.0 : 0.0);
                }

                ph.setRecommendedBuses(recommendedBuses);
                ph.setRecommendationStatus(recommendationStatusStr);
                ph.setRecommendation(recommendationStr);
                ph.setConfidenceScore(confidence);
                ph.setTrendFactor(trendFactor);
                ph.setFestivalFactor(festivalFactor);
                ph.setWeekendFactor(weekendFactor);
                ph.setOccupancyFactor(occupancyFactor);
                ph.setConversionFactor(conversionFactor);
                ph.setExplanation(explanation);
                ph.setGeneratedTimestamp(LocalDateTime.now());

                System.out.println("Before PredictionHistory save");
                predictionHistoryRepository.save(ph);
                System.out.println("After PredictionHistory save");
            }
        }
        System.out.println("PREDICTION HISTORY UPDATED");
    }

    @Scheduled(fixedRate = 30000)
    @org.springframework.transaction.annotation.Transactional
    public void cleanupBookingIntentTimeouts() {
        LocalDateTime now = LocalDateTime.now();
        
        // Case 1: VIEWED_BUS -> 20 minutes -> ABANDONED
        List<com.jagan.entity.BookingIntent> viewedBusTimeouts = bookingIntentRepository.findAll().stream()
            .filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.VIEWED_BUS
                    && i.getSearchTimestamp() != null
                    && i.getSearchTimestamp().isBefore(now.minusMinutes(20)))
            .collect(Collectors.toList());
        
        for (com.jagan.entity.BookingIntent i : viewedBusTimeouts) {
            i.setStatus(com.jagan.entity.IntentStatus.ABANDONED);
            i.setConfidenceScore(0.00);
            bookingIntentRepository.save(i);
            System.out.println("BookingIntent ID " + i.getId() + " timed out (VIEWED_BUS 20m) and marked as ABANDONED.");
        }

        // Case 2: SEAT_SELECTED -> 15 minutes -> PAYMENT_TIMEOUT -> ABANDONED
        List<com.jagan.entity.BookingIntent> seatSelectedTimeouts = bookingIntentRepository.findAll().stream()
            .filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.SEAT_SELECTED
                    && i.getSearchTimestamp() != null
                    && i.getSearchTimestamp().isBefore(now.minusMinutes(15)))
            .collect(Collectors.toList());
        
        for (com.jagan.entity.BookingIntent i : seatSelectedTimeouts) {
            i.setStatus(com.jagan.entity.IntentStatus.PAYMENT_TIMEOUT);
            bookingIntentRepository.save(i);
            
            i.setStatus(com.jagan.entity.IntentStatus.ABANDONED);
            i.setConfidenceScore(0.00);
            bookingIntentRepository.save(i);
            System.out.println("BookingIntent ID " + i.getId() + " timed out (SEAT_SELECTED 15m) and marked as PAYMENT_TIMEOUT -> ABANDONED.");
        }
    }
}
