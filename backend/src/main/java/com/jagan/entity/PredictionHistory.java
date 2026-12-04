package com.jagan.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "prediction_history")
public class PredictionHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate predictionDate;

    private String route;

    private Integer predictedPassengers;

    private Integer actualPassengers;

    private Double predictionAccuracy;

    private Integer recommendedBuses;

    private String recommendationStatus;

    private LocalDateTime generatedTimestamp;

    private Double confidenceScore;

    private String recommendation;

    private Double trendFactor;

    private Double festivalFactor;

    private Double weekendFactor;

    private Double occupancyFactor;

    private Double conversionFactor;

    @Column(length = 1000)
    private String explanation;

    public PredictionHistory() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public LocalDate getPredictionDate() {
        return predictionDate;
    }

    public void setPredictionDate(LocalDate predictionDate) {
        this.predictionDate = predictionDate;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public Integer getPredictedPassengers() {
        return predictedPassengers;
    }

    public void setPredictedPassengers(Integer predictedPassengers) {
        this.predictedPassengers = predictedPassengers;
    }

    public Integer getActualPassengers() {
        return actualPassengers;
    }

    public void setActualPassengers(Integer actualPassengers) {
        this.actualPassengers = actualPassengers;
    }

    public Double getPredictionAccuracy() {
        return predictionAccuracy;
    }

    public void setPredictionAccuracy(Double predictionAccuracy) {
        this.predictionAccuracy = predictionAccuracy;
    }

    public Integer getRecommendedBuses() {
        return recommendedBuses;
    }

    public void setRecommendedBuses(Integer recommendedBuses) {
        this.recommendedBuses = recommendedBuses;
    }

    public String getRecommendationStatus() {
        return recommendationStatus;
    }

    public void setRecommendationStatus(String recommendationStatus) {
        this.recommendationStatus = recommendationStatus;
    }

    public LocalDateTime getGeneratedTimestamp() {
        return generatedTimestamp;
    }

    public void setGeneratedTimestamp(LocalDateTime generatedTimestamp) {
        this.generatedTimestamp = generatedTimestamp;
    }

    public Double getConfidenceScore() {
        return confidenceScore;
    }

    public void setConfidenceScore(Double confidenceScore) {
        this.confidenceScore = confidenceScore;
    }

    public String getRecommendation() {
        return recommendation;
    }

    public void setRecommendation(String recommendation) {
        this.recommendation = recommendation;
    }

    public Double getTrendFactor() {
        return trendFactor;
    }

    public void setTrendFactor(Double trendFactor) {
        this.trendFactor = trendFactor;
    }

    public Double getFestivalFactor() {
        return festivalFactor;
    }

    public void setFestivalFactor(Double festivalFactor) {
        this.festivalFactor = festivalFactor;
    }

    public Double getWeekendFactor() {
        return weekendFactor;
    }

    public void setWeekendFactor(Double weekendFactor) {
        this.weekendFactor = weekendFactor;
    }

    public Double getOccupancyFactor() {
        return occupancyFactor;
    }

    public void setOccupancyFactor(Double occupancyFactor) {
        this.occupancyFactor = occupancyFactor;
    }

    public Double getConversionFactor() {
        return conversionFactor;
    }

    public void setConversionFactor(Double conversionFactor) {
        this.conversionFactor = conversionFactor;
    }

    public String getExplanation() {
        return explanation;
    }

    public void setExplanation(String explanation) {
        this.explanation = explanation;
    }
}
