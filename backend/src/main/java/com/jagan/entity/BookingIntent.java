package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "booking_intent")
public class BookingIntent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long userId;

    private String source;

    private String destination;

    private LocalDate journeyDate;

    private LocalDateTime searchTimestamp;

    private Integer passengerCount;

    private String busType;

    private Integer availableBusCount;

    @Column(name = "open_seats_at_search")
    private Integer openSeatsAtSearch;

    @Column(name = "sold_out_search")
    private Boolean soldOutSearch = Boolean.FALSE;

    private Boolean bookingCompleted;

    private Long selectedBusId;

    private Boolean weekendFlag;

    private Boolean festivalFlag;

    @Enumerated(EnumType.STRING)
    private IntentStatus status;

    private Double confidenceScore;

    public BookingIntent() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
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

    public LocalDate getJourneyDate() {
        return journeyDate;
    }

    public void setJourneyDate(LocalDate journeyDate) {
        this.journeyDate = journeyDate;
    }

    public LocalDateTime getSearchTimestamp() {
        return searchTimestamp;
    }

    public void setSearchTimestamp(LocalDateTime searchTimestamp) {
        this.searchTimestamp = searchTimestamp;
    }

    public Integer getPassengerCount() {
        return passengerCount;
    }

    public void setPassengerCount(Integer passengerCount) {
        this.passengerCount = passengerCount;
    }

    public String getBusType() {
        return busType;
    }

    public void setBusType(String busType) {
        this.busType = busType;
    }

    public Integer getAvailableBusCount() {
        return availableBusCount;
    }

    public void setAvailableBusCount(Integer availableBusCount) {
        this.availableBusCount = availableBusCount;
    }

    public Integer getOpenSeatsAtSearch() {
        return openSeatsAtSearch;
    }

    public void setOpenSeatsAtSearch(Integer openSeatsAtSearch) {
        this.openSeatsAtSearch = openSeatsAtSearch;
    }

    public Boolean getSoldOutSearch() {
        return soldOutSearch;
    }

    public void setSoldOutSearch(Boolean soldOutSearch) {
        this.soldOutSearch = soldOutSearch;
    }

    public Boolean getBookingCompleted() {
        return bookingCompleted;
    }

    public void setBookingCompleted(Boolean bookingCompleted) {
        this.bookingCompleted = bookingCompleted;
    }

    public Long getSelectedBusId() {
        return selectedBusId;
    }

    public void setSelectedBusId(Long selectedBusId) {
        this.selectedBusId = selectedBusId;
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

    public IntentStatus getStatus() {
        return status;
    }

    public void setStatus(IntentStatus status) {
        this.status = status;
    }

    public Double getConfidenceScore() {
        return confidenceScore;
    }

    public void setConfidenceScore(Double confidenceScore) {
        this.confidenceScore = confidenceScore;
    }
}
