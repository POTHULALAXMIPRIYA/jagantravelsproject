package com.jagan.controller;

import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.Seat;
import com.jagan.repository.SeatRepository;

@RestController
@RequestMapping("/api/seats")
@CrossOrigin(origins = "*")
public class SeatController {

    @Autowired
    private SeatRepository repo;

    @GetMapping("/{busId}")
    public List<Seat> getSeatsByBusId(@PathVariable Long busId) {
        return repo.findByBusId(busId);
    }

    @PostMapping
    public Seat addSeat(@RequestBody Seat seat) {
        return repo.save(seat);
    }
}