package com.jagan.dto;

import java.util.Map;

public class PricingContextDTO {
    private Long userId;
    private Integer passengerCount;
    private Integer searchCounts;
    private Integer bookingCounts;
    private Integer seatSelections;
    private Double occupancyPercentage;
    private Double velocityRatio;
    private Double demandScore;
    private Boolean festivalStatus;
    private Boolean weekendStatus;
    private Boolean seasonalPricingStatus;
    private Boolean flashSaleStatus;
    private String loyaltyLevel;
    private String couponCode;
    private Boolean adminSimulationStatus = false;
    private Map<String, Boolean> pricingRuleStatuses;
    private String simulationMode;
    private Integer availableSeatsForDate;
    private Integer totalSeatsForDate;

    public PricingContextDTO() {}

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public Integer getPassengerCount() {
        return passengerCount;
    }

    public void setPassengerCount(Integer passengerCount) {
        this.passengerCount = passengerCount;
    }

    public Integer getSearchCounts() {
        return searchCounts;
    }

    public void setSearchCounts(Integer searchCounts) {
        this.searchCounts = searchCounts;
    }

    public Integer getBookingCounts() {
        return bookingCounts;
    }

    public void setBookingCounts(Integer bookingCounts) {
        this.bookingCounts = bookingCounts;
    }

    public Integer getSeatSelections() {
        return seatSelections;
    }

    public void setSeatSelections(Integer seatSelections) {
        this.seatSelections = seatSelections;
    }

    public Double getOccupancyPercentage() {
        return occupancyPercentage;
    }

    public void setOccupancyPercentage(Double occupancyPercentage) {
        this.occupancyPercentage = occupancyPercentage;
    }

    public Double getVelocityRatio() {
        return velocityRatio;
    }

    public void setVelocityRatio(Double velocityRatio) {
        this.velocityRatio = velocityRatio;
    }

    public Double getDemandScore() {
        return demandScore;
    }

    public void setDemandScore(Double demandScore) {
        this.demandScore = demandScore;
    }

    public Boolean getFestivalStatus() {
        return festivalStatus;
    }

    public void setFestivalStatus(Boolean festivalStatus) {
        this.festivalStatus = festivalStatus;
    }

    public Boolean getWeekendStatus() {
        return weekendStatus;
    }

    public void setWeekendStatus(Boolean weekendStatus) {
        this.weekendStatus = weekendStatus;
    }

    public Boolean getSeasonalPricingStatus() {
        return seasonalPricingStatus;
    }

    public void setSeasonalPricingStatus(Boolean seasonalPricingStatus) {
        this.seasonalPricingStatus = seasonalPricingStatus;
    }

    public Boolean getFlashSaleStatus() {
        return flashSaleStatus;
    }

    public void setFlashSaleStatus(Boolean flashSaleStatus) {
        this.flashSaleStatus = flashSaleStatus;
    }

    public String getLoyaltyLevel() {
        return loyaltyLevel;
    }

    public void setLoyaltyLevel(String loyaltyLevel) {
        this.loyaltyLevel = loyaltyLevel;
    }

    public String getCouponCode() {
        return couponCode;
    }

    public void setCouponCode(String couponCode) {
        this.couponCode = couponCode;
    }

    public Boolean getAdminSimulationStatus() {
        return adminSimulationStatus;
    }

    public void setAdminSimulationStatus(Boolean adminSimulationStatus) {
        this.adminSimulationStatus = adminSimulationStatus;
    }

    public Map<String, Boolean> getPricingRuleStatuses() {
        return pricingRuleStatuses;
    }

    public void setPricingRuleStatuses(Map<String, Boolean> pricingRuleStatuses) {
        this.pricingRuleStatuses = pricingRuleStatuses;
    }

    public String getSimulationMode() {
        return simulationMode;
    }

    public void setSimulationMode(String simulationMode) {
        this.simulationMode = simulationMode;
    }

    public Integer getAvailableSeatsForDate() {
        return availableSeatsForDate;
    }

    public void setAvailableSeatsForDate(Integer availableSeatsForDate) {
        this.availableSeatsForDate = availableSeatsForDate;
    }

    public Integer getTotalSeatsForDate() {
        return totalSeatsForDate;
    }

    public void setTotalSeatsForDate(Integer totalSeatsForDate) {
        this.totalSeatsForDate = totalSeatsForDate;
    }
}
