package com.jagan.repository;

import com.jagan.entity.RouteMaster;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RouteMasterRepository extends JpaRepository<RouteMaster, Long> {
    Optional<RouteMaster> findByRouteCode(String routeCode);
    Optional<RouteMaster> findByOriginCityIgnoreCaseAndDestinationCityIgnoreCase(String originCity, String destinationCity);
    List<RouteMaster> findByActiveTrueOrderByRouteCodeAsc();
}
