package com.jagan.controller;

public class SearchRequest {
    private String source;
    private String destination;
    private String sourceCity;
    private String boardingPoint;
    private String destinationCity;
    private String droppingPoint;
    private String travelDate;
    private Long userId;
    private Integer passengerCount;

    public SearchRequest() {}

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

    public SearchRequest(String source, String destination, String travelDate) {
        this.source = source;
        this.destination = destination;
        this.travelDate = travelDate;
    }

    public SearchRequest(String sourceCity, String boardingPoint, String destinationCity, String droppingPoint, String travelDate) {
        this.sourceCity = sourceCity;
        this.boardingPoint = boardingPoint;
        this.destinationCity = destinationCity;
        this.droppingPoint = droppingPoint;
        this.travelDate = travelDate;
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

    public String getSourceCity() {
        if (sourceCity != null && !sourceCity.trim().isEmpty()) {
            return sourceCity;
        }
        return source;
    }

    public void setSourceCity(String sourceCity) {
        this.sourceCity = sourceCity;
    }

    public String getBoardingPoint() {
        return boardingPoint;
    }

    public void setBoardingPoint(String boardingPoint) {
        this.boardingPoint = boardingPoint;
    }

    public String getDestinationCity() {
        if (destinationCity != null && !destinationCity.trim().isEmpty()) {
            return destinationCity;
        }
        return destination;
    }

    public void setDestinationCity(String destinationCity) {
        this.destinationCity = destinationCity;
    }

    public String getDroppingPoint() {
        return droppingPoint;
    }

    public void setDroppingPoint(String droppingPoint) {
        this.droppingPoint = droppingPoint;
    }

    public String getTravelDate() {
        return travelDate;
    }

    public void setTravelDate(String travelDate) {
        this.travelDate = travelDate;
    }

    @Override
    public String toString() {
        return "SearchRequest{" +
                "source='" + source + '\'' +
                ", destination='" + destination + '\'' +
                ", sourceCity='" + getSourceCity() + '\'' +
                ", boardingPoint='" + boardingPoint + '\'' +
                ", destinationCity='" + getDestinationCity() + '\'' +
                ", droppingPoint='" + droppingPoint + '\'' +
                ", travelDate='" + travelDate + '\'' +
                '}';
    }
}
