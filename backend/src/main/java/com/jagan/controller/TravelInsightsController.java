package com.jagan.controller;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.dto.TravelStatsDTO;
import com.jagan.service.TravelInsightsService;

@RestController
@RequestMapping("/api/insights")
@CrossOrigin(origins = "http://localhost:5173")
public class TravelInsightsController {

    @Autowired
    private TravelInsightsService travelInsightsService;

    @GetMapping("/preferred-boarding/{id}")
    public Map<String, String> getPreferredBoarding(@PathVariable Long id) {
        Map<String, String> response = new HashMap<>();
        response.put("preferredBoarding", travelInsightsService.getPreferredBoardingPoint(id));
        return response;
    }

    @GetMapping("/preferred-dropping/{id}")
    public Map<String, String> getPreferredDropping(@PathVariable Long id) {
        Map<String, String> response = new HashMap<>();
        response.put("preferredDropping", travelInsightsService.getPreferredDroppingPoint(id));
        return response;
    }

    @GetMapping("/favorite-route/{userId}")
    public Map<String, Object> getFavoriteRoute(
            @PathVariable Long userId) {

        return travelInsightsService.getFavoriteRoute(userId);
    }

    @GetMapping("/travel-stats/{userId}")
    public TravelStatsDTO getTravelStats(
            @PathVariable Long userId) {

        return travelInsightsService.getTravelStats(userId);
    }

    @GetMapping("/predicted-trip/{userId}")
    public Map<String, Object> getPredictedTrip(
            @PathVariable Long userId) {

        return travelInsightsService.getPredictedTrip(userId);
    }

    @GetMapping("/preferred-boarding/{userId}/{fromCity}/{toCity}")
    public String getPreferredBoardingForRoute(
            @PathVariable Long userId,
            @PathVariable String fromCity,
            @PathVariable String toCity) {

        return travelInsightsService
                .getPreferredBoardingPointForRoute(
                        userId,
                        fromCity,
                        toCity
                );
    }

    @GetMapping("/preferred-dropping/{userId}/{fromCity}/{toCity}")
    public String getPreferredDroppingForRoute(
            @PathVariable Long userId,
            @PathVariable String fromCity,
            @PathVariable String toCity) {

        return travelInsightsService
                .getPreferredDroppingPointForRoute(
                        userId,
                        fromCity,
                        toCity
                );
    }

    @GetMapping("/preferred-boarding/{fromCity}/{toCity}")
    public String getPreferredBoardingForRouteLegacy(
            @PathVariable String fromCity,
            @PathVariable String toCity) {

        return "";
    }

    @GetMapping("/preferred-dropping/{fromCity}/{toCity}")
    public String getPreferredDroppingForRouteLegacy(
            @PathVariable String fromCity,
            @PathVariable String toCity) {

        return "";
    }

    // MOST VISITED CITIES

    @GetMapping("/most-visited-cities/{userId}")
    public List<Map<String, Object>> getMostVisitedCities(
            @PathVariable Long userId) {

        return travelInsightsService
                .getMostVisitedCities(userId);
    }
}