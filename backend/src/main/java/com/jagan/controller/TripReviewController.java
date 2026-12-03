package com.jagan.controller;

import com.jagan.entity.TripReview;
import com.jagan.repository.TripReviewRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/reviews")
@CrossOrigin(origins = "*")
public class TripReviewController {

    @Autowired
    private TripReviewRepository reviewRepository;

    // Submit or update a review
    @PostMapping
    public ResponseEntity<?> submitReview(@RequestBody TripReview review) {
        if (review.getBookingId() == null || review.getBookingId().isBlank()) {
            return ResponseEntity.badRequest().body("bookingId is required");
        }
        if (review.getRating() < 1 || review.getRating() > 5) {
            return ResponseEntity.badRequest().body("Rating must be between 1 and 5");
        }

        // If a review already exists for this bookingId, update it
        Optional<TripReview> existing = reviewRepository.findByBookingId(review.getBookingId());
        if (existing.isPresent()) {
            TripReview r = existing.get();
            r.setRating(review.getRating());
            r.setComment(review.getComment());
            r.setPassengerName(review.getPassengerName());
            r.setPassengerMobile(review.getPassengerMobile());
            r.setPassengerEmail(review.getPassengerEmail());
            r.setFromCity(review.getFromCity());
            r.setToCity(review.getToCity());
            r.setBusName(review.getBusName());
            r.setJourneyDate(review.getJourneyDate());
            r.setUserId(review.getUserId());
            r.setBusId(review.getBusId());
            r.setSubmittedAt(LocalDateTime.now());
            return ResponseEntity.ok(reviewRepository.save(r));
        }

        review.setSubmittedAt(LocalDateTime.now());
        return ResponseEntity.ok(reviewRepository.save(review));
    }

    // Get all reviews for a specific user
    @GetMapping("/user/{userId}")
    public ResponseEntity<List<TripReview>> getUserReviews(@PathVariable Long userId) {
        return ResponseEntity.ok(reviewRepository.findByUserId(userId));
    }

    // Get review for a specific booking
    @GetMapping("/booking/{bookingId}")
    public ResponseEntity<?> getBookingReview(@PathVariable String bookingId) {
        Optional<TripReview> review = reviewRepository.findByBookingId(bookingId);
        if (review.isPresent()) {
            return ResponseEntity.ok(review.get());
        }
        return ResponseEntity.ok(Map.of("exists", false));
    }

    // Check if a review already exists for a booking
    @GetMapping("/exists/{bookingId}")
    public ResponseEntity<Boolean> reviewExists(@PathVariable String bookingId) {
        return ResponseEntity.ok(reviewRepository.existsByBookingId(bookingId));
    }

    // Get top 2 most recent reviews for the home page
    @GetMapping("/top")
    public ResponseEntity<List<TripReview>> getTopReviews() {
        return ResponseEntity.ok(reviewRepository.findTop2ByOrderBySubmittedAtDesc());
    }

    // Get all reviews (admin)
    @GetMapping("/all")
    public ResponseEntity<List<TripReview>> getAllReviews() {
        return ResponseEntity.ok(reviewRepository.findAll());
    }
}
