package com.jagan.service;

import com.jagan.dto.FestivalResponse;
import com.jagan.entity.FestivalCalendar;
import com.jagan.entity.FestivalRouteImpact;
import com.jagan.repository.FestivalCalendarRepository;
import com.jagan.repository.FestivalRouteImpactRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.Optional;

@Service
public class FestivalService {

    @Autowired
    private FestivalCalendarRepository festivalCalendarRepository;

    @Autowired
    private FestivalRouteImpactRepository festivalRouteImpactRepository;

    public FestivalResponse getFestivalDetails(String fromCity,
                                               String toCity,
                                               LocalDate travelDate) {

        FestivalResponse response = new FestivalResponse();

        response.setFestivalAvailable(false);

        java.util.List<FestivalCalendar> festivals =
                festivalCalendarRepository.findByFestivalDate(travelDate);

        if (festivals.isEmpty()) {
            return response;
        }

        FestivalCalendar festival = festivals.get(0);

        Optional<FestivalRouteImpact> impactOptional =
                festivalRouteImpactRepository
                        .findByFestivalNameAndFromCityAndToCity(
                                festival.getFestivalName(),
                                fromCity,
                                toCity
                        );

        if (impactOptional.isEmpty()) {

            response.setFestivalAvailable(true);
            response.setFestivalName(festival.getFestivalName());
            response.setFestivalType(festival.getFestivalType());
            response.setHolidayType(festival.getHolidayType());
            response.setDescription(festival.getDescription());

            response.setExpectedDemandIncrease(
                    festival.getDemandIncreasePercentage());

            response.setDynamicPricePercentage(
                    festival.getDynamicPricePercentage());

            return response;
        }

        FestivalRouteImpact impact = impactOptional.get();

        response.setFestivalAvailable(true);

        response.setFestivalName(festival.getFestivalName());

        response.setFestivalType(festival.getFestivalType());

        response.setHolidayType(festival.getHolidayType());

        response.setDescription(festival.getDescription());

        response.setFromCity(impact.getFromCity());

        response.setToCity(impact.getToCity());

        response.setDestinationState(impact.getDestinationState());

        response.setPriority(impact.getPriority());

        response.setExpectedDemandIncrease(
                impact.getExpectedDemandIncrease());

        response.setDynamicPricePercentage(
                impact.getDynamicPricePercentage());

        response.setExtraBuses(
                impact.getExtraBuses());

        return response;

    }

}