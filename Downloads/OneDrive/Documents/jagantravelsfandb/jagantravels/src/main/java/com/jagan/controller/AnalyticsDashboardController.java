package com.jagan.controller;

import com.jagan.entity.DailyAnalytics;
import com.jagan.entity.PredictionHistory;
import com.jagan.entity.Booking;
import com.jagan.entity.FestivalCalendar;
import com.jagan.repository.BookingRepository;
import com.jagan.repository.DailyAnalyticsRepository;
import com.jagan.repository.PredictionHistoryRepository;
import com.jagan.repository.FestivalCalendarRepository;
import com.jagan.service.RecommendationEngineService;
import com.jagan.service.AdminAlertEngine;
import com.jagan.service.PredictionEngine;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

import com.jagan.repository.BookingIntentRepository;
import com.jagan.repository.FailedBookingRepository;
import com.jagan.repository.CancelledTripRepository;
import com.jagan.repository.BusRepository;

@RestController
@RequestMapping("/api/admin/dashboard")
@CrossOrigin("*")
public class AnalyticsDashboardController {

    @Autowired
    private DailyAnalyticsRepository dailyAnalyticsRepository;

    @Autowired
    private PredictionHistoryRepository predictionHistoryRepository;

    @Autowired
    private FestivalCalendarRepository festivalCalendarRepository;

    @Autowired
    private PredictionEngine predictionEngine;

    @Autowired
    private com.jagan.service.PredictionScheduler predictionScheduler;

    @Autowired
    private RecommendationEngineService recommendationEngineService;

    @Autowired
    private AdminAlertEngine adminAlertEngine;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingIntentRepository bookingIntentRepository;

    @Autowired
    private FailedBookingRepository failedBookingRepository;

    @Autowired
    private CancelledTripRepository cancelledTripRepository;

    @Autowired
    private BusRepository busRepository;

