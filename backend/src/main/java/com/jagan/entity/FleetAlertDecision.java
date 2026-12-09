package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "fleet_alert_decisions")
public class FleetAlertDecision {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "alert_key", unique = true, nullable = false)
    private String alertKey;

    @Column(name = "route_code")
    private String routeCode;

    @Column(name = "route_label")
    private String routeLabel;

    @Column(name = "origin_city")
    private String originCity;

    @Column(name = "destination_city")
    private String destinationCity;

    @Column(name = "journey_date", nullable = false)
    private LocalDate journeyDate;

    @Column(name = "alert_type", nullable = false)
    private String alertType; // ADD_BUS | REDUCE_BUS

    @Column(name = "suggested_bus_delta")
    private Integer suggestedBusDelta = 1;

    @Column(name = "predicted_passengers")
    private Integer predictedPassengers = 0;

    @Column(name = "scheduled_capacity")
    private Integer scheduledCapacity = 0;

    @Column(name = "reason_text", length = 1000)
    private String reasonText;

    @Column(name = "status", nullable = false)
    private String status = "PENDING"; // APPROVED | REJECTED

    @Column(name = "action_note", length = 1000)
    private String actionNote;

    @Column(name = "deployed_bus_id")
    private Long deployedBusId;

    @Column(name = "deployed_bus_code")
    private String deployedBusCode;

    @Column(name = "assigned_driver_id")
    private Long assignedDriverId;

    @Column(name = "assigned_driver_name")
    private String assignedDriverName;

    @Column(name = "decided_by")
    private String decidedBy = "Admin";

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    public FleetAlertDecision() {
    }

    @PrePersist
    @PreUpdate
    protected void onSave() {
        if (decidedAt == null) decidedAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getAlertKey() {
        return alertKey;
    }

    public void setAlertKey(String alertKey) {
        this.alertKey = alertKey;
    }

    public String getRouteCode() {
        return routeCode;
    }

    public void setRouteCode(String routeCode) {
        this.routeCode = routeCode;
    }

    public String getRouteLabel() {
        return routeLabel;
    }

    public void setRouteLabel(String routeLabel) {
        this.routeLabel = routeLabel;
    }

    public String getOriginCity() {
        return originCity;
    }

    public void setOriginCity(String originCity) {
        this.originCity = originCity;
    }

    public String getDestinationCity() {
        return destinationCity;
    }

    public void setDestinationCity(String destinationCity) {
        this.destinationCity = destinationCity;
    }

    public LocalDate getJourneyDate() {
        return journeyDate;
    }

    public void setJourneyDate(LocalDate journeyDate) {
        this.journeyDate = journeyDate;
    }

    public String getAlertType() {
        return alertType;
    }

    public void setAlertType(String alertType) {
        this.alertType = alertType;
    }

    public Integer getSuggestedBusDelta() {
        return suggestedBusDelta;
    }

    public void setSuggestedBusDelta(Integer suggestedBusDelta) {
        this.suggestedBusDelta = suggestedBusDelta;
    }

    public Integer getPredictedPassengers() {
        return predictedPassengers;
    }

    public void setPredictedPassengers(Integer predictedPassengers) {
        this.predictedPassengers = predictedPassengers;
    }

    public Integer getScheduledCapacity() {
        return scheduledCapacity;
    }

    public void setScheduledCapacity(Integer scheduledCapacity) {
        this.scheduledCapacity = scheduledCapacity;
    }

    public String getReasonText() {
        return reasonText;
    }

    public void setReasonText(String reasonText) {
        this.reasonText = reasonText;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getActionNote() {
        return actionNote;
    }

    public void setActionNote(String actionNote) {
        this.actionNote = actionNote;
    }

    public Long getDeployedBusId() {
        return deployedBusId;
    }

    public void setDeployedBusId(Long deployedBusId) {
        this.deployedBusId = deployedBusId;
    }

    public String getDeployedBusCode() {
        return deployedBusCode;
    }

    public void setDeployedBusCode(String deployedBusCode) {
        this.deployedBusCode = deployedBusCode;
    }

    public Long getAssignedDriverId() {
        return assignedDriverId;
    }

    public void setAssignedDriverId(Long assignedDriverId) {
        this.assignedDriverId = assignedDriverId;
    }

    public String getAssignedDriverName() {
        return assignedDriverName;
    }

    public void setAssignedDriverName(String assignedDriverName) {
        this.assignedDriverName = assignedDriverName;
    }

    public String getDecidedBy() {
        return decidedBy;
    }

    public void setDecidedBy(String decidedBy) {
        this.decidedBy = decidedBy;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public void setDecidedAt(LocalDateTime decidedAt) {
        this.decidedAt = decidedAt;
    }
}
