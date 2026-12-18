package com.jagan.service;

import com.jagan.dto.FestivalResponse;
import com.jagan.entity.FestivalCalendar;
import com.jagan.entity.FestivalRouteImpact;
import com.jagan.entity.RouteMaster;
import com.jagan.repository.FestivalCalendarRepository;
import com.jagan.repository.FestivalRouteImpactRepository;
import com.jagan.repository.RouteMasterRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

@Service
public class FestivalService {

    @Autowired
    private FestivalCalendarRepository festivalCalendarRepository;

    @Autowired
    private FestivalRouteImpactRepository festivalRouteImpactRepository;

    @Autowired(required = false)
    private RouteMasterRepository routeMasterRepository;

    public List<FestivalCalendar> getAllEvents() {
        return festivalCalendarRepository.findAllByOrderByFestivalDateAscIdAsc();
    }

    @Transactional
    public FestivalCalendar saveEvent(FestivalCalendar input) {
        if (input == null || input.getFestivalName() == null || input.getFestivalName().isBlank()) {
            throw new IllegalArgumentException("Event / festival name is required.");
        }
        if (input.getFestivalDate() == null) {
            throw new IllegalArgumentException("Start date is required.");
        }
        LocalDate endDate = input.getEndDate() != null ? input.getEndDate() : input.getFestivalDate();
        if (endDate.isBefore(input.getFestivalDate())) {
            throw new IllegalArgumentException("End date cannot be before start date.");
        }

        FestivalCalendar entity = input.getId() != null
                ? festivalCalendarRepository.findById(input.getId())
                    .orElseThrow(() -> new IllegalArgumentException("Festival event not found."))
                : new FestivalCalendar();

        entity.setFestivalName(input.getFestivalName().trim());
        entity.setFestivalDate(input.getFestivalDate());
        entity.setEndDate(endDate);

        String routeCode = input.getRouteCode() != null && !input.getRouteCode().isBlank()
                ? input.getRouteCode().trim().toUpperCase()
                : "ALL";
        entity.setRouteCode(routeCode);

        String festType = input.getFestivalType() != null && !input.getFestivalType().isBlank()
                ? input.getFestivalType().trim()
                : "Festival";
        entity.setFestivalType(festType);

        entity.setStateName(input.getStateName() != null && !input.getStateName().isBlank()
                ? input.getStateName().trim()
                : "AP/TN/KA");
        entity.setHolidayType(input.getHolidayType() != null && !input.getHolidayType().isBlank()
                ? input.getHolidayType().trim()
                : "Scheduled Event");

        int demandPct = input.getDemandIncreasePercentage() != null ? input.getDemandIncreasePercentage() : 20;
        demandPct = Math.max(-80, Math.min(200, demandPct));
        entity.setDemandIncreasePercentage(demandPct);

        int pricePct = input.getDynamicPricePercentage() != null ? input.getDynamicPricePercentage() : 15;
        pricePct = Math.max(-50, Math.min(100, pricePct));
        entity.setDynamicPricePercentage(pricePct);

        entity.setDescription(input.getDescription() != null ? input.getDescription().trim() : "");
        entity.setIsActive(input.getIsActive() != null ? input.getIsActive() : Boolean.TRUE);

        return festivalCalendarRepository.save(entity);
    }

    @Transactional
    public FestivalCalendar toggleActive(Long id) {
        FestivalCalendar entity = festivalCalendarRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Festival event not found."));
        boolean current = entity.getIsActive() == null || entity.getIsActive();
        entity.setIsActive(!current);
        return festivalCalendarRepository.save(entity);
    }

    @Transactional
    public void deleteEvent(Long id) {
        if (!festivalCalendarRepository.existsById(id)) {
            throw new IllegalArgumentException("Festival event not found.");
        }
        festivalCalendarRepository.deleteById(id);
    }

    private String resolveRouteCode(String fromCity, String toCity) {
        if (routeMasterRepository == null || fromCity == null || toCity == null) {
            return null;
        }
        List<RouteMaster> routes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        if (routes == null) return null;
        for (RouteMaster rm : routes) {
            if (FleetService.sameCity(rm.getOriginCity(), fromCity)
                    && FleetService.sameCity(rm.getDestinationCity(), toCity)) {
                return rm.getRouteCode();
            }
        }
        return null;
    }

    private boolean matchesRouteScope(FestivalCalendar fc, String matchedRouteCode) {
        String rc = fc.getRouteCode();
        if (rc == null || rc.isBlank() || "ALL".equalsIgnoreCase(rc.trim())) {
            return true;
        }
        return matchedRouteCode != null && rc.trim().equalsIgnoreCase(matchedRouteCode);
    }

