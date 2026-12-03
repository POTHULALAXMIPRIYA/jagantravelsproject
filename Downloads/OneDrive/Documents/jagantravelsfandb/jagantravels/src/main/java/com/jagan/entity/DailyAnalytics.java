package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "daily_analytics")
public class DailyAnalytics {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String route;

    private LocalDate date;

    private Integer totalBookingIntents;

    private Integer successfulBookings;

    private Integer failedBookings;

    private Integer cancelledBookings;

    private Integer totalPassengers;

    private Integer totalSeatsAvailable;

    private Double occupancyPercentage;

    private Double revenue;

    private Double averageFare;

    private Integer peakBookingHour;

    private Boolean weekendFlag;

    private Boolean festivalFlag;

    private Double conversionRate;

    private Integer searchCount;

    private Integer bookingCount;

    private Double bookingsPerBus;

    private Integer abandonedBookings;

    private Integer availableBusCount;

    private Integer seatsBooked;

    public DailyAnalytics() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public Integer getTotalBookingIntents() {
        return totalBookingIntents;
    }

    public void setTotalBookingIntents(Integer totalBookingIntents) {
        this.totalBookingIntents = totalBookingIntents;
    }

    public Integer getSuccessfulBookings() {
        return successfulBookings;
    }

    public void setSuccessfulBookings(Integer successfulBookings) {
        this.successfulBookings = successfulBookings;
    }

    public Integer getFailedBookings() {
        return failedBookings;
    }

    public void setFailedBookings(Integer failedBookings) {
        this.failedBookings = failedBookings;
    }

    public Integer getCancelledBookings() {
        return cancelledBookings;
    }

    public void setCancelledBookings(Integer cancelledBookings) {
        this.cancelledBookings = cancelledBookings;
    }

    public Integer getTotalPassengers() {
        return totalPassengers;
    }

    public void setTotalPassengers(Integer totalPassengers) {
        this.totalPassengers = totalPassengers;
    }

    public Integer getTotalSeatsAvailable() {
        return totalSeatsAvailable;
    }

    public void setTotalSeatsAvailable(Integer totalSeatsAvailable) {
        this.totalSeatsAvailable = totalSeatsAvailable;
    }

    public Double getOccupancyPercentage() {
        return occupancyPercentage;
    }

    public void setOccupancyPercentage(Double occupancyPercentage) {
        this.occupancyPercentage = occupancyPercentage;
    }

    public Double getRevenue() {
        return revenue;
    }

    public void setRevenue(Double revenue) {
        this.revenue = revenue;
    }

    public Double getAverageFare() {
        return averageFare;
    }

    public void setAverageFare(Double averageFare) {
        this.averageFare = averageFare;
    }

    public Integer getPeakBookingHour() {
        return peakBookingHour;
    }

    public void setPeakBookingHour(Integer peakBookingHour) {
        this.peakBookingHour = peakBookingHour;
    }

    public Boolean getWeekendFlag() {
        return weekendFlag;
    }

    public void setWeekendFlag(Boolean weekendFlag) {
        this.weekendFlag = weekendFlag;
    }

    public Boolean getFestivalFlag() {
        return festivalFlag;
    }

    public void setFestivalFlag(Boolean festivalFlag) {
        this.festivalFlag = festivalFlag;
    }

    public Double getConversionRate() {
        return conversionRate;
    }

    public void setConversionRate(Double conversionRate) {
        this.conversionRate = conversionRate;
    }

    public Integer getSearchCount() {
        return searchCount;
    }

    public void setSearchCount(Integer searchCount) {
        this.searchCount = searchCount;
    }

    public Integer getBookingCount() {
        return bookingCount;
    }

    public void setBookingCount(Integer bookingCount) {
        this.bookingCount = bookingCount;
    }

    public Double getBookingsPerBus() {
        return bookingsPerBus;
    }

    public void setBookingsPerBus(Double bookingsPerBus) {
        this.bookingsPerBus = bookingsPerBus;
    }

    public Integer getAbandonedBookings() {
        return abandonedBookings;
    }

    public void setAbandonedBookings(Integer abandonedBookings) {
        this.abandonedBookings = abandonedBookings;
    }

    public Integer getAvailableBusCount() {
        return availableBusCount;
    }

    public void setAvailableBusCount(Integer availableBusCount) {
        this.availableBusCount = availableBusCount;
    }

    public Integer getSeatsBooked() {
        return seatsBooked;
    }

    public void setSeatsBooked(Integer seatsBooked) {
        this.seatsBooked = seatsBooked;
    }
}
