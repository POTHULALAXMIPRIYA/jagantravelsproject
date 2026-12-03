package com.jagan.repository;

import com.jagan.entity.DroppingPoint;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DroppingPointRepository extends JpaRepository<DroppingPoint, Long> {
    List<DroppingPoint> findByCityIgnoreCase(String city);
    List<DroppingPoint> findByCityContainingIgnoreCase(String query);
    List<DroppingPoint> findByBusId(Long busId);
}
