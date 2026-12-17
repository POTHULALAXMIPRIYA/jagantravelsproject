package com.jagan.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "route_master")
public class RouteMaster {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "route_code", unique = true, nullable = false)
    private String routeCode;

    @Column(name = "origin_city", nullable = false)
    private String originCity;

    @Column(name = "destination_city", nullable = false)
    private String destinationCity;

    @Column(name = "origin_region")
    private String originRegion;

    @Column(name = "destination_region")
    private String destinationRegion;

    @Column(name = "baseline_buses")
    private Integer baselineBuses = 5;

    @Column(name = "seats_per_bus")
    private Integer seatsPerBus = 40;

    @Column(name = "reserve_buses")
    private Integer reserveBuses = 2;

    @Column(name = "base_fare_inr")
    private Double baseFareInr = 1000.0;

    @Column(name = "min_fare_inr")
    private Double minFareInr = 750.0;

    @Column(name = "max_fare_inr")
    private Double maxFareInr = 1650.0;

    @Column(name = "early_bird_discount_pct")
    private Double earlyBirdDiscountPct = 10.0;

    @Column(name = "low_load_discount_pct")
    private Double lowLoadDiscountPct = 10.0;

    @Column(name = "scarcity_surge_pct")
    private Double scarcitySurgePct = 15.0;

    @Column(name = "auto_rules_enabled")
    private Boolean autoRulesEnabled = Boolean.TRUE;

    @Column(name = "active")
    private Boolean active = true;

    public RouteMaster() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getRouteCode() {
        return routeCode;
    }

    public void setRouteCode(String routeCode) {
        this.routeCode = routeCode;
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

    public String getOriginRegion() {
        return originRegion;
    }

    public void setOriginRegion(String originRegion) {
        this.originRegion = originRegion;
    }

    public String getDestinationRegion() {
        return destinationRegion;
    }

    public void setDestinationRegion(String destinationRegion) {
        this.destinationRegion = destinationRegion;
    }

    public Integer getBaselineBuses() {
        return baselineBuses;
    }

    public void setBaselineBuses(Integer baselineBuses) {
        this.baselineBuses = baselineBuses;
    }

    public Integer getSeatsPerBus() {
        return seatsPerBus;
    }

    public void setSeatsPerBus(Integer seatsPerBus) {
        this.seatsPerBus = seatsPerBus;
    }

    public Integer getReserveBuses() {
        return reserveBuses;
    }

    public void setReserveBuses(Integer reserveBuses) {
        this.reserveBuses = reserveBuses;
    }

    public Double getBaseFareInr() {
        return baseFareInr;
    }

    public void setBaseFareInr(Double baseFareInr) {
        this.baseFareInr = baseFareInr;
    }

    public Double getMinFareInr() {
        return minFareInr;
    }

    public void setMinFareInr(Double minFareInr) {
        this.minFareInr = minFareInr;
    }

    public Double getMaxFareInr() {
        return maxFareInr;
    }

    public void setMaxFareInr(Double maxFareInr) {
        this.maxFareInr = maxFareInr;
    }

    public Double getEarlyBirdDiscountPct() {
        return earlyBirdDiscountPct;
    }

    public void setEarlyBirdDiscountPct(Double earlyBirdDiscountPct) {
        this.earlyBirdDiscountPct = earlyBirdDiscountPct;
    }

    public Double getLowLoadDiscountPct() {
        return lowLoadDiscountPct;
    }

    public void setLowLoadDiscountPct(Double lowLoadDiscountPct) {
        this.lowLoadDiscountPct = lowLoadDiscountPct;
    }

    public Double getScarcitySurgePct() {
        return scarcitySurgePct;
    }

    public void setScarcitySurgePct(Double scarcitySurgePct) {
        this.scarcitySurgePct = scarcitySurgePct;
    }

    public Boolean getAutoRulesEnabled() {
        return autoRulesEnabled;
    }

    public void setAutoRulesEnabled(Boolean autoRulesEnabled) {
        this.autoRulesEnabled = autoRulesEnabled;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }
}
