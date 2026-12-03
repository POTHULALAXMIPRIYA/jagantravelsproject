package com.jagan.controller;

import com.jagan.entity.BoardingPoint;
import com.jagan.entity.DroppingPoint;
import com.jagan.repository.BoardingPointRepository;
import com.jagan.repository.DroppingPointRepository;
import com.jagan.repository.BusRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/search")
@CrossOrigin(origins = "*")
public class AutocompleteController {

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private BoardingPointRepository boardingPointRepository;

    @Autowired
    private DroppingPointRepository droppingPointRepository;

    @GetMapping("/autocomplete")
    public List<AutocompleteGroup> getAutocompleteSuggestions(
            @RequestParam("query") String query,
            @RequestParam("type") String type) {
        
        List<AutocompleteGroup> resultGroups = new ArrayList<>();
        if (query == null || query.trim().isEmpty()) {
            return resultGroups;
        }

        String lowerQuery = query.trim().toLowerCase();

        // Get all distinct cities in buses
        List<String> allCities = busRepository.findAllDistinctCities();
        List<String> matchedCities = allCities.stream()
                .filter(city -> city.toLowerCase().contains(lowerQuery))
                .collect(Collectors.toList());

        if (type.equalsIgnoreCase("source")) {
            // Find all matching boarding points
            List<BoardingPoint> allBoardingPoints = boardingPointRepository.findAll();
            List<BoardingPoint> matchedPoints = allBoardingPoints.stream()
                    .filter(bp -> bp.getBoardingPoint().toLowerCase().contains(lowerQuery) 
                               || bp.getCity().toLowerCase().contains(lowerQuery))
                    .sorted(Comparator.comparing(BoardingPoint::getSequenceNo))
                    .collect(Collectors.toList());

            // Group everything by city
            Map<String, List<AutocompletePoint>> groupedPoints = new LinkedHashMap<>();

            // 1. Initialize matched cities
            for (String city : matchedCities) {
                groupedPoints.computeIfAbsent(city, k -> new ArrayList<>())
                        .add(new AutocompletePoint(city, "CITY"));
            }

            // 2. Add matched boarding points
            Set<String> uniqueKeys = new HashSet<>();
            for (BoardingPoint bp : matchedPoints) {
                String key = bp.getCity() + ":" + bp.getBoardingPoint();
                if (!uniqueKeys.contains(key)) {
                    uniqueKeys.add(key);
                    groupedPoints.computeIfAbsent(bp.getCity(), k -> new ArrayList<>())
                            .add(new AutocompletePoint(bp.getBoardingPoint(), "BOARDING_POINT"));
                }
            }

            // 3. Convert map to list of AutocompleteGroup
            for (Map.Entry<String, List<AutocompletePoint>> entry : groupedPoints.entrySet()) {
                // Ensure the list is not empty, and if the city itself matches or has boarding points, we include it
                if (!entry.getValue().isEmpty()) {
                    resultGroups.add(new AutocompleteGroup(entry.getKey(), entry.getValue()));
                }
            }
        } else {
            // Destination type
            List<DroppingPoint> allDroppingPoints = droppingPointRepository.findAll();
            List<DroppingPoint> matchedPoints = allDroppingPoints.stream()
                    .filter(dp -> dp.getDroppingPoint().toLowerCase().contains(lowerQuery)
                               || dp.getCity().toLowerCase().contains(lowerQuery))
                    .sorted(Comparator.comparing(DroppingPoint::getSequenceNo))
                    .collect(Collectors.toList());

            Map<String, List<AutocompletePoint>> groupedPoints = new LinkedHashMap<>();

            for (String city : matchedCities) {
                groupedPoints.computeIfAbsent(city, k -> new ArrayList<>())
                        .add(new AutocompletePoint(city, "CITY"));
            }

            Set<String> uniqueKeys = new HashSet<>();
            for (DroppingPoint dp : matchedPoints) {
                String key = dp.getCity() + ":" + dp.getDroppingPoint();
                if (!uniqueKeys.contains(key)) {
                    uniqueKeys.add(key);
                    groupedPoints.computeIfAbsent(dp.getCity(), k -> new ArrayList<>())
                            .add(new AutocompletePoint(dp.getDroppingPoint(), "DROPPING_POINT")); // mapped as DROPPING_POINT for destinations
                }
            }

            for (Map.Entry<String, List<AutocompletePoint>> entry : groupedPoints.entrySet()) {
                if (!entry.getValue().isEmpty()) {
                    resultGroups.add(new AutocompleteGroup(entry.getKey(), entry.getValue()));
                }
            }
        }

        return resultGroups;
    }

    public static class AutocompleteGroup {
        private String city;
        private List<AutocompletePoint> points;

        public AutocompleteGroup() {}

        public AutocompleteGroup(String city, List<AutocompletePoint> points) {
            this.city = city;
            this.points = points;
        }

        public String getCity() {
            return city;
        }

        public void setCity(String city) {
            this.city = city;
        }

        public List<AutocompletePoint> getPoints() {
            return points;
        }

        public void setPoints(List<AutocompletePoint> points) {
            this.points = points;
        }
    }

    public static class AutocompletePoint {
        private String name;
        private String type;

        public AutocompletePoint() {}

        public AutocompletePoint(String name, String type) {
            this.name = name;
            this.type = type;
        }

        public String getName() {
            return name;
        }

        public void setName(String name) {
            this.name = name;
        }

        public String getType() {
            return type;
        }

        public void setType(String type) {
            this.type = type;
        }
    }
}
