package com.jagan.repository;

import com.jagan.entity.BoardingPoint;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BoardingPointRepository extends JpaRepository<BoardingPoint, Long> {
    List<BoardingPoint> findByCityIgnoreCase(String city);
    List<BoardingPoint> findByCityContainingIgnoreCase(String query);
    List<BoardingPoint> findByBusId(Long busId);
}
