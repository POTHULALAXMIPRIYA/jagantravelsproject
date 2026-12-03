package com.jagan.service;

import com.jagan.entity.DailyAnalytics;
import com.jagan.repository.DailyAnalyticsRepository;
import com.jagan.repository.BookingIntentRepository;
import com.jagan.repository.BookingRepository;
import com.jagan.entity.BookingIntent;
import com.jagan.dto.FestivalResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import com.jagan.entity.IntentStatus;
import java.util.stream.Collectors;

import java.time.LocalDate;
import java.util.*;

@Service
public class RegressionPredictionEngine implements PredictionEngine {

    @Autowired
    private DailyAnalyticsRepository dailyAnalyticsRepository;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private FestivalService festivalService;

    @Override
    public int predictDemand(String source, String destination, LocalDate date) {
        String routeLabel = source + " - " + destination;
        List<DailyAnalytics> historical = dailyAnalyticsRepository.findByRoute(routeLabel);
        List<BookingIntent> intents = bookingIntentRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(source, destination);

        // Calculate averages from actual historical data, with system-wide averages as fallback
        double avgPassengers = historical.stream().mapToDouble(DailyAnalytics::getTotalPassengers).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getTotalPassengers).average().orElse(15.0)
        );
        double avgConfirmedBookings = historical.stream().mapToDouble(DailyAnalytics::getSuccessfulBookings).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getSuccessfulBookings).average().orElse(10.0)
        );
        double avgSearches = historical.stream().mapToDouble(DailyAnalytics::getTotalBookingIntents).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getTotalBookingIntents).average().orElse(20.0)
        );
        double avgOccupancy = historical.stream().mapToDouble(DailyAnalytics::getOccupancyPercentage).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getOccupancyPercentage).average().orElse(55.0)
        );

        long totalIntentsCount = intents.size();
        long seatSelectedCount = intents.stream().filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.SEAT_SELECTED).count();
        double seatSelectionRate = totalIntentsCount > 0 ? (double) seatSelectedCount / totalIntentsCount : 0.3;

        // Calculate Weighted Components (All scaled to passenger equivalents)
        double confirmedBookingsTerm = avgConfirmedBookings * (avgPassengers / Math.max(1, avgConfirmedBookings));
        double seatSelectionTerm = seatSelectionRate * avgPassengers * 2.0;
        double searchesTerm = avgSearches * (avgPassengers / Math.max(1, avgSearches)) * 0.8;
        double historicalAnalyticsTerm = avgPassengers;

        double festivalMultiplier = 1.0;
        try {
            FestivalResponse festResponse = festivalService.getFestivalDetails(source, destination, date);
            if (festResponse != null && festResponse.isFestivalAvailable()) {
                festivalMultiplier = 1.0 + (festResponse.getExpectedDemandIncrease() / 100.0);
            }
        } catch (Exception e) {}
        double festivalTerm = festivalMultiplier * avgPassengers;

        double weekendMultiplier = 1.0;
        java.time.DayOfWeek day = date.getDayOfWeek();
        if (day == java.time.DayOfWeek.FRIDAY) weekendMultiplier = 1.15;
        else if (day == java.time.DayOfWeek.SATURDAY) weekendMultiplier = 1.25;
        else if (day == java.time.DayOfWeek.SUNDAY) weekendMultiplier = 1.30;
        double weekendTerm = weekendMultiplier * avgPassengers;

        double occupancyTerm = (avgOccupancy / 100.0) * avgPassengers * 1.5;

        double predicted = 0.40 * confirmedBookingsTerm
                         + 0.20 * seatSelectionTerm
                         + 0.15 * searchesTerm
                         + 0.10 * historicalAnalyticsTerm
                         + 0.05 * festivalTerm
                         + 0.05 * weekendTerm
                         + 0.05 * occupancyTerm;

        return Math.max(1, (int) Math.round(predicted));
    }

    @Override
    public double getConfidenceScore(String source, String destination, LocalDate date) {
        String route = source + " - " + destination;
        List<DailyAnalytics> historical = dailyAnalyticsRepository.findByRoute(route);

        if (historical == null || historical.size() < 3) {
            return 35.0; 
        }

        double confidence = 70.0;
        if (historical.size() >= 7) {
            confidence = Math.min(98.0, 75.0 + (historical.size() * 1.5));
        } else {
            confidence = 55.0;
        }

        try {
            FestivalResponse fest = festivalService.getFestivalDetails(source, destination, date);
            if (fest != null && fest.isFestivalAvailable()) {
                confidence -= 5.0;
            }
        } catch (Exception e) {}

        return Math.min(99.0, Math.max(30.0, confidence));
    }

    @Override
    public Map<String, Double> getContributingFactors(String source, String destination, LocalDate date) {
        Map<String, Double> factors = new LinkedHashMap<>();
        factors.put("Confirmed Bookings (40%)", 40.0);
        factors.put("Seat Selection Rate (20%)", 20.0);
        factors.put("Passenger Searches (15%)", 15.0);
        factors.put("Historical Analytics (10%)", 10.0);
        factors.put("Festival Demand (5%)", 5.0);
        factors.put("Weekend Demand (5%)", 5.0);
        factors.put("Occupancy Trend (5%)", 5.0);
        return factors;
    }

    public Map<String, Object> getPredictionDetails(String source, String destination, LocalDate date) {
        String routeLabel = source + " - " + destination;
        List<DailyAnalytics> historical = dailyAnalyticsRepository.findByRoute(routeLabel);
        List<BookingIntent> intents = bookingIntentRepository.findBySourceIgnoreCaseAndDestinationIgnoreCase(source, destination);

        double avgPassengers = historical.stream().mapToDouble(DailyAnalytics::getTotalPassengers).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getTotalPassengers).average().orElse(15.0)
        );
        double avgConfirmedBookings = historical.stream().mapToDouble(DailyAnalytics::getSuccessfulBookings).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getSuccessfulBookings).average().orElse(10.0)
        );
        double avgSearches = historical.stream().mapToDouble(DailyAnalytics::getTotalBookingIntents).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getTotalBookingIntents).average().orElse(20.0)
        );
        double avgOccupancy = historical.stream().mapToDouble(DailyAnalytics::getOccupancyPercentage).average().orElse(
            dailyAnalyticsRepository.findAll().stream().mapToDouble(DailyAnalytics::getOccupancyPercentage).average().orElse(55.0)
        );

        long totalIntentsCount = intents.size();
        long seatSelectedCount = intents.stream().filter(i -> i.getStatus() == com.jagan.entity.IntentStatus.SEAT_SELECTED).count();
        double seatSelectionRate = totalIntentsCount > 0 ? (double) seatSelectedCount / totalIntentsCount : 0.3;

        // Calculate Weighted Components (All scaled to passenger equivalents)
        double confirmedBookingsTerm = avgConfirmedBookings * (avgPassengers / Math.max(1, avgConfirmedBookings));
        double seatSelectionTerm = seatSelectionRate * avgPassengers * 2.0;
        double searchesTerm = avgSearches * (avgPassengers / Math.max(1, avgSearches)) * 0.8;
        double historicalAnalyticsTerm = avgPassengers;

        double festivalMultiplier = 1.0;
        String festivalName = "None";
        try {
            FestivalResponse festResponse = festivalService.getFestivalDetails(source, destination, date);
            if (festResponse != null && festResponse.isFestivalAvailable()) {
                festivalMultiplier = 1.0 + (festResponse.getExpectedDemandIncrease() / 100.0);
                festivalName = festResponse.getFestivalName();
            }
        } catch (Exception e) {}
        double festivalTerm = festivalMultiplier * avgPassengers;

        double weekendMultiplier = 1.0;
        java.time.DayOfWeek day = date.getDayOfWeek();
        if (day == java.time.DayOfWeek.FRIDAY) weekendMultiplier = 1.15;
        else if (day == java.time.DayOfWeek.SATURDAY) weekendMultiplier = 1.25;
        else if (day == java.time.DayOfWeek.SUNDAY) weekendMultiplier = 1.30;
        double weekendTerm = weekendMultiplier * avgPassengers;

        double occupancyTerm = (avgOccupancy / 100.0) * avgPassengers * 1.5;

        double predicted = 0.40 * confirmedBookingsTerm
                         + 0.20 * seatSelectionTerm
                         + 0.15 * searchesTerm
                         + 0.10 * historicalAnalyticsTerm
                         + 0.05 * festivalTerm
                         + 0.05 * weekendTerm
                         + 0.05 * occupancyTerm;
        int finalPrediction = Math.max(1, (int) Math.round(predicted));

        Map<String, Object> details = new HashMap<>();
        details.put("predicted", finalPrediction);
        details.put("trendFactor", (avgConfirmedBookings > 0) ? (avgPassengers / avgConfirmedBookings - 1.0) * 100.0 : 0.0);
        details.put("festivalFactor", (festivalMultiplier - 1.0) * 100.0);
        details.put("weekendFactor", (weekendMultiplier - 1.0) * 100.0);
        details.put("occupancyFactor", avgOccupancy);
        details.put("conversionFactor", (avgSearches > 0) ? (avgConfirmedBookings / avgSearches) * 100.0 : 50.0);
        details.put("averageOccupancy", avgOccupancy);
        details.put("festivalName", festivalName);
        
        double confidence = getConfidenceScore(source, destination, date);

        StringBuilder sb = new StringBuilder();
        sb.append("Confirmed Bookings Contribution (40%): ").append(Math.round(confirmedBookingsTerm * 0.4)).append(" passengers\n");
        sb.append("Seat Selection Contribution (20%): ").append(Math.round(seatSelectionTerm * 0.2)).append(" passengers\n");
        sb.append("Passenger Searches Contribution (15%): ").append(Math.round(searchesTerm * 0.15)).append(" passengers\n");
        sb.append("Historical Analytics Contribution (10%): ").append(Math.round(historicalAnalyticsTerm * 0.1)).append(" passengers\n");
        sb.append("Festival Demand Contribution (5%): ").append(Math.round(festivalTerm * 0.05)).append(" passengers\n");
        sb.append("Weekend Demand Contribution (5%): ").append(Math.round(weekendTerm * 0.05)).append(" passengers\n");
        sb.append("Occupancy Trend Contribution (5%): ").append(Math.round(occupancyTerm * 0.05)).append(" passengers\n");
        details.put("explanation", sb.toString());

        return details;
    }
}
