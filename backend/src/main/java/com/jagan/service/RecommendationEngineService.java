package com.jagan.service;

import com.jagan.entity.Bus;
import com.jagan.repository.BusRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.*;

@Service
public class RecommendationEngineService {

    @Autowired
    private PredictionEngine predictionEngine;

    @Autowired
    private BusRepository busRepository;

    public static class RecommendationResult {
        public String recommendation;
        public String reason;
        public int expectedDemand;
        public int currentCapacity;
        public int seatShortage;
        public double expectedRevenueImpact;
        public double confidencePercentage;
        public String priority;
        public Map<String, Double> contributingFactors;
        public String route;

        public RecommendationResult() {}

        public RecommendationResult(String recommendation, String reason, int expectedDemand, int currentCapacity,
                                    int seatShortage, double expectedRevenueImpact, double confidencePercentage,
                                    String priority, Map<String, Double> contributingFactors, String route) {
            this.recommendation = recommendation;
            this.reason = reason;
            this.expectedDemand = expectedDemand;
            this.currentCapacity = currentCapacity;
            this.seatShortage = seatShortage;
            this.expectedRevenueImpact = expectedRevenueImpact;
            this.confidencePercentage = confidencePercentage;
            this.priority = priority;
            this.contributingFactors = contributingFactors;
            this.route = route;
        }
    }

    public List<RecommendationResult> generateRecommendations(LocalDate date) {
        List<RecommendationResult> results = new ArrayList<>();
        
        // Define unique routes from existing buses
        List<Bus> buses = busRepository.findAll();
        Set<String> routesSet = new HashSet<>();
        for (Bus b : buses) {
            routesSet.add(b.getSource() + "-" + b.getDestination());
        }

        for (String rStr : routesSet) {
            String[] parts = rStr.split("-");
            if (parts.length != 2) continue;
            String source = parts[0].trim();
            String destination = parts[1].trim();

            int predictedDemand = predictionEngine.predictDemand(source, destination, date);
            double confidence = predictionEngine.getConfidenceScore(source, destination, date);
            Map<String, Double> factors = predictionEngine.getContributingFactors(source, destination, date);

            // Calculate current total capacity for this route
            int totalCapacity = buses.stream()
                .filter(b -> b.getSource().equalsIgnoreCase(source) && b.getDestination().equalsIgnoreCase(destination))
                .mapToInt(Bus::getTotalSeats)
                .sum();
            
            // If there are no buses scheduled, total capacity is 0
            if (totalCapacity == 0) {
                totalCapacity = 100; // default assumptions
            }

            int shortage = predictedDemand - totalCapacity;
            double avgFare = buses.stream()
                .filter(b -> b.getSource().equalsIgnoreCase(source) && b.getDestination().equalsIgnoreCase(destination))
                .mapToDouble(Bus::getFare)
                .average()
                .orElse(800.0);

            if (shortage > 30) {
                int busesToAdd = (int) Math.ceil((double) shortage / 40.0); // assuming 40 seats per new bus
                double revenueImpact = busesToAdd * 40 * avgFare * 0.85; // 85% expected occupancy for added buses
                String reco = "Add " + busesToAdd + " special buses";
                String reason = "Predicted demand is " + predictedDemand + " passengers while current capacity is " + totalCapacity + " seats. Seat shortage is " + shortage + ".";
                String priority = shortage > 100 ? "High" : "Medium";
                
                results.add(new RecommendationResult(reco, reason, predictedDemand, totalCapacity, shortage, Math.round(revenueImpact), confidence, priority, factors, source + " → " + destination));
            } else if (shortage < -80 && totalCapacity > 150) {
                int busesToRemove = (int) Math.floor(Math.abs(shortage) / 45.0);
                if (busesToRemove > 0) {
                    double revenueSaved = busesToRemove * 12000.0; // Cost savings per route trip saved
                    String reco = "Remove " + busesToRemove + " underutilized scheduled buses";
                    String reason = "Predicted demand is " + predictedDemand + " passengers compared to excess capacity of " + totalCapacity + " seats.";
                    results.add(new RecommendationResult(reco, reason, predictedDemand, totalCapacity, shortage, Math.round(revenueSaved), confidence, "Low", factors, source + " → " + destination));
                }
            } else {
                // capacity matches or minor shortage. Suggest capacity tuning
                if (shortage > 0) {
                    double revenueImpact = shortage * avgFare;
                    String reco = "Increase seat capacity by 15%";
                    String reason = "Capacity is slightly tight. Predicted demand is " + predictedDemand + " vs " + totalCapacity + " available seats.";
                    results.add(new RecommendationResult(reco, reason, predictedDemand, totalCapacity, shortage, Math.round(revenueImpact), confidence, "Low", factors, source + " → " + destination));
                }
            }
        }

        // Sort: High priority first
        results.sort((a, b) -> {
            int p1 = "High".equals(a.priority) ? 3 : ("Medium".equals(a.priority) ? 2 : 1);
            int p2 = "High".equals(b.priority) ? 3 : ("Medium".equals(b.priority) ? 2 : 1);
            return Integer.compare(p2, p1);
        });

        return results;
    }
}
