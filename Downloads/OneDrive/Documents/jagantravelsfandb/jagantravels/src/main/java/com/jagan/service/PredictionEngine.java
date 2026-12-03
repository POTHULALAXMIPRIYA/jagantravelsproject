package com.jagan.service;

import java.time.LocalDate;
import java.util.Map;

public interface PredictionEngine {
    int predictDemand(String source, String destination, LocalDate date);
    double getConfidenceScore(String source, String destination, LocalDate date);
    Map<String, Double> getContributingFactors(String source, String destination, LocalDate date);
}
