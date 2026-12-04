package com.jagan.controller;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.Bus;
import com.jagan.repository.BusRepository;
import com.jagan.repository.DriverAssignmentRepository;
import com.jagan.repository.TripScheduleRepository;
import com.jagan.service.BusService;
import com.jagan.service.FleetService;

import com.jagan.dto.BusSearchResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/buses")
public class BusController {

    @Autowired
    private BusRepository repo;

    @Autowired
    private BusService busService;

    @Autowired
    private FleetService fleetService;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private DriverAssignmentRepository driverAssignmentRepository;

    @GetMapping
    public List<Bus> getAllBuses() {
        return repo.findAll();
    }

    @PostMapping
    public Bus addBus(@RequestBody Bus bus) {
        if (bus.getAvailableSeats() <= 0 && bus.getTotalSeats() > 0) {
            bus.setAvailableSeats(bus.getTotalSeats());
        }
        if (bus.getFleetStatus() == null || bus.getFleetStatus().isBlank()) {
            bus.setFleetStatus("ACTIVE");
        }
        if (bus.getHomeHub() == null || bus.getHomeHub().isBlank()) {
            bus.setHomeHub(bus.getSource());
        }
        Bus saved = repo.save(bus);
        fleetService.ensureSchedulesForBus(saved, 14, false);
        return saved;
    }

    @PutMapping("/{id}")
    public ResponseEntity<Bus> updateBus(@PathVariable Long id, @RequestBody Bus updated) {
        return repo.findById(id).map(existing -> {
            existing.setBusName(updated.getBusName());
            existing.setBusType(updated.getBusType());
            existing.setSource(updated.getSource());
            existing.setDestination(updated.getDestination());
            existing.setDepartureTime(updated.getDepartureTime());
            existing.setArrivalTime(updated.getArrivalTime());
            existing.setFare(updated.getFare());
            if (updated.getTotalSeats() > 0) {
                existing.setTotalSeats(updated.getTotalSeats());
            }
            if (updated.getAvailableSeats() >= 0) {
                existing.setAvailableSeats(updated.getAvailableSeats());
            }
            if (updated.getFleetStatus() != null && !updated.getFleetStatus().isBlank()) {
                existing.setFleetStatus(updated.getFleetStatus());
            }
            if (updated.getHomeHub() != null && !updated.getHomeHub().isBlank()) {
                existing.setHomeHub(updated.getHomeHub());
            }
            Bus saved = repo.save(existing);
            fleetService.ensureSchedulesForBus(saved, 14, false);
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> deleteBus(@PathVariable Long id) {
        if (!repo.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        driverAssignmentRepository.deleteByBusId(id);
        tripScheduleRepository.findByBusId(id).forEach(tripScheduleRepository::delete);
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/search")
    public List<BusSearchResponse> searchBuses(@RequestBody SearchRequest request) {
        System.out.println("SEARCH API HIT");
        System.out.println("Source: " + request.getSourceCity());
        System.out.println("Destination: " + request.getDestinationCity());
        System.out.println("Travel Date: " + request.getTravelDate());
        List<BusSearchResponse> responses = busService.searchBusesV2(request);
        for (BusSearchResponse resp : responses) {
            System.out.println(
                "Returning Bus: " +
                resp.getBusName() +
                " Fare=" +
                resp.getFinalFare()
            );
        }
        return responses;
    }
}