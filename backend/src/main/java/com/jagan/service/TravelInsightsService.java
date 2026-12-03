package com.jagan.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.jagan.dto.TravelStatsDTO;
import com.jagan.entity.Booking;
import com.jagan.repository.BookingRepository;

@Service
public class TravelInsightsService {

    @Autowired
    private BookingRepository bookingRepository;

    public Map<String, Object> getFavoriteRoute(Long userId) {

        List<Booking> bookings = bookingRepository.findByUserId(userId);

        Map<String, Integer> routeCount = new HashMap<>();

        for (Booking booking : bookings) {

            if (booking.getFromCity() == null ||
                booking.getToCity() == null) {
                continue;
            }

            String route =
                    booking.getFromCity() +
                    " → " +
                    booking.getToCity();

            routeCount.put(
                    route,
                    routeCount.getOrDefault(route, 0) + 1
            );
        }

        String favoriteRoute = "";
        int max = 0;

        for (Map.Entry<String, Integer> entry : routeCount.entrySet()) {

            if (entry.getValue() > max) {
                favoriteRoute = entry.getKey();
                max = entry.getValue();
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("route", favoriteRoute);
        result.put("count", max);

        return result;
    }

    public TravelStatsDTO getTravelStats(Long userId) {

        List<Booking> bookings =
                bookingRepository.findByUserId(userId);

        long totalTrips = bookings.size();

        double totalSpent = bookings.stream()
                .mapToDouble(Booking::getFare)
                .sum();

        double averageFare =
                totalTrips > 0
                        ? totalSpent / totalTrips
                        : 0;

        return new TravelStatsDTO(
                totalTrips,
                totalSpent,
                averageFare
        );
    }

    public Map<String, Object> getPredictedTrip(Long userId) {
        return getFavoriteRoute(userId);
    }

    public String getPreferredBoardingPointForRoute(
            Long userId,
            String fromCity,
            String toCity) {

        System.out.println("DEBUG PREFERRED BOARDING - userId: " + userId + ", fromCity: " + fromCity + ", toCity: " + toCity);
        String result =
                bookingRepository.getPreferredBoardingPoint(
                        userId,
                        fromCity,
                        toCity
                );
        System.out.println("DEBUG PREFERRED BOARDING RESULT: " + result);
        return result == null ? "" : result;
    }

    public String getPreferredDroppingPointForRoute(
            Long userId,
            String fromCity,
            String toCity) {

        System.out.println("DEBUG PREFERRED DROPPING - userId: " + userId + ", fromCity: " + fromCity + ", toCity: " + toCity);
        String result =
                bookingRepository.getPreferredDroppingPoint(
                        userId,
                        fromCity,
                        toCity
                );
        System.out.println("DEBUG PREFERRED DROPPING RESULT: " + result);
        return result == null ? "" : result;
    }

    public String getPreferredBoardingPoint(Long userId) {
        String result = bookingRepository.getPreferredBoardingPoint(userId);
        return result == null ? "" : result;
    }

    public String getPreferredDroppingPoint(Long userId) {
        String result = bookingRepository.getPreferredDroppingPoint(userId);
        return result == null ? "" : result;
    }

    // MOST VISITED CITIES

    public List<Map<String, Object>> getMostVisitedCities(Long userId) {

        List<Object[]> results =
                bookingRepository.getMostVisitedCities(userId);

        List<Map<String, Object>> cities =
                new ArrayList<>();

        for (Object[] row : results) {

            Map<String, Object> city =
                    new HashMap<>();

            city.put("city", row[0]);
            city.put("trips", row[1]);

            cities.add(city);
        }

        return cities;
    }
}