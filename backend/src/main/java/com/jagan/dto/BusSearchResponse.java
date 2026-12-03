package com.jagan.dto;

import com.jagan.entity.BoardingPoint;
import com.jagan.entity.DroppingPoint;
import java.util.List;

public class BusSearchResponse {
    private Long id;
    private String busName;
    private String source;
    private String destination;
    private String departureTime;
    private String arrivalTime;
    private String duration;
    private int availableSeats;
    private int totalSeats;
    private double rating;
    
    private double baseFare;
    private double festivalIncrease;
    private double weekendIncrease;
    private double timeDiscount;
    private double seatSurcharge;
    private double finalFare;
    private String pricingReason;

    private List<BoardingPoint> boardingPoints;
    private List<DroppingPoint> droppingPoints;

    public BusSearchResponse() {}

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getBusName() {
        return busName;
    }

    public void setBusName(String busName) {
        this.busName = busName;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public String getDestination() {
        return destination;
    }

    public void setDestination(String destination) {
        this.destination = destination;
    }

    public String getDepartureTime() {
        return departureTime;
    }

    public void setDepartureTime(String departureTime) {
        this.departureTime = departureTime;
    }

    public String getArrivalTime() {
        return arrivalTime;
    }

    public void setArrivalTime(String arrivalTime) {
        this.arrivalTime = arrivalTime;
    }

    public String getDuration() {
        return duration;
    }

    public void setDuration(String duration) {
        this.duration = duration;
    }

    public int getAvailableSeats() {
        return availableSeats;
    }

    public void setAvailableSeats(int availableSeats) {
        this.availableSeats = availableSeats;
    }

    public int getTotalSeats() {
        return totalSeats;
    }

    public void setTotalSeats(int totalSeats) {
        this.totalSeats = totalSeats;
    }

    public double getRating() {
        return rating;
    }

    public void setRating(double rating) {
        this.rating = rating;
    }

    public double getBaseFare() {
        return baseFare;
    }

    public void setBaseFare(double baseFare) {
        this.baseFare = baseFare;
    }

    public double getFestivalIncrease() {
        return festivalIncrease;
    }

    public void setFestivalIncrease(double festivalIncrease) {
        this.festivalIncrease = festivalIncrease;
    }

    public double getWeekendIncrease() {
        return weekendIncrease;
    }

    public void setWeekendIncrease(double weekendIncrease) {
        this.weekendIncrease = weekendIncrease;
    }

    public double getTimeDiscount() {
        return timeDiscount;
    }

    public void setTimeDiscount(double timeDiscount) {
        this.timeDiscount = timeDiscount;
    }

    public double getSeatSurcharge() {
        return seatSurcharge;
    }

    public void setSeatSurcharge(double seatSurcharge) {
        this.seatSurcharge = seatSurcharge;
    }

    public double getFinalFare() {
        return finalFare;
    }

    public void setFinalFare(double finalFare) {
        this.finalFare = finalFare;
    }

    // Helper getters for backward compatibility with old clients expecting fare or price
    public double getFare() {
        return finalFare;
    }

    public double getPrice() {
        return finalFare;
    }

    public String getPricingReason() {
        return pricingReason;
    }

    public void setPricingReason(String pricingReason) {
        this.pricingReason = pricingReason;
    }

    public List<BoardingPoint> getBoardingPoints() {
        return boardingPoints;
    }

    public void setBoardingPoints(List<BoardingPoint> boardingPoints) {
        this.boardingPoints = boardingPoints;
    }

    public List<DroppingPoint> getDroppingPoints() {
        return droppingPoints;
    }

    public void setDroppingPoints(List<DroppingPoint> droppingPoints) {
        this.droppingPoints = droppingPoints;
    }
}
