package com.jagan.controller;

import com.jagan.entity.Driver;
import com.jagan.entity.DriverAssignment;
import com.jagan.entity.RouteMaster;
import com.jagan.entity.TripSchedule;
import com.jagan.service.FleetAlertService;
import com.jagan.service.FleetService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/fleet")
public class FleetController {

    @Autowired
    private FleetService fleetService;

    @Autowired
    private FleetAlertService fleetAlertService;

    @Autowired
    private com.jagan.service.MissedDemandService missedDemandService;

    @GetMapping("/routes")
    public List<RouteMaster> getRoutes() {
        return fleetService.getAllRoutes();
    }

    @GetMapping("/drivers")
    public List<Driver> getDrivers() {
        return fleetService.getAllDrivers();
    }

    @PostMapping("/drivers")
    public Driver createDriver(@RequestBody Driver driver) {
        return fleetService.saveDriver(driver);
    }

    @PutMapping("/drivers/{id}")
    public Driver updateDriver(@PathVariable Long id, @RequestBody Driver driver) {
        driver.setId(id);
        return fleetService.saveDriver(driver);
    }

    @DeleteMapping("/drivers/{id}")
    public ResponseEntity<Void> deleteDriver(@PathVariable Long id) {
        fleetService.deleteDriver(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/assignments")
    public List<DriverAssignment> getAssignments(@RequestParam(required = false) String date) {
        LocalDate parsed = (date != null && !date.isBlank()) ? LocalDate.parse(date) : null;
        return fleetService.getAssignments(parsed);
    }

    @PostMapping("/assignments")
    public ResponseEntity<?> assignDriver(@RequestBody Map<String, Object> payload) {
        try {
            Long driverId = Long.valueOf(String.valueOf(payload.get("driverId")));
            Long busId = Long.valueOf(String.valueOf(payload.get("busId")));
            LocalDate journeyDate = LocalDate.parse(String.valueOf(payload.get("date")));
            DriverAssignment created = fleetService.assignDriver(driverId, busId, journeyDate);
            return ResponseEntity.ok(created);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid assignment request: " + ex.getMessage()));
        }
    }

    @DeleteMapping("/assignments/{id}")
    public ResponseEntity<Void> removeAssignment(@PathVariable Long id) {
        fleetService.removeAssignment(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/schedules")
    public List<TripSchedule> getSchedules(
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String destination) {
        LocalDate parsed = (date != null && !date.isBlank()) ? LocalDate.parse(date) : LocalDate.now();
        return fleetService.getSchedules(parsed, source, destination);
    }

    @PostMapping("/schedules/extra")
    public ResponseEntity<?> addExtraSchedule(@RequestBody Map<String, Object> payload) {
        try {
            Long busId = Long.valueOf(String.valueOf(payload.get("busId")));
            String source = payload.get("source") != null ? String.valueOf(payload.get("source")) : null;
            String destination = payload.get("destination") != null ? String.valueOf(payload.get("destination")) : null;
            LocalDate journeyDate = LocalDate.parse(String.valueOf(payload.get("date")));
            String dep = payload.get("departureTime") != null ? String.valueOf(payload.get("departureTime")) : null;
            String arr = payload.get("arrivalTime") != null ? String.valueOf(payload.get("arrivalTime")) : null;
            Double fare = payload.get("fare") != null ? Double.valueOf(String.valueOf(payload.get("fare"))) : null;
            TripSchedule created = fleetService.createExtraSchedule(busId, source, destination, journeyDate, dep, arr, fare);
            return ResponseEntity.ok(created);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @GetMapping("/availability")
    public Map<String, Object> getRouteAvailability(
            @RequestParam String source,
            @RequestParam String destination,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String dep,
            @RequestParam(required = false) String arr) {
        LocalDate parsed = (date != null && !date.isBlank()) ? LocalDate.parse(date) : LocalDate.now();
        return fleetService.getRouteAvailability(source, destination, parsed, dep, arr);
    }

    @GetMapping("/alerts")
    public Map<String, Object> getFleetAlerts(
            @RequestParam(defaultValue = "ALL") String routeId,
            @RequestParam(defaultValue = "14") int days,
            @RequestParam(required = false) String startDate) {
        LocalDate parsed = (startDate != null && !startDate.isBlank()) ? LocalDate.parse(startDate) : null;
        return fleetAlertService.generateFleetAlerts(routeId, days, parsed);
    }

    @PostMapping("/alerts/decision")
    public ResponseEntity<?> submitAlertDecision(@RequestBody Map<String, Object> payload) {
        try {
            return ResponseEntity.ok(fleetAlertService.applyDecision(payload));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not apply alert decision: " + ex.getMessage()));
        }
    }

    @GetMapping("/missed-demand")
    public Map<String, Object> getMissedDemandReport(
            @RequestParam(defaultValue = "ALL") String routeId,
            @RequestParam(defaultValue = "14") int days,
            @RequestParam(required = false) String startDate,
            @RequestParam(defaultValue = "ALL") String mode) {
        LocalDate parsed = (startDate != null && !startDate.isBlank()) ? LocalDate.parse(startDate) : null;
        return missedDemandService.getMissedDemandReport(routeId, days, parsed, mode);
    }

    @PostMapping("/missed-demand/dispatch")
    public ResponseEntity<?> dispatchFromMissedDemand(@RequestBody Map<String, Object> payload) {
        try {
            return ResponseEntity.ok(missedDemandService.dispatchExtraBus(payload));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not dispatch extra bus: " + ex.getMessage()));
        }
    }

    @PostMapping("/missed-demand/simulate-poc")
    public ResponseEntity<?> simulatePocMissedDemand(@RequestParam(required = false) String startDate) {
        try {
            LocalDate parsed = (startDate != null && !startDate.isBlank()) ? LocalDate.parse(startDate) : null;
            return ResponseEntity.ok(missedDemandService.simulatePocSoldOutSearches(parsed));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not simulate demo searches: " + ex.getMessage()));
        }
    }

    @DeleteMapping("/missed-demand/demo")
    public Map<String, Object> clearDemoMissedDemand() {
        return missedDemandService.clearDemoSearches();
    }
}
