package com.jagan.repository;

import com.jagan.entity.TripReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface TripReviewRepository extends JpaRepository<TripReview, Long> {

    List<TripReview> findByUserId(Long userId);

    Optional<TripReview> findByBookingId(String bookingId);

    boolean existsByBookingId(String bookingId);

    // Top 2 most recent reviews with a comment
    @Query(value = "SELECT * FROM trip_reviews WHERE comment IS NOT NULL AND comment != '' ORDER BY submitted_at DESC LIMIT 2", nativeQuery = true)
    List<TripReview> findTop2ByOrderBySubmittedAtDesc();
}
