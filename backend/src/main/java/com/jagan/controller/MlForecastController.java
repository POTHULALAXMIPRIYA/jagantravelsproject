package com.jagan.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jagan.entity.FestivalCalendar;
import com.jagan.entity.RouteMaster;
import com.jagan.entity.TripSchedule;
import com.jagan.repository.FestivalCalendarRepository;
import com.jagan.repository.RouteMasterRepository;
import com.jagan.repository.TripScheduleRepository;
import com.jagan.service.FleetService;
import com.jagan.service.PredictionEngine;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/admin/ml")
public class MlForecastController {

    @Value("${ml.service.url:http://localhost:8001}")
    private String mlServiceUrl;

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private FestivalCalendarRepository festivalCalendarRepository;

    @Autowired
    private PredictionEngine predictionEngine;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();

    @GetMapping("/forecast")
    public ResponseEntity<Map<String, Object>> getForecast(
            @RequestParam(defaultValue = "R1") String routeId,
            @RequestParam(defaultValue = "14") int days,
            @RequestParam(required = false) String startDate) {

        int safeDays = Math.max(1, Math.min(30, days));
        String effectiveStart = (startDate != null && !startDate.isBlank())
                ? startDate
                : LocalDate.now().plusDays(1).toString();

        // 1. Try Python LightGBM FastAPI service first
        try {
            String url = String.format(
                    "%s/ml/forecast?route_id=%s&days=%d&start_date=%s",
                    mlServiceUrl,
                    URLEncoder.encode(routeId, StandardCharsets.UTF_8),
                    safeDays,
                    URLEncoder.encode(effectiveStart, StandardCharsets.UTF_8)
            );
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200 && resp.body() != null) {
                Map<String, Object> parsed = objectMapper.readValue(
                        resp.body(), new TypeReference<Map<String, Object>>() {});
                parsed.put("source", "PYTHON_ML");
                return ResponseEntity.ok(parsed);
            }
        } catch (Exception ex) {
            System.out.println("ML FastAPI unavailable, using Java fallback forecast: " + ex.getMessage());
        }

        // 2. Graceful Java fallback using RouteMaster + TripSchedule + PredictionEngine
        return ResponseEntity.ok(buildJavaFallbackForecast(routeId, safeDays, LocalDate.parse(effectiveStart)));
    }

    @GetMapping("/benchmark")
    public ResponseEntity<Map<String, Object>> getBenchmark() {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(mlServiceUrl + "/ml/benchmark"))
                    .timeout(Duration.ofSeconds(3))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200 && resp.body() != null) {
                Map<String, Object> parsed = objectMapper.readValue(
                        resp.body(), new TypeReference<Map<String, Object>>() {});
                parsed.put("source", "PYTHON_ML");
                return ResponseEntity.ok(parsed);
            }
        } catch (Exception ignored) {
        }
        return ResponseEntity.ok(Map.of(
                "source", "OFFLINE",
                "winner", "lightgbm",
                "note", "Start Python ML service on port 8001 for live LightGBM forecasts & full benchmark report."
        ));
    }

    private Map<String, Object> buildJavaFallbackForecast(String routeId, int days, LocalDate startD) {
        List<RouteMaster> routes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        List<RouteMaster> targetRoutes = new ArrayList<>();
        for (RouteMaster rm : routes) {
            if ("ALL".equalsIgnoreCase(routeId) || rm.getRouteCode().equalsIgnoreCase(routeId)) {
                targetRoutes.add(rm);
            }
        }

        List<FestivalCalendar> allFests = festivalCalendarRepository.findAll();
        List<Map<String, Object>> forecasts = new ArrayList<>();

        for (RouteMaster rm : targetRoutes) {
            int spb = rm.getSeatsPerBus() != null ? rm.getSeatsPerBus() : 40;
            int baseBuses = rm.getBaselineBuses() != null ? rm.getBaselineBuses() : 5;
            int defaultCap = spb * baseBuses;

            for (int i = 0; i < days; i++) {
                LocalDate d = startD.plusDays(i);
                int pred = predictionEngine.predictDemand(rm.getOriginCity(), rm.getDestinationCity(), d);
                if (pred <= 0) {
                    boolean wknd = d.getDayOfWeek().getValue() >= 5;
                    pred = (int) Math.round(defaultCap * (wknd ? 0.92 : 0.72));
                }
                int ly = (int) Math.round(pred * 0.92);

                List<TripSchedule> scheds = tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(d);
                int cap = 0;
                int booked = 0;
                int busCount = 0;
                for (TripSchedule ts : scheds) {
                    if (FleetService.sameCity(ts.getSourceCity(), rm.getOriginCity())
                            && FleetService.sameCity(ts.getDestinationCity(), rm.getDestinationCity())
                            && !"CANCELLED".equalsIgnoreCase(ts.getScheduleStatus())) {
                        cap += ts.getTotalSeats();
                        booked += ts.getBookedSeats();
                        busCount++;
                    }
                }
                if (cap == 0) {
                    cap = defaultCap;
                    busCount = baseBuses;
                }

                String festName = null;
                Integer dOff = null;
                for (FestivalCalendar fc : allFests) {
                    if (Boolean.FALSE.equals(fc.getIsActive()) || fc.getFestivalDate() == null) continue;
                    String rc = fc.getRouteCode();
                    if (rc != null && !rc.isBlank() && !"ALL".equalsIgnoreCase(rc) && !rc.equalsIgnoreCase(rm.getRouteCode())) continue;
                    LocalDate fStart = fc.getFestivalDate();
                    LocalDate fEnd = fc.getEndDate() != null ? fc.getEndDate() : fStart;
                    long diff;
                    if (!d.isBefore(fStart) && !d.isAfter(fEnd)) {
                        diff = 0;
                    } else if (d.isBefore(fStart)) {
                        diff = -java.time.temporal.ChronoUnit.DAYS.between(d, fStart);
                    } else {
                        diff = java.time.temporal.ChronoUnit.DAYS.between(fEnd, d);
                    }
                    if (Math.abs(diff) <= 3) {
                        festName = fc.getFestivalName();
                        dOff = (int) diff;
                        break;
                    }
                }

                int busesNeeded = (int) Math.ceil((double) pred / Math.max(1, spb));
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("routeId", rm.getRouteCode());
                item.put("routeLabel", rm.getOriginCity() + " -> " + rm.getDestinationCity());
                item.put("originCity", rm.getOriginCity());
                item.put("destinationCity", rm.getDestinationCity());
                item.put("date", d.toString());
                item.put("dayOfWeek", d.getDayOfWeek().name().substring(0, 3));
                item.put("dbd", i + 1);
                item.put("bookedSoFar", booked);
                item.put("predictedPassengers", pred);
                item.put("lastYearPassengers", ly);
                item.put("vsLastYearPct", Math.round(1000.0 * (pred - ly) / Math.max(1, ly)) / 10.0);
                item.put("capacitySeats", cap);
                item.put("scheduledBuses", busCount);
                item.put("busesNeeded", busesNeeded);
                item.put("busGap", busesNeeded - busCount);
                item.put("confidenceScore", 74);
                item.put("festivalName", festName);
                item.put("daysFromFestival", dOff);
                item.put("reasonSummary", "Java heuristic fallback (start Python ML service for LightGBM predictions)");
                forecasts.add(item);
            }
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("source", "JAVA_FALLBACK");
        res.put("modelName", "java_fallback_heuristic");
        res.put("forecasts", forecasts);
        return res;
    }
}
