package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "festival_calendar")
public class FestivalCalendar {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "festival_name")
    private String festivalName;

    @Column(name = "state_name")
    private String stateName;

    @Column(name = "festival_date")
    private LocalDate festivalDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "route_code")
    private String routeCode = "ALL";

    @Column(name = "demand_increase_percentage")
    private Integer demandIncreasePercentage;

    @Column(name = "dynamic_price_percentage")
    private Integer dynamicPricePercentage;

    @Column(name = "festival_type")
    private String festivalType;

    @Column(name = "holiday_type")
    private String holidayType;

    @Column(name = "description")
    private String description;

    @Column(name = "is_active")
    private Boolean isActive = Boolean.TRUE;

    public FestivalCalendar() {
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

    public String getStateName() {
        return stateName;
    }

    public void setStateName(String stateName) {
        this.stateName = stateName;
    }

    public LocalDate getFestivalDate() {
        return festivalDate;
    }

    public void setFestivalDate(LocalDate festivalDate) {
        this.festivalDate = festivalDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public String getRouteCode() {
        return routeCode;
    }

    public void setRouteCode(String routeCode) {
        this.routeCode = routeCode;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }

    public Integer getDemandIncreasePercentage() {
        return demandIncreasePercentage;
    }

    public void setDemandIncreasePercentage(Integer demandIncreasePercentage) {
        this.demandIncreasePercentage = demandIncreasePercentage;
    }

    public Integer getDynamicPricePercentage() {
        return dynamicPricePercentage;
    }

    public void setDynamicPricePercentage(Integer dynamicPricePercentage) {
        this.dynamicPricePercentage = dynamicPricePercentage;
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
}