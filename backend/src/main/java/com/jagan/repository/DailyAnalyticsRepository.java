package com.jagan.repository;

import com.jagan.entity.DailyAnalytics;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DailyAnalyticsRepository extends JpaRepository<DailyAnalytics, Long> {
    Optional<DailyAnalytics> findByRouteAndDate(String route, LocalDate date);
    List<DailyAnalytics> findByDateBetween(LocalDate startDate, LocalDate endDate);
    List<DailyAnalytics> findByRoute(String route);
}
