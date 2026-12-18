package com.jagan;

import com.jagan.entity.Bus;
import com.jagan.service.PricingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class JagantravelsApplicationTests {

    @Autowired
    private PricingService pricingService;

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
        bus.setAvailableSeats(16); // 60% occupancy -> neutral load (no low-occupancy discount)

        com.jagan.dto.PricingContextDTO simCtx = new com.jagan.dto.PricingContextDTO();
        simCtx.setAdminSimulationStatus(true);

        System.out.println("--- DYNAMIC PRICING VERIFICATION TEST ---");

        // Monday
        double mondayFare = pricingService.calculateFare(bus, "2026-07-06", null, simCtx).finalFare;
        // Friday
        double fridayFare = pricingService.calculateFare(bus, "2026-07-03", null, simCtx).finalFare;
        // Saturday
        double saturdayFare = pricingService.calculateFare(bus, "2026-07-04", null, simCtx).finalFare;
        // Sunday
        double sundayFare = pricingService.calculateFare(bus, "2026-07-05", null, simCtx).finalFare;

        System.out.println("Monday Fare: " + mondayFare);
        System.out.println("Friday Fare: " + fridayFare);
        System.out.println("Saturday Fare: " + saturdayFare);
        System.out.println("Sunday Fare: " + sundayFare);

        assertTrue(fridayFare > mondayFare, "Friday Fare > Monday Fare failed");
        assertTrue(saturdayFare > fridayFare, "Saturday Fare > Friday Fare failed");
        assertTrue(sundayFare > saturdayFare, "Sunday Fare > Saturday Fare failed");
        assertEquals(1000.0, mondayFare, 0.01, "Monday Fare at neutral occupancy must be base fare unless festival applies");
    }
}
