package com.jagan.repository;

import com.jagan.entity.FrequencyOffer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FrequencyOfferRepository extends JpaRepository<FrequencyOffer, Long> {
    Optional<FrequencyOffer> findByOfferCodeIgnoreCase(String offerCode);
    List<FrequencyOffer> findByActiveTrueOrderByIdAsc();
    List<FrequencyOffer> findAllByOrderByIdAsc();
}
