package com.jagan;

import com.jagan.entity.Bus;
import com.jagan.service.DynamicPricingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class JagantravelsApplicationTests {

    @Autowired
    private DynamicPricingService dynamicPricingService;

    @Autowired
    private com.jagan.repository.BusRepository busRepository;

    @Autowired
    private com.jagan.service.BusService busService;

    @Test
    @org.springframework.transaction.annotation.Transactional
    void testSearchBusesV2ChennaiCoimbatore() {
        System.out.println("--- SEARCH BUSSES V2 CHENNAI -> COIMBATORE ---");
        com.jagan.controller.SearchRequest request = new com.jagan.controller.SearchRequest();
        request.setSourceCity("Chennai");
        request.setDestinationCity("Coimbatore");
        request.setTravelDate("2026-07-05");
        
        java.util.List<com.jagan.dto.BusSearchResponse> responses = busService.searchBusesV2(request);
        System.out.println("Responses returned: " + (responses != null ? responses.size() : 0));
        if (responses != null) {
            for (var resp : responses) {
                System.out.println("Returned Bus: " + resp.getBusName() + ", Final Fare: " + resp.getFinalFare());
            }
        }
    }

    @Test
    void contextLoads() {
    }

    @Test
    void testDynamicPricingDays() {
        Bus bus = new Bus();
        bus.setSource("Chennai");
        bus.setDestination("Bangalore");
        bus.setFare(1000.0);
        bus.setTotalSeats(40);
        bus.setAvailableSeats(40); // occupancy 0% -> occupancyPct = 0

        System.out.println("--- DYNAMIC PRICING VERIFICATION TEST ---");

        // Monday
        double mondayFare = dynamicPricingService.calculateDynamicFare(bus, "2026-07-06");
        // Friday
        double fridayFare = dynamicPricingService.calculateDynamicFare(bus, "2026-07-03");
        // Saturday
        double saturdayFare = dynamicPricingService.calculateDynamicFare(bus, "2026-07-04");
        // Sunday
        double sundayFare = dynamicPricingService.calculateDynamicFare(bus, "2026-07-05");

        System.out.println("Monday Fare (Expected: 1000): " + mondayFare);
        System.out.println("Friday Fare (Expected: 1100): " + fridayFare);
        System.out.println("Saturday Fare (Expected: 1130): " + saturdayFare);
        System.out.println("Sunday Fare (Expected: 1170): " + sundayFare);

        assertTrue(fridayFare > mondayFare, "Friday Fare > Monday Fare failed");
        assertTrue(saturdayFare > fridayFare, "Saturday Fare > Friday Fare failed");
        assertTrue(sundayFare > saturdayFare, "Sunday Fare > Saturday Fare failed");
        assertEquals(1000.0, mondayFare, 0.01, "Monday Fare must be base fare unless festival applies");
    }
}
