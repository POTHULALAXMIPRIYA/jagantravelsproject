package com.jagan.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "festival_route_impact")
public class FestivalRouteImpact {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "festival_name")
    private String festivalName;

    @Column(name = "from_city")
    private String fromCity;

    @Column(name = "to_city")
    private String toCity;

    @Column(name = "destination_state")
    private String destinationState;

    @Column(name = "priority")
    private String priority;

    @Column(name = "expected_demand_increase")
    private Integer expectedDemandIncrease;

    @Column(name = "dynamic_price_percentage")
    private Integer dynamicPricePercentage;

    @Column(name = "extra_buses")
    private Integer extraBuses;

    public FestivalRouteImpact() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getFestivalName() {
        return festivalName;
    }

    public void setFestivalName(String festivalName) {
        this.festivalName = festivalName;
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