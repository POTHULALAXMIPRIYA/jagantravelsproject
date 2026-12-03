package com.jagan.controller;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.Bus;
import com.jagan.repository.BusRepository;
import com.jagan.service.BusService;

import com.jagan.dto.BusSearchResponse;

@RestController
@RequestMapping("/api/buses")
@CrossOrigin(origins = "*")
public class BusController {

    @Autowired
    private BusRepository repo;

    @Autowired
    private BusService busService;

    @GetMapping
    public List<Bus> getAllBuses() {
        return repo.findAll();
    }

    @PostMapping
    public Bus addBus(@RequestBody Bus bus) {
        return repo.save(bus);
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