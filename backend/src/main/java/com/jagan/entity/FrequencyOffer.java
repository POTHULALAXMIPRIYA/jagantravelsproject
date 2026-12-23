package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "frequency_offers")
public class FrequencyOffer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "offer_code", unique = true, nullable = false, length = 40)
    private String offerCode;

    @Column(name = "title", nullable = false, length = 120)
    private String title;

    @Column(name = "description", length = 500)
    private String description;

    /**
     * FIRST_TIME, RECENT_FREQUENCY, MILESTONE, WIN_BACK, or ALL
     */
    @Column(name = "rule_type", nullable = false, length = 30)
    private String ruleType = "MILESTONE";

    @Column(name = "min_total_trips", nullable = false)
    private Integer minTotalTrips = 0;

    @Column(name = "max_total_trips")
    private Integer maxTotalTrips;

    @Column(name = "min_recent_trips", nullable = false)
    private Integer minRecentTrips = 0;

    @Column(name = "lookback_days", nullable = false)
    private Integer lookbackDays = 30;

    /**
     * FLAT or PERCENT
     */
    @Column(name = "discount_type", nullable = false, length = 20)
    private String discountType = "FLAT";

    @Column(name = "discount_value", nullable = false)
    private Double discountValue = 100.0;

    @Column(name = "max_discount_inr")
    private Double maxDiscountInr;

    @Column(name = "min_fare_inr", nullable = false)
    private Double minFareInr = 0.0;

    @Column(name = "route_code", length = 32)
    private String routeCode;

    @Column(name = "active", nullable = false)
    private Boolean active = true;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getOfferCode() { return offerCode; }
    public void setOfferCode(String offerCode) { this.offerCode = offerCode; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getRuleType() { return ruleType; }
    public void setRuleType(String ruleType) { this.ruleType = ruleType; }

    public Integer getMinTotalTrips() { return minTotalTrips; }
    public void setMinTotalTrips(Integer minTotalTrips) { this.minTotalTrips = minTotalTrips; }

    public Integer getMaxTotalTrips() { return maxTotalTrips; }
    public void setMaxTotalTrips(Integer maxTotalTrips) { this.maxTotalTrips = maxTotalTrips; }

    public Integer getMinRecentTrips() { return minRecentTrips; }
    public void setMinRecentTrips(Integer minRecentTrips) { this.minRecentTrips = minRecentTrips; }

    public Integer getLookbackDays() { return lookbackDays; }
    public void setLookbackDays(Integer lookbackDays) { this.lookbackDays = lookbackDays; }

    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }

    public Double getDiscountValue() { return discountValue; }
    public void setDiscountValue(Double discountValue) { this.discountValue = discountValue; }

    public Double getMaxDiscountInr() { return maxDiscountInr; }
    public void setMaxDiscountInr(Double maxDiscountInr) { this.maxDiscountInr = maxDiscountInr; }

    public Double getMinFareInr() { return minFareInr; }
    public void setMinFareInr(Double minFareInr) { this.minFareInr = minFareInr; }

    public String getRouteCode() { return routeCode; }
    public void setRouteCode(String routeCode) { this.routeCode = routeCode; }

    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
