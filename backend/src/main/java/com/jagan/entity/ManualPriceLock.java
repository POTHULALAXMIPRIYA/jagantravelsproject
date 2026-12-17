package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "price_locks",
    uniqueConstraints = @UniqueConstraint(columnNames = {"bus_id", "journey_date"})
)
public class ManualPriceLock {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "bus_id", nullable = false)
    private Long busId;

    @Column(name = "bus_code")
    private String busCode;

    @Column(name = "bus_name")
    private String busName;

    @Column(name = "route_code")
    private String routeCode;

    @Column(name = "route_label")
    private String routeLabel;

    @Column(name = "journey_date", nullable = false)
    private LocalDate journeyDate;

    @Column(name = "previous_fare")
    private Double previousFare;

    @Column(name = "locked_fare", nullable = false)
    private Double lockedFare;

    @Column(name = "reason", nullable = false, length = 500)
    private String reason;

    @Column(name = "locked_by")
    private String lockedBy = "Admin";

    @Column(name = "locked_at")
    private LocalDateTime lockedAt;

    @Column(name = "active")
    private Boolean active = Boolean.TRUE;

    public ManualPriceLock() {
    }

    @PrePersist
    @PreUpdate
    protected void onSave() {
        if (lockedAt == null) lockedAt = LocalDateTime.now();
        if (active == null) active = Boolean.TRUE;
        if (lockedBy == null || lockedBy.isBlank()) lockedBy = "Admin";
    }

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

    public String getBusCode() {
        return busCode;
    }

    public void setBusCode(String busCode) {
        this.busCode = busCode;
    }

    public String getBusName() {
        return busName;
    }

    public void setBusName(String busName) {
        this.busName = busName;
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

    public LocalDate getJourneyDate() {
        return journeyDate;
    }

    public void setJourneyDate(LocalDate journeyDate) {
        this.journeyDate = journeyDate;
    }

    public Double getPreviousFare() {
        return previousFare;
    }

    public void setPreviousFare(Double previousFare) {
        this.previousFare = previousFare;
    }

    public Double getLockedFare() {
        return lockedFare;
    }

    public void setLockedFare(Double lockedFare) {
        this.lockedFare = lockedFare;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getLockedBy() {
        return lockedBy;
    }

    public void setLockedBy(String lockedBy) {
        this.lockedBy = lockedBy;
    }

    public LocalDateTime getLockedAt() {
        return lockedAt;
    }

    public void setLockedAt(LocalDateTime lockedAt) {
        this.lockedAt = lockedAt;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }
}