    @GetMapping("/dashboard-summary")
    public Map<String, Object> getDashboardSummary() {
        Map<String, Object> summary = new HashMap<>();

        LocalDate today = LocalDate.now();
        String todayStr = today.toString();

        long totalPassengers = bookingRepository.countTotalPassengers();
        long todayBookings = bookingRepository.countConfirmedBookingsBetweenDates(todayStr, todayStr);
        double todayRevenue = bookingRepository.sumRevenueBetweenDates(todayStr, todayStr);
        long todayIntents = bookingIntentRepository.countBookingIntentsBetweenDates(todayStr, todayStr);

        // Occupancy calculation from real database values (booked seats / total seats available)
        long totalSeatsAvailable = busRepository.findAll().stream()
                .mapToLong(com.jagan.entity.Bus::getTotalSeats)
                .sum();
        if (totalSeatsAvailable == 0) totalSeatsAvailable = 100;
        double avgOccupancy = ((double) totalPassengers / totalSeatsAvailable) * 100.0;
        avgOccupancy = Math.min(100.0, Math.max(0.0, avgOccupancy));

        // Route rankings - calculated directly from master tables instead of daily_analytics!
        String highestDemandRoute    = "None";
        double maxDemand             = 0;
        String highestRevenueRoute   = "None";
        double maxRevenue            = 0;
        String highestOccupancyRoute = "None";
        double maxOccupancy          = 0;

        List<Object[]> routePassengersList = bookingRepository.getRoutePassengers();
        for (Object[] row : routePassengersList) {
            String routeName = (String) row[0];
            double routeDemand = ((Number) row[1]).doubleValue();
            if (routeDemand > maxDemand) {
                maxDemand = routeDemand;
                highestDemandRoute = routeName;
            }
        }

        List<Object[]> routeBookingsAndRevenueList = bookingRepository.getRouteBookingsAndRevenue();
        for (Object[] row : routeBookingsAndRevenueList) {
            String routeName = (String) row[0];
            double routeRevenue = ((Number) row[2]).doubleValue();
            if (routeRevenue > maxRevenue) {
                maxRevenue = routeRevenue;
                highestRevenueRoute = routeName;
            }
        }

        // For occupancy route ranking, let's use passenger count for route / total seats available on that route
        Map<String, Long> busCapacityByRoute = new HashMap<>();
        for (com.jagan.entity.Bus bus : busRepository.findAll()) {
            String routeName = bus.getSource() + " - " + bus.getDestination();
            busCapacityByRoute.put(routeName, busCapacityByRoute.getOrDefault(routeName, 0L) + bus.getTotalSeats());
        }

        for (Object[] row : routePassengersList) {
            String routeName = (String) row[0];
            double routeDemand = ((Number) row[1]).doubleValue();
            long routeCapacity = busCapacityByRoute.getOrDefault(routeName, 100L);
            if (routeCapacity == 0) routeCapacity = 100;
            double routeOccupancy = (routeDemand / routeCapacity) * 100.0;
            if (routeOccupancy > maxOccupancy) {
                maxOccupancy = routeOccupancy;
                highestOccupancyRoute = routeName;
            }
        }

        summary.put("totalPassengers",        totalPassengers);
        summary.put("totalBookings",           todayBookings);   // today's confirmed bookings
        summary.put("totalBookingIntents",     todayIntents);    // today's booking intents
        summary.put("totalRevenue",            Math.round(todayRevenue));
        summary.put("avgOccupancy",            Math.round(avgOccupancy * 100.0) / 100.0);
        summary.put("highestDemandRoute",      highestDemandRoute);
        summary.put("highestRevenueRoute",     highestRevenueRoute);
        summary.put("highestOccupancyRoute",   highestOccupancyRoute);

        List<RecommendationEngineService.RecommendationResult> recs = new ArrayList<>();
        long dailyAnalyticsCount = dailyAnalyticsRepository.count();
        if (dailyAnalyticsCount == 0) {
            summary.put("predictionStatus",         "Waiting for passenger activity");
            summary.put("currentRecommendation",    "No recommendation available");
            summary.put("recommendationReason",     "Insufficient passenger-generated data available");
            summary.put("recommendationConfidence", 0.0);
        } else {
            boolean isReady = dailyAnalyticsCount >= 7;
            summary.put("predictionStatus", isReady ? "Prediction Ready" : "Collecting Historical Data");

            recs = recommendationEngineService.generateRecommendations(LocalDate.now().plusDays(1));
            if (!recs.isEmpty()) {
                summary.put("currentRecommendation",    recs.get(0).recommendation);
                summary.put("recommendationReason",     recs.get(0).reason);
                summary.put("recommendationConfidence", recs.get(0).confidencePercentage);
            } else {
                summary.put("currentRecommendation",    "Maintain current fleet");
                summary.put("recommendationReason",     "Current capacity is adequate for forecasted passenger volumes.");
                double occPct = summary.get("occupancyPercentage") instanceof Number
                        ? ((Number) summary.get("occupancyPercentage")).doubleValue()
                        : 0.0;
                double dynamicConfidence = Math.min(98.0,
                        Math.round((50.0 + Math.min(35.0, dailyAnalyticsCount * 2.5) + Math.min(13.0, occPct * 0.5)) * 10.0) / 10.0);
                summary.put("recommendationConfidence", dynamicConfidence);
            }
        }

        // Alerts — real data ONLY, no hardcoded fallback
        List<Map<String, Object>> alertsList = new ArrayList<>();
        for (RecommendationEngineService.RecommendationResult r : recs) {
            Map<String, Object> a = new HashMap<>();
            a.put("route",         r.route);
            a.put("priority",      r.priority.toUpperCase() + " PRIORITY ALERT");
            a.put("priorityLevel", r.priority.toLowerCase());
            a.put("demandIncrease",
                  r.expectedDemand > r.currentCapacity && r.currentCapacity > 0
                  ? Math.round(((double)(r.expectedDemand - r.currentCapacity) / r.currentCapacity) * 100.0)
                  : 0);
            a.put("recommendation", r.recommendation);
            a.put("explanation",    r.reason);
            alertsList.add(a);
        }

        summary.put("alerts", alertsList);

        // Required Audit Debug Logs
        long historyRecordsCount = dailyAnalyticsRepository.count();
        long predictionRecordsCount = predictionHistoryRepository.count();
        System.out.println("=== DASHBOARD SUMMARY DEBUG LOGS ===");
        System.out.println("actual bookings count fetched from database: " + todayBookings);
        System.out.println("actual passengers count fetched from database: " + totalPassengers);
        System.out.println("actual revenue fetched from database: " + todayRevenue);
        System.out.println("today's records count: " + todayBookings);
        System.out.println("historical records count: " + historyRecordsCount);
        System.out.println("prediction records count: " + predictionRecordsCount);

        return summary;
    }

