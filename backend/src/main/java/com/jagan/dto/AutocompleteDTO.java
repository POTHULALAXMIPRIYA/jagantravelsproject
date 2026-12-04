package com.jagan.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public class AutocompleteDTO {
    private String type;
    private String city;
    private String boardingPoint;
    private String droppingPoint;
    private String label;

    public AutocompleteDTO() {}

    public AutocompleteDTO(String type, String city, String label) {
        this.type = type;
        this.city = city;
        this.label = label;
    }

    public AutocompleteDTO(String type, String city, String point, String label, boolean isBoarding) {
        this.type = type;
        this.city = city;
        if (isBoarding) {
            this.boardingPoint = point;
        } else {
            this.droppingPoint = point;
        }
        this.label = label;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getBoardingPoint() {
        return boardingPoint;
    }

    public void setBoardingPoint(String boardingPoint) {
        this.boardingPoint = boardingPoint;
    }

    public String getDroppingPoint() {
        return droppingPoint;
    }

    public void setDroppingPoint(String droppingPoint) {
        this.droppingPoint = droppingPoint;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }
}