    public FestivalResponse getFestivalDetails(String fromCity, String toCity, LocalDate travelDate) {
        FestivalResponse response = new FestivalResponse();
        response.setFestivalAvailable(false);
        if (travelDate == null) {
            return response;
        }

        String matchedRouteCode = resolveRouteCode(fromCity, toCity);
        List<FestivalCalendar> allEvents = festivalCalendarRepository.findAllByOrderByFestivalDateAscIdAsc();
        if (allEvents == null || allEvents.isEmpty()) {
            allEvents = festivalCalendarRepository.findByFestivalDate(travelDate);
        }

        FestivalCalendar matched = null;
        for (FestivalCalendar fc : allEvents) {
            if (Boolean.FALSE.equals(fc.getIsActive()) || fc.getFestivalDate() == null) {
                continue;
            }
            LocalDate start = fc.getFestivalDate();
            LocalDate end = fc.getEndDate() != null ? fc.getEndDate() : start;
            if (!travelDate.isBefore(start) && !travelDate.isAfter(end) && matchesRouteScope(fc, matchedRouteCode)) {
                // Prefer route-specific override over ALL when both overlap the same date
                if (matched == null || (fc.getRouteCode() != null && !"ALL".equalsIgnoreCase(fc.getRouteCode()))) {
                    matched = fc;
                }
            }
        }

        if (matched == null) {
            return response;
        }

        Optional<FestivalRouteImpact> impactOptional = festivalRouteImpactRepository
                .findByFestivalNameAndFromCityAndToCity(matched.getFestivalName(), fromCity, toCity);

        response.setFestivalAvailable(true);
        response.setFestivalName(matched.getFestivalName());
        response.setFestivalType(matched.getFestivalType());
        response.setHolidayType(matched.getHolidayType());
        response.setDescription(matched.getDescription());

        if (impactOptional.isEmpty()) {
            response.setExpectedDemandIncrease(matched.getDemandIncreasePercentage());
            response.setDynamicPricePercentage(matched.getDynamicPricePercentage());
            return response;
        }

        FestivalRouteImpact impact = impactOptional.get();
        response.setFromCity(impact.getFromCity());
        response.setToCity(impact.getToCity());
        response.setDestinationState(impact.getDestinationState());
        response.setPriority(impact.getPriority());
        response.setExpectedDemandIncrease(impact.getExpectedDemandIncrease());
        response.setDynamicPricePercentage(impact.getDynamicPricePercentage());
        response.setExtraBuses(impact.getExtraBuses());
        return response;
    }

    @Transactional
    public void seedDefaultFestivalsIfEmpty() {
        if (festivalCalendarRepository.count() > 0) {
            return;
        }

        List<FestivalCalendar> seed = List.of(
                makeSeed("Christmas", "Festival", "All India", LocalDate.of(2026, 12, 25), LocalDate.of(2026, 12, 25), "ALL", 35, 20, "High holiday year-end travel rush"),
                makeSeed("New Year Travel Rush", "Festival", "All India", LocalDate.of(2026, 12, 31), LocalDate.of(2027, 1, 1), "ALL", 30, 20, "Year-end & New Year holiday travel"),
                makeSeed("Sankranti / Pongal", "Festival", "AP/TN/KA", LocalDate.of(2027, 1, 14), LocalDate.of(2027, 1, 16), "ALL", 45, 25, "Major South India harvest festival rush"),
                makeSeed("Republic Day", "Festival", "All India", LocalDate.of(2027, 1, 26), LocalDate.of(2027, 1, 26), "ALL", 20, 12, "National holiday"),
                makeSeed("Maha Shivaratri", "Pilgrimage", "AP/TN/KA", LocalDate.of(2027, 3, 6), LocalDate.of(2027, 3, 6), "ALL", 25, 15, "Temple & pilgrimage peak travel"),
                makeSeed("Holi", "Festival", "All India", LocalDate.of(2027, 3, 22), LocalDate.of(2027, 3, 22), "ALL", 25, 15, "Spring festival travel"),
                makeSeed("Ugadi / Gudi Padwa", "Festival", "AP/KA", LocalDate.of(2027, 4, 7), LocalDate.of(2027, 4, 7), "ALL", 30, 18, "Telugu & Kannada New Year rush"),
                makeSeed("Independence Day", "Festival", "All India", LocalDate.of(2027, 8, 15), LocalDate.of(2027, 8, 15), "ALL", 30, 18, "National holiday weekend rush"),
                makeSeed("Vinayaka Chavithi", "Festival", "AP/TN/KA", LocalDate.of(2027, 9, 4), LocalDate.of(2027, 9, 5), "ALL", 35, 20, "Ganesh festival homecoming rush"),
                makeSeed("Dussehra / Vijayadashami", "Festival", "All India", LocalDate.of(2027, 10, 9), LocalDate.of(2027, 10, 11), "ALL", 40, 22, "Festival holiday & school break"),
                makeSeed("Diwali (Deepavali)", "Festival", "All India", LocalDate.of(2027, 10, 28), LocalDate.of(2027, 10, 30), "ALL", 45, 25, "Peak festival bookings across all routes"),
                makeSeed("Christmas", "Festival", "All India", LocalDate.of(2027, 12, 25), LocalDate.of(2027, 12, 25), "ALL", 35, 20, "Year-end holiday rush")
        );

        festivalCalendarRepository.saveAll(seed);
        System.out.println("✓ Seeded " + seed.size() + " upcoming festivals into festival_calendar");
    }

    private FestivalCalendar makeSeed(String name, String type, String state, LocalDate start, LocalDate end,
                                      String routeCode, int demandPct, int pricePct, String desc) {
        FestivalCalendar fc = new FestivalCalendar();
        fc.setFestivalName(name);
        fc.setFestivalType(type);
        fc.setHolidayType("Public Holiday");
        fc.setStateName(state);
        fc.setFestivalDate(start);
        fc.setEndDate(end);
        fc.setRouteCode(routeCode);
        fc.setDemandIncreasePercentage(demandPct);
        fc.setDynamicPricePercentage(pricePct);
        fc.setDescription(desc);
        fc.setIsActive(Boolean.TRUE);
        return fc;
    }
}