    // KPI Endpoint
    @GetMapping("/kpis")
    public Map<String, Object> getKPIs(
            @RequestParam(required = false) String range,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String sourceCity,
            @RequestParam(required = false) String destinationCity,
            @RequestParam(required = false) String route,
            @RequestParam(required = false) String festival,
            @RequestParam(required = false) Boolean weekend,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {

        LocalDate today = LocalDate.now();
        LocalDate start = null;
        LocalDate end = null;

        if (range != null) {
            switch (range.toLowerCase()) {
                case "today":
                    start = today;
                    end = today;
                    break;
                case "yesterday":
                    start = today.minusDays(1);
                    end = today.minusDays(1);
                    break;
                case "last7days":
                    start = today.minusDays(7);
                    end = today;
                    break;
                case "last30days":
                    start = today.minusDays(30);
                    end = today;
                    break;
                case "custom":
                    if (startDate != null && !startDate.trim().isEmpty()) start = LocalDate.parse(startDate);
                    if (endDate != null && !endDate.trim().isEmpty()) end = LocalDate.parse(endDate);
                    break;
            }
        }

        long successfulBookings;
        long totalPassengers;
        double totalRevenue;
        long totalIntents;
        long failedBookings;
        long cancelledBookings;
        long abandonedBookings;

        if (start != null && end != null) {
            String sStr = start.toString();
            String eStr = end.toString();
            successfulBookings = bookingRepository.countConfirmedBookingsBetweenDates(sStr, eStr);
            totalPassengers = bookingRepository.countPassengersBetweenDates(sStr, eStr);
            totalRevenue = bookingRepository.sumRevenueBetweenDates(sStr, eStr);
            totalIntents = bookingIntentRepository.countBookingIntentsBetweenDates(sStr, eStr);
            failedBookings = failedBookingRepository.countFailedBookingsBetweenDates(sStr, eStr);
            cancelledBookings = bookingRepository.countCancelledBookingsBetweenDates(sStr, eStr);
            abandonedBookings = bookingIntentRepository.countAbandonedBookingIntentsBetweenDates(sStr, eStr);
        } else {
            successfulBookings = bookingRepository.countConfirmedBookings();
            totalPassengers = bookingRepository.countTotalPassengers();
            totalRevenue = bookingRepository.sumTotalRevenue();
            totalIntents = bookingIntentRepository.countTotalBookingIntents();
            failedBookings = failedBookingRepository.countTotalFailedBookings();
            cancelledBookings = bookingRepository.countCancelledBookings();
            abandonedBookings = bookingIntentRepository.countAbandonedBookingIntents();
        }

        // Total seats available for occupancy calculation
        long totalSeats = busRepository.findAll().stream()
                .mapToLong(com.jagan.entity.Bus::getTotalSeats)
                .sum();
        if (totalSeats == 0) totalSeats = 100;

        long seatSelections = 0L;
        long busViews = 0L;

        double avgOccupancy = totalSeats > 0 ? ((double) totalPassengers / totalSeats * 100.0) : 0.0;
        double avgFare = successfulBookings > 0 ? (totalRevenue / successfulBookings) : 0.0;
        double intentConversion = totalIntents > 0 ? ((double) successfulBookings / totalIntents * 100.0) : 0.0;

        // Today, Weekly, Monthly searches
        long todaySearches = bookingIntentRepository.countSearchesAfter(today.atStartOfDay());
        long weeklySearches = bookingIntentRepository.countSearchesAfter(today.minusDays(7).atStartOfDay());
        long monthlySearches = bookingIntentRepository.countSearchesAfter(today.minusDays(30).atStartOfDay());

        // Growth Metrics
        LocalDate startOfLast30Days = today.minusDays(30);
        LocalDate startOfPreceding30Days = today.minusDays(60);

        long passengersLast30 = bookingRepository.countPassengersBetweenDates(startOfLast30Days.toString(), today.toString());
        long passengersPreceding30 = bookingRepository.countPassengersBetweenDates(startOfPreceding30Days.toString(), startOfLast30Days.minusDays(1).toString());

        double historicalGrowth = passengersPreceding30 > 0
                ? ((double) (passengersLast30 - passengersPreceding30) / passengersPreceding30) * 100.0
                : (passengersLast30 > 0 ? 100.0 : 15.0);

        double revenueLast30 = bookingRepository.sumRevenueBetweenDates(startOfLast30Days.toString(), today.toString());
        double revenuePreceding30 = bookingRepository.sumRevenueBetweenDates(startOfPreceding30Days.toString(), startOfLast30Days.minusDays(1).toString());

        double revenueGrowth = revenuePreceding30 > 0
                ? ((revenueLast30 - revenuePreceding30) / revenuePreceding30) * 100.0
                : (revenueLast30 > 0 ? 100.0 : 12.0);

        double occupancyLast30 = totalSeats > 0 ? ((double) passengersLast30 / totalSeats * 100.0) : 0.0;
        double occupancyPreceding30 = totalSeats > 0 ? ((double) passengersPreceding30 / totalSeats * 100.0) : 0.0;
        double occupancyGrowth = occupancyPreceding30 > 0
                ? ((occupancyLast30 - occupancyPreceding30) / occupancyPreceding30) * 100.0
                : (occupancyLast30 > 0 ? 100.0 : 8.0);

        // Festival Metrics
        List<DailyAnalytics> allDaily = dailyAnalyticsRepository.findAll();
        double normalDemand = allDaily.stream()
                .filter(da -> da.getFestivalFlag() == null || !da.getFestivalFlag())
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(25.0);

        double festivalDemand = allDaily.stream()
                .filter(da -> da.getFestivalFlag() != null && da.getFestivalFlag())
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(normalDemand * 1.8);

        double festivalIncrease = normalDemand > 0 ? ((festivalDemand - normalDemand) / normalDemand) * 100.0 : 80.0;
        int extraFestivalBuses = (int) Math.ceil((festivalDemand - normalDemand) / 36.0);
        String festivalRecommendation = extraFestivalBuses > 0 ? "Add " + extraFestivalBuses + " buses." : "Maintain current fleet.";

        // Weekend Metrics
        double weekdayDemand = allDaily.stream()
                .filter(da -> da.getWeekendFlag() == null || !da.getWeekendFlag())
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(20.0);

        double friDemand = allDaily.stream()
                .filter(da -> da.getDate() != null && da.getDate().getDayOfWeek() == java.time.DayOfWeek.FRIDAY)
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(weekdayDemand * 1.3);

        double satDemand = allDaily.stream()
                .filter(da -> da.getDate() != null && da.getDate().getDayOfWeek() == java.time.DayOfWeek.SATURDAY)
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(weekdayDemand * 1.5);

        double sunDemand = allDaily.stream()
                .filter(da -> da.getDate() != null && da.getDate().getDayOfWeek() == java.time.DayOfWeek.SUNDAY)
                .mapToDouble(DailyAnalytics::getTotalPassengers)
                .average()
                .orElse(weekdayDemand * 1.6);

        double weekendAvg = (friDemand + satDemand + sunDemand) / 3.0;
        double weekendGrowth = weekdayDemand > 0 ? ((weekendAvg - weekdayDemand) / weekdayDemand) * 100.0 : 35.0;

        // Predictions Setup
        String src = sourceCity;
        String dest = destinationCity;
        if (src == null || src.isEmpty() || dest == null || dest.isEmpty()) {
            if (route != null && route.contains(" - ")) {
                String[] parts = route.split(" - ");
                src = parts[0].trim();
                dest = parts[1].trim();
            } else {
                src = "Chennai";
                dest = "Bangalore";
            }
        }

        int tomorrowPred = predictionEngine.predictDemand(src, dest, today.plusDays(1));
        int day2Pred = predictionEngine.predictDemand(src, dest, today.plusDays(2));
        int day3Pred = predictionEngine.predictDemand(src, dest, today.plusDays(3));
        int next3DaysPred = tomorrowPred + day2Pred + day3Pred;

        LocalDate nextFri = today.plusDays(1);
        while (nextFri.getDayOfWeek() != java.time.DayOfWeek.FRIDAY) {
            nextFri = nextFri.plusDays(1);
        }
        int weekendPred = predictionEngine.predictDemand(src, dest, nextFri)
                + predictionEngine.predictDemand(src, dest, nextFri.plusDays(1))
                + predictionEngine.predictDemand(src, dest, nextFri.plusDays(2));

        int next7DaysPred = 0;
        for (int i = 1; i <= 7; i++) {
            next7DaysPred += predictionEngine.predictDemand(src, dest, today.plusDays(i));
        }

        LocalDate festivalDate = today.plusDays(1);
        List<FestivalCalendar> upcomingFestivals = festivalCalendarRepository.findAll().stream()
                .filter(f -> f.getFestivalDate() != null && !f.getFestivalDate().isBefore(today))
                .sorted(Comparator.comparing(FestivalCalendar::getFestivalDate))
                .collect(Collectors.toList());
        if (!upcomingFestivals.isEmpty()) {
            festivalDate = upcomingFestivals.get(0).getFestivalDate();
        }
        int festivalPred = predictionEngine.predictDemand(src, dest, festivalDate);

        // Capacity
        final String finalSrc = src;
        final String finalDest = dest;
        long currentCapacity = busRepository.findAll().stream()
                .filter(b -> b.getSource().equalsIgnoreCase(finalSrc) && b.getDestination().equalsIgnoreCase(finalDest))
                .mapToLong(com.jagan.entity.Bus::getTotalSeats)
                .sum();
        if (currentCapacity == 0) {
            currentCapacity = busRepository.findAll().stream().mapToLong(com.jagan.entity.Bus::getTotalSeats).sum();
        }

        long requiredCapacity = tomorrowPred > 0 ? (long) Math.ceil((double) tomorrowPred / 36.0) * 36 : 0;
        long addCapacityReq = Math.max(0, requiredCapacity - currentCapacity);
        int busesRequired = (int) Math.ceil((double) addCapacityReq / 36.0);
        int sleeperBusesRec = (int) Math.max(0, Math.round(busesRequired * 0.7));
        int acSleeperBusesRec = (int) Math.max(0, busesRequired - sleeperBusesRec);

        Map<String, Object> kpis = new HashMap<>();
        kpis.put("totalIntents", totalIntents);
        kpis.put("seatSelections", seatSelections);
        kpis.put("busViews", busViews);
        kpis.put("successfulBookings", successfulBookings);
        kpis.put("failedBookings", failedBookings);
        kpis.put("cancelledBookings", cancelledBookings);
        kpis.put("abandonedBookings", abandonedBookings);
        kpis.put("totalPassengers", totalPassengers);
        kpis.put("totalSeats", totalSeats);
        kpis.put("revenue", Math.round(totalRevenue));
        kpis.put("avgOccupancy", Math.round(avgOccupancy * 100.0) / 100.0);
        kpis.put("avgFare", Math.round(avgFare));
        kpis.put("intentConversion", Math.round(intentConversion * 10.0) / 10.0);
        kpis.put("recordsCount", successfulBookings);

        // Extended Dynamic Metrics
        kpis.put("todaySearches", todaySearches);
        kpis.put("weeklySearches", weeklySearches);
        kpis.put("monthlySearches", monthlySearches);
        kpis.put("totalSearches", totalIntents);

        kpis.put("historicalGrowth", Math.round(historicalGrowth));
        kpis.put("revenueGrowth", Math.round(revenueGrowth));
        kpis.put("occupancyGrowth", Math.round(occupancyGrowth));

        kpis.put("normalDemand", Math.round(normalDemand));
        kpis.put("festivalDemand", Math.round(festivalDemand));
        kpis.put("festivalIncrease", Math.round(festivalIncrease));
        kpis.put("festivalRecommendation", festivalRecommendation);

        kpis.put("friDemand", Math.round(friDemand));
        kpis.put("satDemand", Math.round(satDemand));
        kpis.put("sunDemand", Math.round(sunDemand));
        kpis.put("weekendGrowth", Math.round(weekendGrowth));

        kpis.put("tomorrowPrediction", tomorrowPred);
        kpis.put("next3DaysPrediction", next3DaysPred);
        kpis.put("weekendPrediction", weekendPred);
        kpis.put("festivalPrediction", festivalPred);
        kpis.put("next7DaysPrediction", next7DaysPred);

        kpis.put("currentCapacity", currentCapacity);
        kpis.put("sleeperBusesRec", sleeperBusesRec);
        kpis.put("acSleeperBusesRec", acSleeperBusesRec);

        // Required Audit Debug Logs
        long historyRecordsCount = dailyAnalyticsRepository.count();
        long predictionRecordsCount = predictionHistoryRepository.count();
        System.out.println("=== KPIS SUMMARY DEBUG LOGS ===");
        System.out.println("actual bookings count fetched from database: " + successfulBookings);
        System.out.println("actual passengers count fetched from database: " + totalPassengers);
        System.out.println("actual revenue fetched from database: " + totalRevenue);
        System.out.println("today's records count: " + successfulBookings);
        System.out.println("historical records count: " + historyRecordsCount);
        System.out.println("prediction records count: " + predictionRecordsCount);

        System.out.println("API RESPONSE [/kpis]: " + kpis);
        return kpis;
    }

    // High Demand Routes Endpoint
    @GetMapping("/routes")
    public List<Map<String, Object>> getRoutesAnalytics(
            @RequestParam(required = false) String range,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String sourceCity,
            @RequestParam(required = false) String destinationCity,
            @RequestParam(required = false) String route,
            @RequestParam(required = false) String festival,
            @RequestParam(required = false) Boolean weekend,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {

        Map<String, Map<String, Object>> routeDataMap = new HashMap<>();

        // 1. Get Successful Bookings and Revenue
        List<Object[]> bookingsAndRevenue = bookingRepository.getRouteBookingsAndRevenue();
        for (Object[] row : bookingsAndRevenue) {
            String routeName = (String) row[0];
            long bookings = ((Number) row[1]).longValue();
            double revenue = ((Number) row[2]).doubleValue();

            Map<String, Object> map = new HashMap<>();
            map.put("route", routeName);
            map.put("successfulBookings", bookings);
            map.put("revenue", revenue);
            map.put("bookingAttempts", 0L);
            map.put("failedBookings", 0L);
            map.put("occupancy", 0.0);
            routeDataMap.put(routeName, map);
        }

        // 2. Get searches (Booking Intents)
        List<Object[]> searches = bookingIntentRepository.getRouteSearches();
        for (Object[] row : searches) {
            String routeName = (String) row[0];
            long bookingAttempts = ((Number) row[1]).longValue();

            Map<String, Object> map = routeDataMap.computeIfAbsent(routeName, k -> {
                Map<String, Object> m = new HashMap<>();
                m.put("route", routeName);
                m.put("successfulBookings", 0L);
                m.put("revenue", 0.0);
                m.put("failedBookings", 0L);
                m.put("occupancy", 0.0);
                return m;
            });
            map.put("bookingAttempts", bookingAttempts);
        }

        // 3. Get failed bookings
        List<Object[]> failedBookingsList = failedBookingRepository.getRouteFailedBookings();
        for (Object[] row : failedBookingsList) {
            String routeName = (String) row[0];
            long failed = ((Number) row[1]).longValue();

            Map<String, Object> map = routeDataMap.computeIfAbsent(routeName, k -> {
                Map<String, Object> m = new HashMap<>();
                m.put("route", routeName);
                m.put("successfulBookings", 0L);
                m.put("revenue", 0.0);
                m.put("bookingAttempts", 0L);
                m.put("occupancy", 0.0);
                return m;
            });
            map.put("failedBookings", failed);
        }

        // 4. Get passengers and compute occupancy
        Map<String, Long> busCapacityByRoute = new HashMap<>();
        for (com.jagan.entity.Bus bus : busRepository.findAll()) {
            String r = bus.getSource() + " - " + bus.getDestination();
            busCapacityByRoute.put(r, busCapacityByRoute.getOrDefault(r, 0L) + bus.getTotalSeats());
        }

        List<Object[]> routePassengersList = bookingRepository.getRoutePassengers();
        for (Object[] row : routePassengersList) {
            String routeName = (String) row[0];
            double passengers = ((Number) row[1]).doubleValue();
            long capacity = busCapacityByRoute.getOrDefault(routeName, 100L);
            if (capacity == 0) capacity = 100;
            double occupancy = (passengers / capacity) * 100.0;

            Map<String, Object> map = routeDataMap.computeIfAbsent(routeName, k -> {
                Map<String, Object> m = new HashMap<>();
                m.put("route", routeName);
                m.put("successfulBookings", 0L);
                m.put("revenue", 0.0);
                m.put("bookingAttempts", 0L);
                m.put("failedBookings", 0L);
                return m;
            });
            map.put("occupancy", Math.round(occupancy * 10.0) / 10.0);
        }

        List<Map<String, Object>> routeList = new ArrayList<>(routeDataMap.values());
        for (Map<String, Object> map : routeList) {
            long bookings = ((Number) map.get("successfulBookings")).longValue();
            long failed = ((Number) map.get("failedBookings")).longValue();
            map.put("failureReason", failed > bookings ? "No available seats / High traffic" : "Standard payment dropouts");
        }

        // Sort by booking attempts/demand descending
        routeList.sort((a, b) -> Long.compare(((Number) b.get("bookingAttempts")).longValue(), ((Number) a.get("bookingAttempts")).longValue()));
        System.out.println("API RESPONSE [/routes]: " + routeList);
        return routeList;
    }

    // Charts Endpoint
    @GetMapping("/charts")
    public Map<String, Object> getChartsData(
            @RequestParam(required = false) String range,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String sourceCity,
            @RequestParam(required = false) String destinationCity,
            @RequestParam(required = false) String route,
            @RequestParam(required = false) String festival,
            @RequestParam(required = false) Boolean weekend,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {

        Map<String, Map<String, Object>> trendMap = new TreeMap<>();

        // 1. Get daily booking and revenue stats from bookings
        List<Object[]> dailyBookingsAndRevenue = bookingRepository.getDailyBookingAndRevenueStats();
        for (Object[] row : dailyBookingsAndRevenue) {
            String dateStr = row[0] != null ? row[0].toString() : LocalDate.now().toString();
            long bookings = ((Number) row[1]).longValue();
            double revenue = ((Number) row[2]).doubleValue();

            Map<String, Object> map = new HashMap<>();
            map.put("date", dateStr);
            map.put("bookings", bookings);
            map.put("revenue", Math.round(revenue));
            map.put("intents", 0L);
            trendMap.put(dateStr, map);
        }

        // 2. Get daily intent stats from booking_intent
        List<Object[]> dailySearches = bookingIntentRepository.getDailySearchStats();
        for (Object[] row : dailySearches) {
            String dateStr = row[0] != null ? row[0].toString() : LocalDate.now().toString();
            long searches = ((Number) row[1]).longValue();

            Map<String, Object> map = trendMap.computeIfAbsent(dateStr, k -> {
                Map<String, Object> m = new HashMap<>();
                m.put("date", dateStr);
                m.put("bookings", 0L);
                m.put("revenue", 0L);
                return m;
            });
            map.put("intents", searches);
        }

        List<Map<String, Object>> trend = new ArrayList<>(trendMap.values());

        // 3. Hour based distribution
        Map<Integer, Long> hourTrend = new TreeMap<>();
        for (int h = 0; h < 24; h += 2) {
            hourTrend.put(h, 0L);
        }

        List<Object[]> searchHours = bookingIntentRepository.getSearchHoursDistribution();
        for (Object[] row : searchHours) {
            int hr = ((Number) row[0]).intValue();
            long count = ((Number) row[1]).longValue();
            // Group to nearest 2 hours to match frontend expectation (0, 2, 4, ...)
            int bucket = (hr / 2) * 2;
            hourTrend.put(bucket, hourTrend.getOrDefault(bucket, 0L) + count);
        }

        List<Map<String, Object>> peakHours = new ArrayList<>();
        for (Map.Entry<Integer, Long> entry : hourTrend.entrySet()) {
            Map<String, Object> hMap = new HashMap<>();
            hMap.put("hour", String.format("%02d:00", entry.getKey()));
            hMap.put("bookings", entry.getValue());
            peakHours.add(hMap);
        }

        Map<String, Object> chartData = new HashMap<>();
        chartData.put("dailyTrend", trend);
        chartData.put("peakHours", peakHours);
        System.out.println("API RESPONSE [/charts]: " + chartData);
        return chartData;
    }

    // AI Recommendations Endpoint
    @GetMapping("/recommendations")
    public List<RecommendationEngineService.RecommendationResult> getRecommendations(
            @RequestParam(required = false) String date) {
        LocalDate localDate = date != null ? LocalDate.parse(date) : LocalDate.now().plusDays(1);
        List<RecommendationEngineService.RecommendationResult> recs = recommendationEngineService.generateRecommendations(localDate);
        System.out.println("API RESPONSE [/recommendations]: " + recs);
        return recs;
    }

    // Live Alerts Endpoint
    @GetMapping("/alerts")
    public List<AdminAlertEngine.AdminAlert> getAlerts(
            @RequestParam(required = false) String date) {
        LocalDate localDate = date != null ? LocalDate.parse(date) : LocalDate.now().plusDays(1);
        List<AdminAlertEngine.AdminAlert> alerts = adminAlertEngine.generateAlerts(localDate);
        System.out.println("API RESPONSE [/alerts]: " + alerts);
        return alerts;
    }

    // Future Predictions Endpoint
    @GetMapping("/predictions")
    public List<Map<String, Object>> getPredictions(
            @RequestParam(required = false) String range) {
        try {
            predictionScheduler.generateAndStoreAllPredictions();
        } catch (Exception e) {
            System.err.println("Failed to trigger live prediction: " + e.getMessage());
        }
        LocalDate date = LocalDate.now().plusDays(1); // tomorrow as default focus
        if ("nextweek".equalsIgnoreCase(range)) date = LocalDate.now().plusWeeks(1);
        if ("nextmonth".equalsIgnoreCase(range)) date = LocalDate.now().plusMonths(1);

        List<PredictionHistory> list = predictionHistoryRepository.findByPredictionDateBetween(date.minusDays(1), date.plusDays(1));
        List<Map<String, Object>> result = new ArrayList<>();
        for (PredictionHistory ph : list) {
            Map<String, Object> m = new HashMap<>();
            m.put("route", ph.getRoute());
            m.put("predictedPassengers", ph.getPredictedPassengers());
            m.put("confidence", ph.getPredictionAccuracy());
            m.put("recommendedBuses", ph.getRecommendedBuses());
            m.put("status", ph.getRecommendationStatus());
            result.add(m);
        }
        System.out.println("API RESPONSE [/predictions]: " + result);
        return result;
    }

    // Prediction History Comparison Endpoint
    @GetMapping("/prediction-history")
    public List<PredictionHistory> getPredictionHistory() {
        try {
            predictionScheduler.generateAndStoreAllPredictions();
        } catch (Exception e) {
            System.err.println("Failed to trigger live prediction: " + e.getMessage());
        }
        List<PredictionHistory> hist = predictionHistoryRepository.findAll();
        System.out.println("API RESPONSE [/prediction-history]: " + hist);
        return hist;
    }

    // Raw Filtered Daily Analytics Endpoint
    @GetMapping("/daily-analytics")
    public List<DailyAnalytics> getDailyAnalytics(
            @RequestParam(required = false) String range,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String sourceCity,
            @RequestParam(required = false) String destinationCity,
            @RequestParam(required = false) String route,
            @RequestParam(required = false) String festival,
            @RequestParam(required = false) Boolean weekend,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        List<DailyAnalytics> daily = getFilteredAnalytics(range, startDate, endDate, sourceCity, destinationCity, route, festival, weekend, month, year);
        System.out.println("API RESPONSE [/daily-analytics]: " + daily);
        return daily;
    }


    private List<DailyAnalytics> getFilteredAnalytics(
            String range, String startDate, String endDate,
            String sourceCity, String destinationCity, String route,
            String festival, Boolean weekend, Integer month, Integer year) {

        List<DailyAnalytics> all = dailyAnalyticsRepository.findAll();

        LocalDate now = LocalDate.now();
        LocalDate start = null;
        LocalDate end = null;

        if (range != null) {
            switch (range.toLowerCase()) {
                case "today":
                    start = now;
                    end = now;
                    break;
                case "yesterday":
                    start = now.minusDays(1);
                    end = now.minusDays(1);
                    break;
                case "last7days":
                    start = now.minusDays(7);
                    end = now;
                    break;
                case "last30days":
                    start = now.minusDays(30);
                    end = now;
                    break;
                case "custom":
                    if (startDate != null) start = LocalDate.parse(startDate);
                    if (endDate != null) end = LocalDate.parse(endDate);
                    break;
            }
        }

        final LocalDate finalStart = start;
        final LocalDate finalEnd = end;

        return all.stream()
                .filter(da -> {
                    if (finalStart != null && da.getDate().isBefore(finalStart)) return false;
                    if (finalEnd != null && da.getDate().isAfter(finalEnd)) return false;

                    // Filter route strings
                    if (route != null && !route.isEmpty() && !da.getRoute().equalsIgnoreCase(route)) return false;
                    if (sourceCity != null && !sourceCity.isEmpty() && !da.getRoute().toLowerCase().contains(sourceCity.toLowerCase())) return false;
                    if (destinationCity != null && !destinationCity.isEmpty() && !da.getRoute().toLowerCase().contains(destinationCity.toLowerCase())) return false;

                    // Festival / Weekend flags
                    if (festival != null && !festival.isEmpty() && (da.getFestivalFlag() == null || !da.getFestivalFlag())) return false;
                    if (weekend != null && da.getWeekendFlag() != weekend) return false;

                    // Month & Year
                    if (month != null && da.getDate().getMonthValue() != month) return false;
                    if (year != null && da.getDate().getYear() != year) return false;

                    return true;
                })
                .collect(Collectors.toList());
    }

    private LocalDate parseDate(String travelDate) {
        if (travelDate == null || travelDate.trim().isEmpty()) return LocalDate.now();
        try {
            travelDate = travelDate.trim();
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
}
