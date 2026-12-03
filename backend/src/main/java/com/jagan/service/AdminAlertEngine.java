package com.jagan.service;

import com.jagan.entity.Bus;
import com.jagan.repository.BusRepository;
import com.jagan.dto.FestivalResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class AdminAlertEngine {

    @Autowired
    private PredictionEngine predictionEngine;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private FestivalService festivalService;

    public static class AdminAlert {
        public String id;
        public String type;
        public String message;
        public String level; // Critical, Warning, Info
        public LocalDateTime timestamp;
        public String route;

        public AdminAlert() {}

        public AdminAlert(String id, String type, String message, String level, LocalDateTime timestamp, String route) {
            this.id = id;
            this.type = type;
            this.message = message;
            this.level = level;
            this.timestamp = timestamp;
            this.route = route;
        }
    }

    public List<AdminAlert> generateAlerts(LocalDate date) {
        List<AdminAlert> alerts = new ArrayList<>();
        List<Bus> buses = busRepository.findAll();
        Set<String> routesSet = new HashSet<>();
        for (Bus b : buses) {
            routesSet.add(b.getSource() + "-" + b.getDestination());
        }

        int count = 1;
        for (String rStr : routesSet) {
            String[] parts = rStr.split("-");
            if (parts.length != 2) continue;
            String source = parts[0].trim();
            String destination = parts[1].trim();
            String routeLabel = source + " → " + destination;

            int predictedDemand = predictionEngine.predictDemand(source, destination, date);
            
            // Check capacity
            int totalCapacity = buses.stream()
                .filter(b -> b.getSource().equalsIgnoreCase(source) && b.getDestination().equalsIgnoreCase(destination))
                .mapToInt(Bus::getTotalSeats)
                .sum();
            if (totalCapacity == 0) totalCapacity = 100;

            int shortage = predictedDemand - totalCapacity;

            // 1. Capacity shortage alert
            if (shortage > 50) {
                alerts.add(new AdminAlert(
                    "ALRT-" + date.toString() + "-" + (count++),
                    "Capacity Shortage",
                    "Severe seat shortage of " + shortage + " seats detected for travel on " + date + ". Current capacity is " + totalCapacity + " against " + predictedDemand + " predicted passengers.",
                    "Critical",
                    LocalDateTime.now(),
                    routeLabel
                ));
            } else if (shortage > 15) {
                alerts.add(new AdminAlert(
                    "ALRT-" + date.toString() + "-" + (count++),
                    "Capacity Warning",
                    "Mild seat shortage of " + shortage + " seats expected. Booking occupancy will likely exceed 90%.",
                    "Warning",
                    LocalDateTime.now(),
                    routeLabel
                ));
            }

            // 2. Festival check
            try {
                FestivalResponse fest = festivalService.getFestivalDetails(source, destination, date);
                if (fest != null && fest.isFestivalAvailable()) {
                    alerts.add(new AdminAlert(
                        "ALRT-" + date.toString() + "-" + (count++),
                        "Festival Traffic Expected",
                        "High holiday travel traffic expected due to " + fest.getFestivalName() + ". Demand is forecasted to spike by " + fest.getExpectedDemandIncrease() + "%.",
                        "Info",
                        LocalDateTime.now(),
                        routeLabel
                    ));
                }
            } catch (Exception e) {}

            // 3. Weekend check
            java.time.DayOfWeek day = date.getDayOfWeek();
            boolean isWeekendVal = day == java.time.DayOfWeek.FRIDAY || day == java.time.DayOfWeek.SATURDAY || day == java.time.DayOfWeek.SUNDAY;
            if (isWeekendVal) {
                alerts.add(new AdminAlert(
                    "ALRT-" + date.toString() + "-" + (count++),
                    "Weekend Rush Alert",
                    "Regular weekend surge in effect. Friday-Sunday schedules are experiencing peak intent activity.",
                    "Info",
                    LocalDateTime.now(),
                    routeLabel
                ));
            }

            // 4. Low occupancy alert (underperforming)
            double occupancyEst = (double) predictedDemand / totalCapacity * 100.0;
            if (occupancyEst < 40.0 && totalCapacity > 100) {
                alerts.add(new AdminAlert(
                    "ALRT-" + date.toString() + "-" + (count++),
                    "Low Occupancy Warning",
                    "Underutilization warning: Expected occupancy is only " + Math.round(occupancyEst) + "% for route capacity of " + totalCapacity + " seats.",
                    "Warning",
                    LocalDateTime.now(),
                    routeLabel
                ));
            }
        }

        // Sort Alerts by Level (Critical first, then Warning, then Info)
        alerts.sort((a, b) -> {
            int scoreA = "Critical".equals(a.level) ? 3 : ("Warning".equals(a.level) ? 2 : 1);
            int scoreB = "Critical".equals(b.level) ? 3 : ("Warning".equals(b.level) ? 2 : 1);
            return Integer.compare(scoreB, scoreA);
        });

        return alerts;
    }
}
