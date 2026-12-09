package com.jagan.repository;

import com.jagan.entity.FleetAlertDecision;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FleetAlertDecisionRepository extends JpaRepository<FleetAlertDecision, Long> {
    Optional<FleetAlertDecision> findByAlertKey(String alertKey);
    List<FleetAlertDecision> findAllByOrderByDecidedAtDesc();
}
