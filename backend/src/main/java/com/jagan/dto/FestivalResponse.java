package com.jagan.dto;

public class FestivalResponse {

    private boolean festivalAvailable;

    private String festivalName;

    private String festivalType;

    private String holidayType;

    private String description;

    private String fromCity;

    private String toCity;

    private String destinationState;

    private String priority;

    private Integer expectedDemandIncrease;

    private Integer dynamicPricePercentage;

    private Integer extraBuses;

    public FestivalResponse() {
    }

    public boolean isFestivalAvailable() {
        return festivalAvailable;
    }

    public void setFestivalAvailable(boolean festivalAvailable) {
        this.festivalAvailable = festivalAvailable;
    }

    public String getFestivalName() {
        return festivalName;
    }

    public void setFestivalName(String festivalName) {
        this.festivalName = festivalName;
    }

    public String getFestivalType() {
        return festivalType;
    }

    public void setFestivalType(String festivalType) {
        this.festivalType = festivalType;
    }

    public String getHolidayType() {
        return holidayType;
    }

    public void setHolidayType(String holidayType) {
        this.holidayType = holidayType;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getFromCity() {
        return fromCity;
    }

    public void setFromCity(String fromCity) {
        this.fromCity = fromCity;
    }

    public String getToCity() {
        return toCity;
    }

    public void setToCity(String toCity) {
        this.toCity = toCity;
    }

    public String getDestinationState() {
        return destinationState;
    }

    public void setDestinationState(String destinationState) {
        this.destinationState = destinationState;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public Integer getExpectedDemandIncrease() {
        return expectedDemandIncrease;
    }

    public void setExpectedDemandIncrease(Integer expectedDemandIncrease) {
        this.expectedDemandIncrease = expectedDemandIncrease;
    }

    public Integer getDynamicPricePercentage() {
        return dynamicPricePercentage;
    }

    public void setDynamicPricePercentage(Integer dynamicPricePercentage) {
        this.dynamicPricePercentage = dynamicPricePercentage;
    }

    public Integer getExtraBuses() {
        return extraBuses;
    }

    public void setExtraBuses(Integer extraBuses) {
        this.extraBuses = extraBuses;
    }
}