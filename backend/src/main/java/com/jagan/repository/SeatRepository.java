package com.jagan.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.jagan.entity.Seat;

public interface SeatRepository extends JpaRepository<Seat, Long> {

    List<Seat> findByBusId(Long busId);

}