package com.jagan.repository;

import com.jagan.entity.Bus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface BusRepository extends JpaRepository<Bus, Long> {

    @Query(value = """
            SELECT DISTINCT city
            FROM (
                SELECT source AS city FROM buses
                UNION
                SELECT destination AS city FROM buses
            ) cities
            ORDER BY city
            """, nativeQuery = true)
    List<String> findAllDistinctCities();

    List<Bus> findBySourceIgnoreCaseAndDestinationIgnoreCase(String source, String destination);

    java.util.Optional<Bus> findByBusCode(String busCode);

    List<Bus> findByFleetStatusIgnoreCase(String fleetStatus);
}