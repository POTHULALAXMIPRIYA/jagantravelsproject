package com.jagan.repository;

import com.jagan.entity.FestivalRouteImpact;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface FestivalRouteImpactRepository extends JpaRepository<FestivalRouteImpact, Long> {

    Optional<FestivalRouteImpact> findByFestivalNameAndFromCityAndToCity(
            String festivalName,
            String fromCity,
            String toCity
    );

}