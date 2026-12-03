package com.jagan.dto;

public class TravelStatsDTO {

    private long totalTrips;
    private double totalSpent;
    private double averageFare;

    public TravelStatsDTO(long totalTrips, double totalSpent, double averageFare) {
        this.totalTrips = totalTrips;
        this.totalSpent = totalSpent;
        this.averageFare = averageFare;
    }

    public long getTotalTrips() {
        return totalTrips;
    }

    public double getTotalSpent() {
        return totalSpent;
    }

    public double getAverageFare() {
        return averageFare;
    }
}