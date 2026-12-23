package com.jagan.controller;

import com.jagan.entity.FrequencyOffer;
import com.jagan.service.FrequencyOfferService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class FrequencyOfferController {

    @Autowired
    private FrequencyOfferService frequencyOfferService;

    // Passenger endpoints
    @GetMapping("/offers/user/{userId}")
    public ResponseEntity<Map<String, Object>> getUserOffers(
            @PathVariable Long userId,
            @RequestParam(required = false) Double fare,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String destination) {
        return ResponseEntity.ok(frequencyOfferService.getUserOffers(userId, fare, source, destination));
    }

    @GetMapping("/offers/public")
    public ResponseEntity<Map<String, Object>> getPublicOffers(
            @RequestParam(required = false) Double fare,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String destination) {
        return ResponseEntity.ok(frequencyOfferService.getUserOffers(null, fare, source, destination));
    }

    @PostMapping("/offers/validate")
    public ResponseEntity<Map<String, Object>> validateOffer(@RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") instanceof Number ? ((Number) body.get("userId")).longValue() : null;
        String code = body.get("code") != null ? String.valueOf(body.get("code")) : "";
        Double fare = body.get("fare") instanceof Number ? ((Number) body.get("fare")).doubleValue() : null;
        String source = body.get("source") != null ? String.valueOf(body.get("source")) : null;
        String destination = body.get("destination") != null ? String.valueOf(body.get("destination")) : null;
        return ResponseEntity.ok(frequencyOfferService.validateOfferCode(userId, code, fare, source, destination));
    }

    // Admin endpoints
    @GetMapping("/admin/offers")
    public ResponseEntity<List<Map<String, Object>>> getAllAdminOffers() {
        return ResponseEntity.ok(frequencyOfferService.listAllAdminOffers());
    }

    @PostMapping("/admin/offers")
    public ResponseEntity<?> createOffer(@RequestBody FrequencyOffer payload) {
        try {
            return ResponseEntity.ok(frequencyOfferService.saveAdminOffer(null, payload));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PutMapping("/admin/offers/{id}")
    public ResponseEntity<?> updateOffer(@PathVariable Long id, @RequestBody FrequencyOffer payload) {
        try {
            return ResponseEntity.ok(frequencyOfferService.saveAdminOffer(id, payload));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PatchMapping("/admin/offers/{id}/toggle")
    public ResponseEntity<?> toggleOffer(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(frequencyOfferService.toggleOffer(id));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @DeleteMapping("/admin/offers/{id}")
    public ResponseEntity<?> deleteOffer(@PathVariable Long id) {
        try {
            frequencyOfferService.deleteOffer(id);
            return ResponseEntity.ok(Map.of("deleted", true));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }
}
