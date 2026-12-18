package com.jagan.service;

import com.jagan.controller.MlForecastController;
import com.jagan.entity.*;
import com.jagan.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class FleetAlertService {

    @Autowired
    private MlForecastController mlForecastController;

    @Autowired
    private FleetService fleetService;

    @Autowired
    private FleetAlertDecisionRepository decisionRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private DriverAssignmentRepository driverAssignmentRepository;

    public Map<String, Object> generateFleetAlerts(String routeId, int days, LocalDate startDate) {
        LocalDate effectiveStart = startDate != null ? startDate : LocalDate.now().plusDays(1);
        int safeDays = Math.max(1, Math.min(30, days));

        Map<String, Object> forecastPayload = mlForecastController
                .getForecast(routeId != null ? routeId : "ALL", safeDays, effectiveStart.toString())
                .getBody();

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> forecasts = forecastPayload != null && forecastPayload.get("forecasts") instanceof List
                ? (List<Map<String, Object>>) forecastPayload.get("forecasts")
                : Collections.emptyList();

        Map<String, FleetAlertDecision> existingDecisions = new HashMap<>();
        for (FleetAlertDecision d : decisionRepository.findAll()) {
            existingDecisions.put(d.getAlertKey(), d);
        }

        List<Map<String, Object>> alerts = new ArrayList<>();
        int pendingCount = 0;
        int approvedCount = 0;
        int rejectedCount = 0;
        int addCount = 0;
        int reduceCount = 0;

        for (Map<String, Object> f : forecasts) {
            String rid = String.valueOf(f.getOrDefault("routeId", ""));
            String routeLabel = String.valueOf(f.getOrDefault("routeLabel", ""));
            String originCity = String.valueOf(f.getOrDefault("originCity", ""));
            String destinationCity = String.valueOf(f.getOrDefault("destinationCity", ""));
            String dateStr = String.valueOf(f.getOrDefault("date", ""));
            String dow = String.valueOf(f.getOrDefault("dayOfWeek", ""));
            int pred = ((Number) f.getOrDefault("predictedPassengers", 0)).intValue();
            int ly = ((Number) f.getOrDefault("lastYearPassengers", pred)).intValue();
            double vsLyPct = ((Number) f.getOrDefault("vsLastYearPct", 0.0)).doubleValue();
            int cap = ((Number) f.getOrDefault("capacitySeats", 200)).intValue();
            int scheduledBuses = ((Number) f.getOrDefault("scheduledBuses", 5)).intValue();
            int seatsPerBus = ((Number) f.getOrDefault("seatsPerBus", 40)).intValue();
            String festName = f.get("festivalName") != null ? String.valueOf(f.get("festivalName")) : null;
            Integer daysFromFest = f.get("daysFromFestival") instanceof Number
                    ? ((Number) f.get("daysFromFestival")).intValue() : null;
            int bookedSoFar = ((Number) f.getOrDefault("bookedSoFar", 0)).intValue();

            int busGap = f.get("busGap") instanceof Number ? ((Number) f.get("busGap")).intValue() : 0;
            int diffSeats = pred - cap;
            double occPct = cap > 0 ? Math.round(1000.0 * pred / cap) / 10.0 : 0.0;

            String alertType = null;
            int busDelta = 0;
            String priority = "MEDIUM";

            // Trigger 1: Extra Bus whenever forecast exceeds planned seats (matches Forecast "Days Short on Seats")
            if (diffSeats > 0 || busGap > 0) {
                alertType = "ADD_BUS";
                int computedDelta = (int) Math.ceil((double) Math.max(1, diffSeats) / Math.max(1, seatsPerBus));
                busDelta = Math.max(1, Math.max(busGap, computedDelta));
                priority = diffSeats >= 40 ? "HIGH" : ((diffSeats >= 16 || festName != null) ? "MEDIUM" : "LOW");
            }
            // Trigger 2: Reduce Bus (projected occupancy < 60% & at least 48 spare seats, keeping >= 2 buses)
            else if (scheduledBuses > 2 && occPct < 60.0 && (-diffSeats) >= 48) {
                alertType = "REDUCE_BUS";
                busDelta = -1;
                priority = occPct < 45.0 ? "MEDIUM" : "LOW";
            } else {
                // Keep previously acted alerts visible in history even if schedule capacity adjusted after approval
                LocalDate jDate = LocalDate.parse(dateStr);
                String addKey = rid + "_" + dateStr + "_ADD_BUS";
                String redKey = rid + "_" + dateStr + "_REDUCE_BUS";
                FleetAlertDecision prevAct = existingDecisions.getOrDefault(addKey, existingDecisions.get(redKey));
                if (prevAct != null && !"PENDING".equalsIgnoreCase(prevAct.getStatus())) {
                    Map<String, Object> hist = buildAlertMapFromDecision(prevAct, dow, occPct, vsLyPct, ly, festName);
                    alerts.add(hist);
                    if ("APPROVED".equalsIgnoreCase(prevAct.getStatus())) approvedCount++;
                    else if ("REJECTED".equalsIgnoreCase(prevAct.getStatus())) rejectedCount++;
                    if ("ADD_BUS".equals(prevAct.getAlertType())) addCount++; else reduceCount++;
                }
                continue;
            }

            String alertKey = rid + "_" + dateStr + "_" + alertType;
            FleetAlertDecision saved = existingDecisions.get(alertKey);
            String status = saved != null ? saved.getStatus() : "PENDING";

            // Build clear operations reason text
            List<String> parts = new ArrayList<>();
            if (festName != null) {
                if (daysFromFest != null && daysFromFest < 0) {
                    parts.add(festName + " in " + Math.abs(daysFromFest) + " days");
                } else if (daysFromFest != null && daysFromFest == 0) {
                    parts.add(festName + " Day");
                } else {
                    parts.add(festName + " window");
                }
            } else if ("Fri".equals(dow) || "Sat".equals(dow) || "Sun".equals(dow)) {
                parts.add("Weekend (" + dow + ") surge");
            }
            if (vsLyPct >= 5.0) {
                parts.add("+" + vsLyPct + "% ahead of last year (" + ly + ")");
            } else if (vsLyPct <= -8.0) {
                parts.add(Math.abs(vsLyPct) + "% lower than last year (" + ly + ")");
            }
            if ("ADD_BUS".equals(alertType)) {
                parts.add("Short by " + diffSeats + " seats (" + pred + " expected vs. " + cap + " planned)");
            } else {
                parts.add("Only " + Math.round(occPct) + "% full (" + pred + " expected vs. " + cap + " planned)");
            }
            String reasonText = String.join(" · ", parts);

            // Check live reserve bus & preferred-route free driver readiness from Feature 7
            LocalDate jDate = LocalDate.parse(dateStr);
            Map<String, Object> avail = fleetService.getRouteAvailability(originCity, destinationCity, jDate, null, null);
            int reserveFreeCount = ((Number) avail.getOrDefault("reserveBusesFreeCount", 0)).intValue();
            int freePrefDrivers = ((Number) avail.getOrDefault("driversFreePreferredCount", 0)).intValue();
            int freeDriversTotal = ((Number) avail.getOrDefault("driversFreeCount", 0)).intValue();

            @SuppressWarnings("unchecked")
            List<Map<String, Object>> freeDrivers = (List<Map<String, Object>>) avail.getOrDefault("freeDriversRanked", Collections.emptyList());
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> freeReserveBuses = (List<Map<String, Object>>) avail.getOrDefault("reserveBusesFree", Collections.emptyList());

            String recDriver = !freeDrivers.isEmpty()
                    ? freeDrivers.get(0).get("name") + (Boolean.TRUE.equals(freeDrivers.get(0).get("matchesPreferredRoute")) ? " (★ Preferred Route)" : "")
                    : "No free drivers";
            String recReserveBus = !freeReserveBuses.isEmpty()
                    ? String.valueOf(freeReserveBuses.get(0).get("busCode"))
                    : "No free reserve bus";

            Map<String, Object> card = new LinkedHashMap<>();
            card.put("alertKey", alertKey);
            card.put("routeId", rid);
            card.put("routeLabel", routeLabel.replace("->", "➔"));
            card.put("originCity", originCity);
            card.put("destinationCity", destinationCity);
            card.put("date", dateStr);
            card.put("dayOfWeek", dow);
            card.put("alertType", alertType);
            card.put("priority", priority);
            card.put("suggestedBusDelta", busDelta);
            card.put("suggestionTitle", "ADD_BUS".equals(alertType)
                    ? ("Add " + busDelta + (busDelta == 1 ? " Extra Bus" : " Extra Buses"))
                    : "Reduce 1 Bus (Consolidate Low-Load Trip)");
            card.put("predictedPassengers", pred);
            card.put("bookedSoFar", bookedSoFar);
            card.put("lastYearPassengers", ly);
            card.put("vsLastYearPct", vsLyPct);
            card.put("scheduledCapacity", cap);
            card.put("scheduledBuses", scheduledBuses);
            card.put("predictedOccupancyPct", occPct);
            card.put("seatGap", diffSeats);
            card.put("festivalName", festName);
            card.put("reasonText", reasonText);
            card.put("reserveBusesFreeCount", reserveFreeCount);
            card.put("freePreferredDriversCount", freePrefDrivers);
            card.put("freeDriversCount", freeDriversTotal);
            card.put("recommendedReserveBus", recReserveBus);
            card.put("recommendedDriver", recDriver);
            card.put("status", status);
            if (saved != null) {
                card.put("actionNote", saved.getActionNote());
                card.put("deployedBusCode", saved.getDeployedBusCode());
                card.put("assignedDriverName", saved.getAssignedDriverName());
                card.put("decidedAt", saved.getDecidedAt() != null ? saved.getDecidedAt().toString() : null);
            }

            alerts.add(card);
            if ("PENDING".equals(status)) pendingCount++;
            else if ("APPROVED".equals(status)) approvedCount++;
            else if ("REJECTED".equals(status)) rejectedCount++;
            if ("ADD_BUS".equals(alertType)) addCount++; else reduceCount++;
        }

        // Sort: PENDING first, then HIGH priority, then earliest date
        alerts.sort((a, b) -> {
            int sa = "PENDING".equals(a.get("status")) ? 0 : 1;
            int sb = "PENDING".equals(b.get("status")) ? 0 : 1;
            if (sa != sb) return Integer.compare(sa, sb);
            Map<String, Integer> pRank = Map.of("HIGH", 0, "MEDIUM", 1, "LOW", 2);
            int pa = pRank.getOrDefault(String.valueOf(a.get("priority")), 2);
            int pb = pRank.getOrDefault(String.valueOf(b.get("priority")), 2);
            if (pa != pb) return Integer.compare(pa, pb);
            return String.valueOf(a.get("date")).compareTo(String.valueOf(b.get("date")));
        });

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("source", forecastPayload != null ? forecastPayload.get("source") : "JAVA_FALLBACK");
        res.put("totalAlerts", alerts.size());
        res.put("pendingCount", pendingCount);
        res.put("approvedCount", approvedCount);
        res.put("rejectedCount", rejectedCount);
        res.put("addBusAlertsCount", addCount);
        res.put("reduceBusAlertsCount", reduceCount);
        res.put("alerts", alerts);
        return res;
    }

    private Map<String, Object> buildAlertMapFromDecision(FleetAlertDecision d, String dow, double occPct,
                                                          double vsLyPct, int ly, String festName) {
        Map<String, Object> card = new LinkedHashMap<>();
        card.put("alertKey", d.getAlertKey());
        card.put("routeId", d.getRouteCode());
        card.put("routeLabel", d.getRouteLabel() != null ? d.getRouteLabel().replace("->", "➔") : (d.getOriginCity() + " ➔ " + d.getDestinationCity()));
        card.put("originCity", d.getOriginCity());
        card.put("destinationCity", d.getDestinationCity());
        card.put("date", d.getJourneyDate().toString());
        card.put("dayOfWeek", dow);
        card.put("alertType", d.getAlertType());
        card.put("priority", "ADD_BUS".equals(d.getAlertType()) ? "HIGH" : "LOW");
        card.put("suggestedBusDelta", d.getSuggestedBusDelta());
        card.put("suggestionTitle", "ADD_BUS".equals(d.getAlertType())
                ? ("Add " + Math.max(1, d.getSuggestedBusDelta()) + " Extra Bus")
                : "Reduce 1 Bus (Consolidate Low-Load Trip)");
        card.put("predictedPassengers", d.getPredictedPassengers());
        card.put("lastYearPassengers", ly);
        card.put("vsLastYearPct", vsLyPct);
        card.put("scheduledCapacity", d.getScheduledCapacity());
        card.put("predictedOccupancyPct", occPct);
        card.put("seatGap", d.getPredictedPassengers() - d.getScheduledCapacity());
        card.put("festivalName", festName);
        card.put("reasonText", d.getReasonText());
        card.put("status", d.getStatus());
        card.put("actionNote", d.getActionNote());
        card.put("deployedBusCode", d.getDeployedBusCode());
        card.put("assignedDriverName", d.getAssignedDriverName());
        card.put("decidedAt", d.getDecidedAt() != null ? d.getDecidedAt().toString() : null);
        return card;
    }

    @Transactional
    public Map<String, Object> applyDecision(Map<String, Object> payload) {
        String alertKey = String.valueOf(payload.get("alertKey"));
        String decisionStr = String.valueOf(payload.get("decision")).trim().toUpperCase(); // APPROVE | REJECT
        String routeCode = String.valueOf(payload.getOrDefault("routeId", ""));
        String originCity = String.valueOf(payload.getOrDefault("originCity", ""));
        String destinationCity = String.valueOf(payload.getOrDefault("destinationCity", ""));
        LocalDate journeyDate = LocalDate.parse(String.valueOf(payload.get("date")));
        String alertType = String.valueOf(payload.getOrDefault("alertType", "ADD_BUS"));
        int delta = payload.get("suggestedBusDelta") instanceof Number ? ((Number) payload.get("suggestedBusDelta")).intValue() : 1;
        int pred = payload.get("predictedPassengers") instanceof Number ? ((Number) payload.get("predictedPassengers")).intValue() : 0;
        int cap = payload.get("scheduledCapacity") instanceof Number ? ((Number) payload.get("scheduledCapacity")).intValue() : 200;
        String reasonText = String.valueOf(payload.getOrDefault("reasonText", ""));
        String note = payload.get("note") != null ? String.valueOf(payload.get("note")) : "";

        if (!"APPROVE".equals(decisionStr) && !"REJECT".equals(decisionStr)) {
            throw new IllegalArgumentException("Decision must be APPROVE or REJECT.");
        }

        FleetAlertDecision record = decisionRepository.findByAlertKey(alertKey).orElseGet(FleetAlertDecision::new);
        record.setAlertKey(alertKey);
        record.setRouteCode(routeCode);
        record.setRouteLabel(originCity + " -> " + destinationCity);
        record.setOriginCity(originCity);
        record.setDestinationCity(destinationCity);
        record.setJourneyDate(journeyDate);
        record.setAlertType(alertType);
        record.setSuggestedBusDelta(delta);
        record.setPredictedPassengers(pred);
        record.setScheduledCapacity(cap);
        record.setReasonText(reasonText);
        record.setDecidedBy("Admin");
        record.setDecidedAt(LocalDateTime.now());

        if ("REJECT".equals(decisionStr)) {
            record.setStatus("REJECTED");
            record.setActionNote(note.isBlank() ? "Rejected by Admin (keep existing fleet)" : note);
            FleetAlertDecision saved = decisionRepository.save(record);
            return Map.of("status", "REJECTED", "message", "Alert dismissed.", "decision", saved);
        }

        // APPROVE action
        if ("ADD_BUS".equalsIgnoreCase(alertType)) {
            Map<String, Object> avail = fleetService.getRouteAvailability(originCity, destinationCity, journeyDate, "21:30", "04:45");
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> reserveFree = (List<Map<String, Object>>) avail.getOrDefault("reserveBusesFree", Collections.emptyList());
            if (reserveFree.isEmpty()) {
                throw new IllegalArgumentException("No free reserve buses are available on " + journeyDate + " to add an extra trip.");
            }
            Long chosenBusId = Long.valueOf(String.valueOf(reserveFree.get(0).get("id")));
            String chosenBusCode = String.valueOf(reserveFree.get(0).get("busCode"));
            double routeFare = routeMasterRepository.findByRouteCode(routeCode)
                    .map(RouteMaster::getBaseFareInr)
                    .orElse(1100.0);

            fleetService.createExtraSchedule(chosenBusId, originCity, destinationCity, journeyDate, "21:30", "04:45", routeFare);
            record.setDeployedBusId(chosenBusId);
            record.setDeployedBusCode(chosenBusCode);

            // Auto-assign top free preferred-route driver if available
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> freeDrivers = (List<Map<String, Object>>) avail.getOrDefault("freeDriversRanked", Collections.emptyList());
            String msg;
            if (!freeDrivers.isEmpty()) {
                Long drvId = Long.valueOf(String.valueOf(freeDrivers.get(0).get("id")));
                String drvName = String.valueOf(freeDrivers.get(0).get("name"));
                fleetService.assignDriver(drvId, chosenBusId, journeyDate);
                record.setAssignedDriverId(drvId);
                record.setAssignedDriverName(drvName);
                msg = "Approved: Dispatched reserve bus " + chosenBusCode + " with driver " + drvName + " for " + journeyDate + ".";
            } else {
                msg = "Approved: Dispatched reserve bus " + chosenBusCode + " for " + journeyDate + " (assign driver manually — none free).";
            }
            record.setStatus("APPROVED");
            record.setActionNote(note.isBlank() ? msg : note);
            FleetAlertDecision saved = decisionRepository.save(record);
            return Map.of("status", "APPROVED", "message", msg, "decision", saved);
        } else {
            // APPROVE REDUCE_BUS -> safely cancel one 0-booked trip on that route & date
            List<TripSchedule> dayScheds = fleetService.getSchedules(journeyDate, originCity, destinationCity);
            TripSchedule candidate = null;
            for (TripSchedule ts : dayScheds) {
                if (!"CANCELLED".equalsIgnoreCase(ts.getScheduleStatus()) && (ts.getBookedSeats() == null || ts.getBookedSeats() == 0)) {
                    candidate = ts;
                    if (Boolean.TRUE.equals(ts.getIsExtraBus())) break; // cancel extra trip first if any
                }
            }
            if (candidate == null) {
                throw new IllegalArgumentException("All buses on " + originCity + " -> " + destinationCity + " for " + journeyDate + " already have passenger bookings or are cancelled.");
            }
            candidate.setScheduleStatus("CANCELLED");
            candidate.setAvailableSeats(0);
            tripScheduleRepository.save(candidate);

            // Free any driver duty assigned to this cancelled trip
            driverAssignmentRepository.findByBusIdAndJourneyDate(candidate.getBusId(), journeyDate)
                    .ifPresent(asg -> fleetService.removeAssignment(asg.getId()));

            String msg = "Approved: Held/cancelled underutilized trip " + (candidate.getBusCode() != null ? candidate.getBusCode() : candidate.getBusName()) + " for " + journeyDate + ".";
            record.setDeployedBusId(candidate.getBusId());
            record.setDeployedBusCode(candidate.getBusCode() != null ? candidate.getBusCode() : candidate.getBusName());
            record.setStatus("APPROVED");
            record.setActionNote(note.isBlank() ? msg : note);
            FleetAlertDecision saved = decisionRepository.save(record);
            return Map.of("status", "APPROVED", "message", msg, "decision", saved);
        }
    }
}
