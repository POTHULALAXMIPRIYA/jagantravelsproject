package com.jagan.controller;

import com.jagan.entity.FestivalCalendar;
import com.jagan.service.FestivalService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/festivals")
@CrossOrigin(origins = "*")
public class FestivalController {

    @Autowired
    private FestivalService festivalService;

    @GetMapping
    public List<FestivalCalendar> listEvents() {
        return festivalService.getAllEvents();
    }

    @PostMapping
    public ResponseEntity<?> createEvent(@RequestBody FestivalCalendar event) {
        try {
            event.setId(null);
            return ResponseEntity.ok(festivalService.saveEvent(event));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not save event: " + ex.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateEvent(@PathVariable Long id, @RequestBody FestivalCalendar event) {
        try {
            event.setId(id);
            return ResponseEntity.ok(festivalService.saveEvent(event));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("message", "Could not update event: " + ex.getMessage()));
        }
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<?> toggleEvent(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(festivalService.toggleActive(id));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteEvent(@PathVariable Long id) {
        try {
            festivalService.deleteEvent(id);
            return ResponseEntity.ok(Map.of("status", "DELETED", "id", id));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }
}
