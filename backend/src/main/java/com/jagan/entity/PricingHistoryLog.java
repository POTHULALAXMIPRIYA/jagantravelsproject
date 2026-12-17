package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "pricing_history_log")
public class PricingHistoryLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long busId;
    private String busName;
    private String route;
    private String travelDate;
    private Double baseFare;
    private Double occupancyPercentage;
    private Double demandScore;
    private Double velocityRatio;
    private String appliedSurges; // comma-separated descriptions
    private String appliedDiscounts; // comma-separated descriptions
    private Double finalFare;
    private Double previousFare;
    private String changeType = "AUTO_RULE";
    private String changeReason;
    private String changedBy = "System";
    private LocalDateTime pricingTimestamp;

    public PricingHistoryLog() {}

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getBusId() {
        return busId;
    }

    public void setBusId(Long busId) {
        this.busId = busId;
    }

    public String getBusName() {
        return busName;
    }

    public void setBusName(String busName) {
        this.busName = busName;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public String getTravelDate() {
        return travelDate;
    }

    public void setTravelDate(String travelDate) {
        this.travelDate = travelDate;
    }

    public Double getBaseFare() {
        return baseFare;
    }

    public void setBaseFare(Double baseFare) {
        this.baseFare = baseFare;
    }

    public Double getOccupancyPercentage() {
        return occupancyPercentage;
    }

    public void setOccupancyPercentage(Double occupancyPercentage) {
        this.occupancyPercentage = occupancyPercentage;
    }

    public Double getDemandScore() {
        return demandScore;
    }

    public void setDemandScore(Double demandScore) {
        this.demandScore = demandScore;
    }

    public Double getVelocityRatio() {
        return velocityRatio;
    }

    public void setVelocityRatio(Double velocityRatio) {
        this.velocityRatio = velocityRatio;
    }

    public String getAppliedSurges() {
        return appliedSurges;
    }

    public void setAppliedSurges(String appliedSurges) {
        this.appliedSurges = appliedSurges;
    }

    public String getAppliedDiscounts() {
        return appliedDiscounts;
    }

    public void setAppliedDiscounts(String appliedDiscounts) {
        this.appliedDiscounts = appliedDiscounts;
    }

    public Double getFinalFare() {
        return finalFare;
    }

    public void setFinalFare(Double finalFare) {
        this.finalFare = finalFare;
    }

    public LocalDateTime getPricingTimestamp() {
        return pricingTimestamp;
    }

    public void setPricingTimestamp(LocalDateTime pricingTimestamp) {
        this.pricingTimestamp = pricingTimestamp;
    }

    public Double getPreviousFare() {
        return previousFare;
    }

    public void setPreviousFare(Double previousFare) {
        this.previousFare = previousFare;
    }

    public String getChangeType() {
        return changeType;
    }

    public void setChangeType(String changeType) {
        this.changeType = changeType;
    }

    public String getChangeReason() {
        return changeReason;
    }

    public void setChangeReason(String changeReason) {
        this.changeReason = changeReason;
    }

    public String getChangedBy() {
        return changedBy;
    }

    public void setChangedBy(String changedBy) {
        this.changedBy = changedBy;
    }
}
