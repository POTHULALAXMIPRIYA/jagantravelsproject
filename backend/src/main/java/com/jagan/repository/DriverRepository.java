package com.jagan.repository;

import com.jagan.entity.Driver;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DriverRepository extends JpaRepository<Driver, Long> {
    Optional<Driver> findByDriverCode(String driverCode);
    List<Driver> findAllByOrderByDriverCodeAsc();
}
