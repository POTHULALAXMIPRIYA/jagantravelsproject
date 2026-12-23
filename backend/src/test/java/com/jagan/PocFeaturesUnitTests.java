package com.jagan;

import com.jagan.controller.DynamicPricingController;
import com.jagan.controller.MlForecastController;
import com.jagan.dto.PricingContextDTO;
import com.jagan.entity.*;
import com.jagan.repository.*;
import com.jagan.service.FestivalService;
import com.jagan.service.FleetAlertService;
import com.jagan.service.FleetService;
import com.jagan.service.FrequencyOfferService;
import com.jagan.service.MissedDemandService;
import com.jagan.service.PredictionEngine;
import com.jagan.service.PriceLockService;
import com.jagan.service.PricingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PocFeaturesUnitTests {

    @Mock private RouteMasterRepository routeMasterRepository;
    @Mock private BusRepository busRepository;
    @Mock private DriverRepository driverRepository;
    @Mock private TripScheduleRepository tripScheduleRepository;
    @Mock private DriverAssignmentRepository driverAssignmentRepository;
    @Mock private BookingRepository bookingRepository;
    @Mock private FestivalCalendarRepository festivalCalendarRepository;
    @Mock private com.jagan.repository.FestivalRouteImpactRepository festivalRouteImpactRepository;
    @Mock private BookingIntentRepository bookingIntentRepository;
    @Mock private FailedBookingRepository failedBookingRepository;
    @Mock private PricingRuleConfigRepository pricingRuleConfigRepository;
    @Mock private PricingHistoryLogRepository pricingHistoryLogRepository;
    @Mock private ManualPriceLockRepository manualPriceLockRepository;
    @Mock private PredictionEngine predictionEngine;
    @Mock private FleetAlertDecisionRepository decisionRepository;
    @Mock private FrequencyOfferRepository frequencyOfferRepository;
    @Mock private UserRepository userRepository;

    @InjectMocks
    private FleetService fleetService;

    @InjectMocks
    private MlForecastController mlForecastController;

    private FleetAlertService fleetAlertService;
    private FestivalService festivalService;
    private MissedDemandService missedDemandService;
    private PricingService pricingService;
    private PriceLockService priceLockService;
    private DynamicPricingController dynamicPricingController;
    private FrequencyOfferService frequencyOfferService;

    @BeforeEach
    void setUp() {
        fleetAlertService = new FleetAlertService();
        ReflectionTestUtils.setField(fleetAlertService, "mlForecastController", mlForecastController);
        ReflectionTestUtils.setField(fleetAlertService, "fleetService", fleetService);
        ReflectionTestUtils.setField(fleetAlertService, "decisionRepository", decisionRepository);
        ReflectionTestUtils.setField(fleetAlertService, "busRepository", busRepository);
        ReflectionTestUtils.setField(fleetAlertService, "routeMasterRepository", routeMasterRepository);
        ReflectionTestUtils.setField(fleetAlertService, "tripScheduleRepository", tripScheduleRepository);
        ReflectionTestUtils.setField(fleetAlertService, "driverAssignmentRepository", driverAssignmentRepository);
        ReflectionTestUtils.setField(mlForecastController, "mlServiceUrl", "http://127.0.0.1:19999");

        festivalService = new FestivalService();
        ReflectionTestUtils.setField(festivalService, "festivalCalendarRepository", festivalCalendarRepository);
        ReflectionTestUtils.setField(festivalService, "festivalRouteImpactRepository", festivalRouteImpactRepository);
        ReflectionTestUtils.setField(festivalService, "routeMasterRepository", routeMasterRepository);

        missedDemandService = new MissedDemandService();
        ReflectionTestUtils.setField(missedDemandService, "bookingIntentRepository", bookingIntentRepository);
        ReflectionTestUtils.setField(missedDemandService, "failedBookingRepository", failedBookingRepository);
        ReflectionTestUtils.setField(missedDemandService, "tripScheduleRepository", tripScheduleRepository);
        ReflectionTestUtils.setField(missedDemandService, "routeMasterRepository", routeMasterRepository);
        ReflectionTestUtils.setField(missedDemandService, "fleetService", fleetService);

        pricingService = new PricingService();
        ReflectionTestUtils.setField(pricingService, "festivalService", festivalService);
        ReflectionTestUtils.setField(pricingService, "pricingRuleConfigRepository", pricingRuleConfigRepository);
        ReflectionTestUtils.setField(pricingService, "pricingHistoryLogRepository", pricingHistoryLogRepository);
        ReflectionTestUtils.setField(pricingService, "routeMasterRepository", routeMasterRepository);
        ReflectionTestUtils.setField(pricingService, "manualPriceLockRepository", manualPriceLockRepository);

        priceLockService = new PriceLockService();
        ReflectionTestUtils.setField(priceLockService, "manualPriceLockRepository", manualPriceLockRepository);
        ReflectionTestUtils.setField(priceLockService, "pricingHistoryLogRepository", pricingHistoryLogRepository);
        ReflectionTestUtils.setField(priceLockService, "busRepository", busRepository);
        ReflectionTestUtils.setField(priceLockService, "tripScheduleRepository", tripScheduleRepository);
        ReflectionTestUtils.setField(priceLockService, "routeMasterRepository", routeMasterRepository);

        dynamicPricingController = new DynamicPricingController();
        ReflectionTestUtils.setField(dynamicPricingController, "pricingService", pricingService);
        ReflectionTestUtils.setField(dynamicPricingController, "routeMasterRepository", routeMasterRepository);
        ReflectionTestUtils.setField(dynamicPricingController, "priceLockService", priceLockService);

        frequencyOfferService = new FrequencyOfferService();
        ReflectionTestUtils.setField(frequencyOfferService, "offerRepository", frequencyOfferRepository);
        ReflectionTestUtils.setField(frequencyOfferService, "bookingRepository", bookingRepository);
        ReflectionTestUtils.setField(frequencyOfferService, "userRepository", userRepository);
        ReflectionTestUtils.setField(frequencyOfferService, "routeMasterRepository", routeMasterRepository);
    }

    // ---------- Feature 7: FleetService tests ----------

    @Test
    void testCityNormalizationAndOvernightScheduleOverlap() {
        assertTrue(FleetService.sameCity("Bangalore", "Bengaluru"));
        assertTrue(FleetService.timesOverlap("22:00", "05:30", "23:30", "06:00"));
        assertFalse(FleetService.timesOverlap("06:00", "13:00", "22:00", "05:30"));
    }

    @Test
    void testDriverPreferredRouteMatchingReverseAndUnicode() {
        Driver drv = new Driver();
        drv.setPreferredRoutes("Bangalore → Chennai, Chennai -> Madurai");
        assertTrue(fleetService.driverPrefersRoute(drv, "Bengaluru", "Chennai"));
        assertTrue(fleetService.driverPrefersRoute(drv, "Chennai", "Bengaluru"));
        assertFalse(fleetService.driverPrefersRoute(drv, "Bengaluru", "Vijayawada"));
    }

    @Test
    void testGetRouteAvailabilityRanksPreferredDriversAndFreeReserveBuses() {
        LocalDate date = LocalDate.of(2026, 12, 18);

        Driver prefFree = new Driver();
        prefFree.setId(1L);
        prefFree.setDriverCode("D-001");
        prefFree.setName("Preferred Driver");
        prefFree.setHomeHub("Bengaluru");
        prefFree.setPreferredRoutes("Bengaluru -> Chennai");
        prefFree.setExperienceYears(8);
        prefFree.setStatus("Available");

        Driver otherFree = new Driver();
        otherFree.setId(2L);
        otherFree.setDriverCode("D-002");
        otherFree.setName("Other Driver");
        otherFree.setHomeHub("Chennai");
        otherFree.setPreferredRoutes("Chennai -> Madurai");
        otherFree.setExperienceYears(12);
        otherFree.setStatus("Available");

        Driver busyDriver = new Driver();
        busyDriver.setId(3L);
        busyDriver.setDriverCode("D-003");
        busyDriver.setName("Busy Driver");
        busyDriver.setStatus("On Duty");

        Driver leaveDriver = new Driver();
        leaveDriver.setId(4L);
        leaveDriver.setDriverCode("D-004");
        leaveDriver.setName("Leave Driver");
        leaveDriver.setStatus("Leave");

        DriverAssignment conflict = new DriverAssignment();
        conflict.setDriverId(3L);
        conflict.setBusId(10L);
        conflict.setBusName("Jagan Express");
        conflict.setRoute("Bengaluru -> Chennai");
        conflict.setDepartureTime("22:00");
        conflict.setArrivalTime("05:30");
        conflict.setAssignmentStatus("ASSIGNED");

        Bus reserveFree = new Bus();
        reserveFree.setId(99L);
        reserveFree.setBusCode("RES-01");
        reserveFree.setBusName("Jagan Reserve");
        reserveFree.setHomeHub("Bengaluru");
        reserveFree.setFleetStatus("RESERVE");
        reserveFree.setTotalSeats(40);

        when(driverRepository.findAllByOrderByDriverCodeAsc()).thenReturn(List.of(otherFree, prefFree, busyDriver, leaveDriver));
        when(driverAssignmentRepository.findByJourneyDateOrderByJourneyDateAscDepartureTimeAsc(date)).thenReturn(List.of(conflict));
        when(tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(date)).thenReturn(Collections.emptyList());
        when(busRepository.findAll()).thenReturn(List.of(reserveFree));

        Map<String, Object> avail = fleetService.getRouteAvailability("Bengaluru", "Chennai", date, "21:30", "04:45");

        assertEquals(2, avail.get("driversFreeCount"));
        assertEquals(1L, avail.get("driversFreePreferredCount"));
        assertEquals(1, avail.get("driversOccupiedCount"));
        assertEquals(1, avail.get("driversOnLeaveCount"));
        assertEquals(1, avail.get("reserveBusesFreeCount"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> ranked = (List<Map<String, Object>>) avail.get("freeDriversRanked");
        assertEquals("Preferred Driver", ranked.get(0).get("name"));
    }

    @Test
    void testAssignDriverRejectsOverlappingDutyAndLeaveStatus() {
        LocalDate date = LocalDate.of(2026, 12, 18);

        Driver drv = new Driver();
        drv.setId(5L);
        drv.setName("Karthik");
        drv.setStatus("Available");

        Bus bus = new Bus();
        bus.setId(20L);
        bus.setBusName("Jagan Sleeper");
        bus.setSource("Bengaluru");
        bus.setDestination("Chennai");
        bus.setDepartureTime("22:00");
        bus.setArrivalTime("05:30");
        bus.setTotalSeats(40);
        bus.setAvailableSeats(40);
        bus.setFare(1100.0);

        TripSchedule ts = new TripSchedule();
        ts.setId(200L);

        DriverAssignment existingDuty = new DriverAssignment();
        existingDuty.setBusId(19L);
        existingDuty.setBusName("Earlier Bus");
        existingDuty.setRoute("Bengaluru -> Vijayawada");
        existingDuty.setDepartureTime("21:00");
        existingDuty.setArrivalTime("06:00");
        existingDuty.setAssignmentStatus("ASSIGNED");

        when(driverRepository.findById(5L)).thenReturn(Optional.of(drv));
        when(busRepository.findById(20L)).thenReturn(Optional.of(bus));
        when(tripScheduleRepository.findByBusIdAndJourneyDate(20L, date)).thenReturn(Optional.of(ts));
        when(driverAssignmentRepository.findByDriverIdAndJourneyDate(5L, date)).thenReturn(List.of(existingDuty));

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> fleetService.assignDriver(5L, 20L, date));
        assertTrue(ex.getMessage().contains("Conflict:"));

        Driver onLeave = new Driver();
        onLeave.setId(6L);
        onLeave.setName("Suresh");
        onLeave.setStatus("Leave");
        when(driverRepository.findById(6L)).thenReturn(Optional.of(onLeave));
        assertThrows(IllegalArgumentException.class, () -> fleetService.assignDriver(6L, 20L, date));
    }

    // ---------- Feature 1: MlForecastController fallback tests ----------

    @Test
    void testMlControllerJavaFallbackForecastIncludesFestivalAndBusGap() {
        RouteMaster rm = new RouteMaster();
        rm.setRouteCode("R1");
        rm.setOriginCity("Bengaluru");
        rm.setDestinationCity("Chennai");
        rm.setSeatsPerBus(40);
        rm.setBaselineBuses(5);

        FestivalCalendar pongal = new FestivalCalendar();
        pongal.setFestivalName("Pongal");
        pongal.setFestivalDate(LocalDate.of(2027, 1, 14));

        when(routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()).thenReturn(List.of(rm));
        when(festivalCalendarRepository.findAll()).thenReturn(List.of(pongal));
        when(predictionEngine.predictDemand("Bengaluru", "Chennai", LocalDate.of(2027, 1, 14))).thenReturn(260);
        when(predictionEngine.predictDemand("Bengaluru", "Chennai", LocalDate.of(2027, 1, 15))).thenReturn(220);
        when(tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(any()))
                .thenReturn(Collections.emptyList());

        ResponseEntity<Map<String, Object>> resp = mlForecastController.getForecast("R1", 2, "2027-01-14");
        assertEquals(200, resp.getStatusCode().value());
        Map<String, Object> body = resp.getBody();
        assertNotNull(body);
        assertEquals("JAVA_FALLBACK", body.get("source"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> forecasts = (List<Map<String, Object>>) body.get("forecasts");
        assertEquals(2, forecasts.size());
        assertEquals("Pongal", forecasts.get(0).get("festivalName"));
        assertEquals(7, forecasts.get(0).get("busesNeeded")); // ceil(260/40) = 7
        assertEquals(2, forecasts.get(0).get("busGap"));       // 7 - 5 = 2
    }

    @Test
    void testMlControllerBenchmarkOfflineFallback() {
        ResponseEntity<Map<String, Object>> resp = mlForecastController.getBenchmark();
        assertEquals(200, resp.getStatusCode().value());
        assertEquals("OFFLINE", resp.getBody().get("source"));
        assertEquals("lightgbm", resp.getBody().get("winner"));
    }

    // ---------- Feature 2: FleetAlertService tests ----------

    @Test
    void testGenerateAlertsDetectsAddAndReduceTriggersAndApplyDecisionWorks() {
        MlForecastController mockController = mock(MlForecastController.class);
        FleetService mockFleetService = mock(FleetService.class);
        ReflectionTestUtils.setField(fleetAlertService, "mlForecastController", mockController);
        ReflectionTestUtils.setField(fleetAlertService, "fleetService", mockFleetService);

        Map<String, Object> addRow = new HashMap<>();
        addRow.put("routeId", "R1");
        addRow.put("routeLabel", "Bengaluru -> Chennai");
        addRow.put("originCity", "Bengaluru");
        addRow.put("destinationCity", "Chennai");
        addRow.put("date", "2026-12-20");
        addRow.put("dayOfWeek", "Sun");
        addRow.put("predictedPassengers", 250);
        addRow.put("lastYearPassengers", 210);
        addRow.put("vsLastYearPct", 19.0);
        addRow.put("capacitySeats", 200);
        addRow.put("scheduledBuses", 5);
        addRow.put("seatsPerBus", 40);
        addRow.put("bookedSoFar", 95);

        Map<String, Object> reduceRow = new HashMap<>();
        reduceRow.put("routeId", "R3");
        reduceRow.put("routeLabel", "Bengaluru -> Vijayawada");
        reduceRow.put("originCity", "Bengaluru");
        reduceRow.put("destinationCity", "Vijayawada");
        reduceRow.put("date", "2026-12-21");
        reduceRow.put("dayOfWeek", "Mon");
        reduceRow.put("predictedPassengers", 70); // 43.8% of 160 seats -> <60% & 90 spare seats (>=48)
        reduceRow.put("lastYearPassengers", 85);
        reduceRow.put("vsLastYearPct", -17.6);
        reduceRow.put("capacitySeats", 160);
        reduceRow.put("scheduledBuses", 4);
        reduceRow.put("seatsPerBus", 40);
        reduceRow.put("bookedSoFar", 10);

        Map<String, Object> smallGapRow = new HashMap<>();
        smallGapRow.put("routeId", "R1");
        smallGapRow.put("routeLabel", "Bengaluru -> Chennai");
        smallGapRow.put("originCity", "Bengaluru");
        smallGapRow.put("destinationCity", "Chennai");
        smallGapRow.put("date", "2026-12-13");
        smallGapRow.put("dayOfWeek", "Sun");
        smallGapRow.put("predictedPassengers", 212); // 12 seats short (<16), busGap=1 -> should still alert
        smallGapRow.put("lastYearPassengers", 205);
        smallGapRow.put("vsLastYearPct", 3.4);
        smallGapRow.put("capacitySeats", 200);
        smallGapRow.put("scheduledBuses", 5);
        smallGapRow.put("seatsPerBus", 40);
        smallGapRow.put("busGap", 1);
        smallGapRow.put("bookedSoFar", 60);

        when(mockController.getForecast("ALL", 7, "2026-12-20"))
                .thenReturn(ResponseEntity.ok(Map.of("source", "PYTHON_ML", "forecasts", List.of(addRow, reduceRow, smallGapRow))));
        when(decisionRepository.findAll()).thenReturn(Collections.emptyList());
        when(mockFleetService.getRouteAvailability(any(), any(), any(), any(), any())).thenReturn(Map.of(
                "reserveBusesFreeCount", 2,
                "driversFreePreferredCount", 1,
                "driversFreeCount", 3,
                "freeDriversRanked", List.of(Map.of("id", 11L, "name", "Arjun", "matchesPreferredRoute", true)),
                "reserveBusesFree", List.of(Map.of("id", 91L, "busCode", "RES-01"))
        ));

        Map<String, Object> generated = fleetAlertService.generateFleetAlerts("ALL", 7, LocalDate.of(2026, 12, 20));
        assertEquals(3, generated.get("totalAlerts"));
        assertEquals(3, generated.get("pendingCount"));
        assertEquals(2, generated.get("addBusAlertsCount"));
        assertEquals(1, generated.get("reduceBusAlertsCount"));

        // Approve ADD_BUS alert
        RouteMaster rm = new RouteMaster();
        rm.setBaseFareInr(1250.0);
        when(decisionRepository.findByAlertKey("R1_2026-12-20_ADD_BUS")).thenReturn(Optional.empty());
        when(routeMasterRepository.findByRouteCode("R1")).thenReturn(Optional.of(rm));
        when(decisionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> approveResp = fleetAlertService.applyDecision(Map.of(
                "alertKey", "R1_2026-12-20_ADD_BUS",
                "decision", "APPROVE",
                "routeId", "R1",
                "originCity", "Bengaluru",
                "destinationCity", "Chennai",
                "date", "2026-12-20",
                "alertType", "ADD_BUS",
                "suggestedBusDelta", 2,
                "predictedPassengers", 250,
                "scheduledCapacity", 200
        ));

        assertEquals("APPROVED", approveResp.get("status"));
        verify(mockFleetService).createExtraSchedule(91L, "Bengaluru", "Chennai", LocalDate.of(2026, 12, 20), "21:30", "04:45", 1250.0);
        verify(mockFleetService).assignDriver(11L, 91L, LocalDate.of(2026, 12, 20));

        // Reject REDUCE_BUS alert
        when(decisionRepository.findByAlertKey("R3_2026-12-21_REDUCE_BUS")).thenReturn(Optional.empty());
        Map<String, Object> rejectResp = fleetAlertService.applyDecision(Map.of(
                "alertKey", "R3_2026-12-21_REDUCE_BUS",
                "decision", "REJECT",
                "routeId", "R3",
                "originCity", "Bengaluru",
                "destinationCity", "Vijayawada",
                "date", "2026-12-21",
                "alertType", "REDUCE_BUS"
        ));
        assertEquals("REJECTED", rejectResp.get("status"));
    }

    @Test
    void testApproveReduceBusFailsWhenAllBusesHaveBookings() {
        FleetService mockFleetService = mock(FleetService.class);
        ReflectionTestUtils.setField(fleetAlertService, "fleetService", mockFleetService);

        TripSchedule bookedTrip = new TripSchedule();
        bookedTrip.setBusId(1L);
        bookedTrip.setScheduleStatus("SCHEDULED");
        bookedTrip.setBookedSeats(12);

        when(decisionRepository.findByAlertKey("R3_2026-12-21_REDUCE_BUS")).thenReturn(Optional.empty());
        when(mockFleetService.getSchedules(LocalDate.of(2026, 12, 21), "Bengaluru", "Vijayawada"))
                .thenReturn(List.of(bookedTrip));

        assertThrows(IllegalArgumentException.class, () -> fleetAlertService.applyDecision(Map.of(
                "alertKey", "R3_2026-12-21_REDUCE_BUS",
                "decision", "APPROVE",
                "routeId", "R3",
                "originCity", "Bengaluru",
                "destinationCity", "Vijayawada",
                "date", "2026-12-21",
                "alertType", "REDUCE_BUS"
        )));
    }

    // ---------- Feature 3: Festival & Event Calendar Editor tests ----------

    @Test
    void testFestivalSaveValidatesDatesAndMatchesMultiDayRouteScopedEvents() {
        FestivalCalendar invalid = new FestivalCalendar();
        invalid.setFestivalName("Bad Range");
        invalid.setFestivalDate(LocalDate.of(2027, 7, 20));
        invalid.setEndDate(LocalDate.of(2027, 7, 10));
        assertThrows(IllegalArgumentException.class, () -> festivalService.saveEvent(invalid));

        FestivalCalendar pushkaralu = new FestivalCalendar();
        pushkaralu.setFestivalName("Godavari Pushkaralu");
        pushkaralu.setFestivalType("Pilgrimage");
        pushkaralu.setFestivalDate(LocalDate.of(2027, 7, 10));
        pushkaralu.setEndDate(LocalDate.of(2027, 7, 20));
        pushkaralu.setRouteCode("R3");
        pushkaralu.setDemandIncreasePercentage(40);
        pushkaralu.setDynamicPricePercentage(20);
        when(festivalCalendarRepository.save(any())).thenAnswer(inv -> {
            FestivalCalendar f = inv.getArgument(0);
            f.setId(77L);
            return f;
        });

        FestivalCalendar saved = festivalService.saveEvent(pushkaralu);
        assertEquals(77L, saved.getId());
        assertEquals("R3", saved.getRouteCode());
        assertTrue(Boolean.TRUE.equals(saved.getIsActive()));

        RouteMaster r1 = new RouteMaster();
        r1.setRouteCode("R1");
        r1.setOriginCity("Bengaluru");
        r1.setDestinationCity("Chennai");

        RouteMaster r3 = new RouteMaster();
        r3.setRouteCode("R3");
        r3.setOriginCity("Bengaluru");
        r3.setDestinationCity("Vijayawada");

        when(routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()).thenReturn(List.of(r1, r3));
        when(festivalCalendarRepository.findAllByOrderByFestivalDateAscIdAsc()).thenReturn(List.of(saved));
        when(festivalRouteImpactRepository.findByFestivalNameAndFromCityAndToCity(any(), any(), any()))
                .thenReturn(Optional.empty());

        // Inside range (July 15) on R3 -> matches!
        com.jagan.dto.FestivalResponse matchR3 = festivalService.getFestivalDetails("Bengaluru", "Vijayawada", LocalDate.of(2027, 7, 15));
        assertTrue(matchR3.isFestivalAvailable());
        assertEquals("Godavari Pushkaralu", matchR3.getFestivalName());
        assertEquals(40, matchR3.getExpectedDemandIncrease());
        assertEquals(20, matchR3.getDynamicPricePercentage());

        // Inside range (July 15) on R1 -> scoped to R3 only so no match!
        com.jagan.dto.FestivalResponse matchR1 = festivalService.getFestivalDetails("Bengaluru", "Chennai", LocalDate.of(2027, 7, 15));
        assertFalse(matchR1.isFestivalAvailable());

        // Toggle pause -> deactivated event no longer applies
        when(festivalCalendarRepository.findById(77L)).thenReturn(Optional.of(saved));
        FestivalCalendar toggled = festivalService.toggleActive(77L);
        assertFalse(toggled.getIsActive());
        com.jagan.dto.FestivalResponse afterPause = festivalService.getFestivalDetails("Bengaluru", "Vijayawada", LocalDate.of(2027, 7, 15));
        assertFalse(afterPause.isFestivalAvailable());
    }

    // ---------- Feature 4: Missed Demand Report tests ----------

    @Test
    void testMissedDemandAggregatesSoldOutSearchesAndDispatchesReserveBus() {
        LocalDate start = LocalDate.of(2026, 12, 18);
        LocalDate end = start.plusDays(6);

        FleetService mockFleet = mock(FleetService.class);
        ReflectionTestUtils.setField(missedDemandService, "fleetService", mockFleet);

        RouteMaster r1 = new RouteMaster();
        r1.setRouteCode("R1");
        r1.setOriginCity("Bengaluru");
        r1.setDestinationCity("Chennai");
        r1.setBaseFareInr(1100.0);
        r1.setSeatsPerBus(40);

        TripSchedule fullSched = new TripSchedule();
        fullSched.setBusId(10L);
        fullSched.setSourceCity("Bengaluru");
        fullSched.setDestinationCity("Chennai");
        fullSched.setJourneyDate(start);
        fullSched.setTotalSeats(200);
        fullSched.setBookedSeats(200);
        fullSched.setAvailableSeats(0);
        fullSched.setScheduleStatus("SCHEDULED");

        BookingIntent soldOut1 = new BookingIntent();
        soldOut1.setSource("Bangalore");
        soldOut1.setDestination("Chennai");
        soldOut1.setJourneyDate(start);
        soldOut1.setPassengerCount(2);
        soldOut1.setOpenSeatsAtSearch(0);
        soldOut1.setSoldOutSearch(true);
        soldOut1.setAvailableBusCount(0);

        BookingIntent criticalSearch = new BookingIntent();
        criticalSearch.setSource("Chennai");
        criticalSearch.setDestination("Madurai");
        criticalSearch.setJourneyDate(start.plusDays(1));
        criticalSearch.setPassengerCount(1);
        criticalSearch.setOpenSeatsAtSearch(3);
        criticalSearch.setSoldOutSearch(false);
        criticalSearch.setAvailableBusCount(1);

        FailedBooking fail = new FailedBooking();
        fail.setSource("Bengaluru");
        fail.setDestination("Chennai");
        fail.setJourneyDate(start);
        fail.setFailureReason("No seats available");
        fail.setPassengerCount(1);

        when(routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()).thenReturn(List.of(r1));
        when(tripScheduleRepository.findByJourneyDateBetween(start, end)).thenReturn(List.of(fullSched));
        when(bookingIntentRepository.findByJourneyDateBetween(start, end)).thenReturn(List.of(soldOut1, criticalSearch));
        when(failedBookingRepository.findByJourneyDateBetween(start, end)).thenReturn(List.of(fail));
        when(mockFleet.getRouteAvailability(any(), any(), any(), any(), any())).thenReturn(Map.of(
                "reserveBusesFreeCount", 2,
                "driversFreePreferredCount", 1,
                "reserveBusesFree", List.of(Map.of("id", 92L, "busCode", "RES-02")),
                "freeDriversRanked", List.of(Map.of("id", 15L, "name", "Vikram"))
        ));

        Map<String, Object> allReport = missedDemandService.getMissedDemandReport("ALL", 7, start, "ALL");
        assertEquals(2, allReport.get("totalOpportunities"));
        assertEquals(1, allReport.get("totalSoldOutSearches"));
        assertEquals(1, allReport.get("totalCriticalSearches"));
        assertEquals(1, allReport.get("totalFailedSeatAttempts"));
        assertEquals(3, allReport.get("totalEstimatedMissedPassengers")); // 2 + 1
        assertEquals(3300L, allReport.get("totalMissedRevenueInr"));

        Map<String, Object> soldOnly = missedDemandService.getMissedDemandReport("ALL", 7, start, "SOLD_OUT");
        assertEquals(1, soldOnly.get("totalOpportunities"));

        // Dispatch reserve bus from Missed Demand
        when(routeMasterRepository.findByRouteCode("R1")).thenReturn(Optional.of(r1));
        Map<String, Object> dispatchResp = missedDemandService.dispatchExtraBus(Map.of(
                "routeCode", "R1",
                "originCity", "Bengaluru",
                "destinationCity", "Chennai",
                "date", start.toString()
        ));
        assertEquals("DISPATCHED", dispatchResp.get("status"));
        verify(mockFleet).createExtraSchedule(92L, "Bengaluru", "Chennai", start, "21:30", "04:45", 1100.0);
        verify(mockFleet).assignDriver(15L, 92L, start);
    }

    // ---------- Feature 5: Route-Wise Price Limits & Auto Rules tests ----------

    @Test
    void testRouteWiseMinMaxBoundsClampEarlyBirdAndScarcityFares() {
        RouteMaster r1 = new RouteMaster();
        r1.setRouteCode("R1");
        r1.setOriginCity("Bengaluru");
        r1.setDestinationCity("Chennai");
        r1.setBaseFareInr(1100.0);
        r1.setMinFareInr(850.0);
        r1.setMaxFareInr(1400.0);
        r1.setEarlyBirdDiscountPct(20.0);
        r1.setLowLoadDiscountPct(25.0);
        r1.setScarcitySurgePct(25.0);
        r1.setAutoRulesEnabled(true);

        Bus bus = new Bus();
        bus.setId(1L);
        bus.setBusName("Jagan AC Sleeper");
        bus.setSource("Bangalore");
        bus.setDestination("Chennai");
        bus.setFare(1100.0);
        bus.setTotalSeats(40);
        bus.setAvailableSeats(40);

        when(routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()).thenReturn(List.of(r1));
        when(pricingRuleConfigRepository.findByRuleName(any())).thenReturn(Optional.empty());
        when(festivalCalendarRepository.findAllByOrderByFestivalDateAscIdAsc()).thenReturn(Collections.emptyList());

        // Case A: Scarcity (2 seats left) + next Sunday surge -> must clamp cleanly at Route Max ₹1400
        LocalDate nextSunday = LocalDate.now().plusDays(1);
        while (nextSunday.getDayOfWeek() != java.time.DayOfWeek.SUNDAY) {
            nextSunday = nextSunday.plusDays(1);
        }
        PricingContextDTO scarcityCtx = new PricingContextDTO();
        scarcityCtx.setAdminSimulationStatus(true);
        scarcityCtx.setAvailableSeatsForDate(2);
        scarcityCtx.setTotalSeatsForDate(40);
        scarcityCtx.setOccupancyPercentage(95.0);
        PricingService.FareBreakdown peak = pricingService.calculateFare(bus, nextSunday.toString(), java.time.LocalTime.of(22, 0), scarcityCtx);
        assertEquals(1400.0, peak.finalFare, 0.01);
        assertTrue(peak.pricingReason.contains("Capped at Route Max"));

        // Case B: Deep discount (60+ days out + low load) -> protected at or above Route Min ₹850
        LocalDate farWeekday = LocalDate.now().plusDays(62);
        while (farWeekday.getDayOfWeek().getValue() >= 5) {
            farWeekday = farWeekday.plusDays(1);
        }
        PricingContextDTO floorCtx = new PricingContextDTO();
        floorCtx.setAdminSimulationStatus(true);
        floorCtx.setAvailableSeatsForDate(36);
        floorCtx.setTotalSeatsForDate(40);
        floorCtx.setOccupancyPercentage(10.0);
        PricingService.FareBreakdown early = pricingService.calculateFare(bus, farWeekday.toString(), java.time.LocalTime.of(22, 0), floorCtx);
        assertTrue(early.finalFare >= 850.0, "Fare should never drop below route minimum");
        assertTrue(early.finalFare < 1100.0, "Early bird + low load should discount below base fare");

        // Case C: Auto rules paused -> fixed base fare
        r1.setAutoRulesEnabled(false);
        PricingService.FareBreakdown fixed = pricingService.calculateFare(bus, nextSunday.toString(), java.time.LocalTime.of(22, 0), scarcityCtx);
        assertEquals(1100.0, fixed.finalFare, 0.01);
        assertTrue(fixed.pricingReason.contains("auto-rules paused"));
    }

    @Test
    void testDynamicPricingControllerValidatesMinBaseMaxOrder() {
        RouteMaster r1 = new RouteMaster();
        r1.setRouteCode("R1");
        r1.setOriginCity("Bengaluru");
        r1.setDestinationCity("Chennai");
        r1.setMinFareInr(850.0);
        r1.setBaseFareInr(1100.0);
        r1.setMaxFareInr(1650.0);

        when(routeMasterRepository.findByRouteCode("R1")).thenReturn(Optional.of(r1));

        ResponseEntity<?> bad = dynamicPricingController.updateRoutePricingRule("R1", Map.of(
                "minFareInr", 1500.0,
                "baseFareInr", 1100.0,
                "maxFareInr", 1650.0
        ));
        assertEquals(400, bad.getStatusCode().value());

        when(routeMasterRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()).thenReturn(List.of(r1));
        ResponseEntity<?> good = dynamicPricingController.updateRoutePricingRule("R1", Map.of(
                "minFareInr", 900.0,
                "baseFareInr", 1150.0,
                "maxFareInr", 1700.0,
                "earlyBirdDiscountPct", 12.0
        ));
        assertEquals(200, good.getStatusCode().value());
    }

    // ---------- Feature 6: Manual Price Lock & Change History tests ----------

    @Test
    void testManualPriceLockRequiresReasonOverridesPricingAndUnlocksCleanly() {
        LocalDate xmas = LocalDate.of(2026, 12, 25);

        assertThrows(IllegalArgumentException.class, () -> priceLockService.lockFare(Map.of(
                "busId", 1L,
                "journeyDate", xmas.toString(),
                "lockedFare", 1500,
                "reason", "   "
        )));

        Bus bus = new Bus();
        bus.setId(1L);
        bus.setBusCode("JT-101");
        bus.setBusName("Jagan AC Sleeper");
        bus.setRouteCode("R1");
        bus.setSource("Bengaluru");
        bus.setDestination("Chennai");
        bus.setFare(1100.0);
        bus.setTotalSeats(40);
        bus.setAvailableSeats(40);

        TripSchedule sched = new TripSchedule();
        sched.setBusId(1L);
        sched.setJourneyDate(xmas);
        sched.setFare(1100.0);

        when(busRepository.findById(1L)).thenReturn(Optional.of(bus));
        when(manualPriceLockRepository.findByBusIdAndJourneyDate(1L, xmas)).thenReturn(Optional.empty());
        when(manualPriceLockRepository.save(any())).thenAnswer(inv -> {
            ManualPriceLock m = inv.getArgument(0);
            if (m.getId() == null) m.setId(88L);
            return m;
        });
        when(tripScheduleRepository.findByBusIdAndJourneyDate(1L, xmas)).thenReturn(Optional.of(sched));

        Map<String, Object> lockedResp = priceLockService.lockFare(Map.of(
                "busId", 1L,
                "journeyDate", xmas.toString(),
                "lockedFare", 1500.0,
                "reason", "Match competitor price"
        ));
        assertEquals("LOCKED", lockedResp.get("status"));
        assertEquals(1500.0, sched.getFare());
        verify(pricingHistoryLogRepository).save(argThat(log ->
                "MANUAL_LOCK".equals(log.getChangeType())
                        && "Match competitor price".equals(log.getChangeReason())
                        && Double.valueOf(1500.0).equals(log.getFinalFare())));

        // Verify PricingService respects the lock
        ManualPriceLock activeLock = new ManualPriceLock();
        activeLock.setId(88L);
        activeLock.setBusId(1L);
        activeLock.setJourneyDate(xmas);
        activeLock.setLockedFare(1500.0);
        activeLock.setPreviousFare(1100.0);
        activeLock.setReason("Match competitor price");
        activeLock.setBusName("Jagan AC Sleeper");
        activeLock.setActive(true);

        when(manualPriceLockRepository.findByBusIdAndJourneyDateAndActiveTrue(1L, xmas))
                .thenReturn(Optional.of(activeLock));
        PricingContextDTO ctx = new PricingContextDTO();
        ctx.setAdminSimulationStatus(true);
        PricingService.FareBreakdown lockedFareResult = pricingService.calculateFare(
                bus, xmas.toString(), java.time.LocalTime.of(22, 0), ctx);
        assertEquals(1500.0, lockedFareResult.finalFare, 0.01);
        assertTrue(lockedFareResult.pricingReason.contains("Manual Price Lock"));

        // Unlock restores previous fare and logs MANUAL_UNLOCK
        when(manualPriceLockRepository.findById(88L)).thenReturn(Optional.of(activeLock));
        Map<String, Object> unlockedResp = priceLockService.unlockFare(88L);
        assertEquals("UNLOCKED", unlockedResp.get("status"));
        assertFalse(activeLock.getActive());
        assertEquals(1100.0, sched.getFare());
    }

    @Test
    void testPriceHistoryFiltersByTypeDateAndQuery() {
        PricingHistoryLog lockLog = new PricingHistoryLog();
        lockLog.setBusName("Jagan AC Sleeper");
        lockLog.setRoute("Bengaluru - Chennai");
        lockLog.setTravelDate("2026-12-25");
        lockLog.setChangeType("MANUAL_LOCK");
        lockLog.setChangeReason("Match competitor price");

        PricingHistoryLog autoLog = new PricingHistoryLog();
        autoLog.setBusName("Jagan Express");
        autoLog.setRoute("Chennai - Madurai");
        autoLog.setTravelDate("2026-12-26");
        autoLog.setChangeType("AUTO_RULE");
        autoLog.setChangeReason("Weekend Surge");

        when(pricingHistoryLogRepository.findTop200ByOrderByPricingTimestampDescIdDesc())
                .thenReturn(List.of(lockLog, autoLog));

        List<PricingHistoryLog> locksOnly = priceLockService.getPriceHistory("MANUAL_LOCK", null, "2026-12-25", "competitor");
        assertEquals(1, locksOnly.size());
        assertEquals("Jagan AC Sleeper", locksOnly.get(0).getBusName());
    }

    // ---------- Booking-Frequency Offers tests ----------

    @Test
    @SuppressWarnings("unchecked")
    void testFrequencyOffersFirstTimeRepeatAndWinBackEligibility() {
        FrequencyOffer welcome = new FrequencyOffer();
        welcome.setId(1L);
        welcome.setOfferCode("WELCOME100");
        welcome.setTitle("First Ride Welcome");
        welcome.setRuleType("FIRST_TIME");
        welcome.setMinTotalTrips(0);
        welcome.setMaxTotalTrips(0);
        welcome.setDiscountType("FLAT");
        welcome.setDiscountValue(100.0);
        welcome.setMinFareInr(500.0);
        welcome.setActive(true);

        FrequencyOffer freq3 = new FrequencyOffer();
        freq3.setId(2L);
        freq3.setOfferCode("FREQ3TRIP");
        freq3.setTitle("Frequent Traveler Bonus");
        freq3.setRuleType("RECENT_FREQUENCY");
        freq3.setMinRecentTrips(3);
        freq3.setLookbackDays(30);
        freq3.setDiscountType("PERCENT");
        freq3.setDiscountValue(10.0);
        freq3.setMaxDiscountInr(150.0);
        freq3.setMinFareInr(500.0);
        freq3.setActive(true);

        FrequencyOffer comeback = new FrequencyOffer();
        comeback.setId(3L);
        comeback.setOfferCode("COMEBACK150");
        comeback.setTitle("Comeback Offer");
        comeback.setRuleType("WIN_BACK");
        comeback.setMinTotalTrips(1);
        comeback.setLookbackDays(45);
        comeback.setDiscountType("FLAT");
        comeback.setDiscountValue(150.0);
        comeback.setMinFareInr(500.0);
        comeback.setActive(true);

        when(frequencyOfferRepository.findByActiveTrueOrderByIdAsc())
                .thenReturn(List.of(welcome, freq3, comeback));
        when(frequencyOfferRepository.findByOfferCodeIgnoreCase("WELCOME100"))
                .thenReturn(Optional.of(welcome));
        when(frequencyOfferRepository.findByOfferCodeIgnoreCase("FREQ3TRIP"))
                .thenReturn(Optional.of(freq3));
        when(frequencyOfferRepository.findByOfferCodeIgnoreCase("COMEBACK150"))
                .thenReturn(Optional.of(comeback));

        // 1) User 10: 0 bookings -> only WELCOME100 unlocked
        when(bookingRepository.findByUserId(10L)).thenReturn(Collections.emptyList());
        Map<String, Object> firstUserOffers = frequencyOfferService.getUserOffers(10L, 1000.0, "Bengaluru", "Chennai");
        List<Map<String, Object>> unlocked10 = (List<Map<String, Object>>) firstUserOffers.get("unlockedOffers");
        assertEquals(1, unlocked10.size());
        assertEquals("WELCOME100", unlocked10.get(0).get("offerCode"));
        assertTrue((Boolean) frequencyOfferService.validateOfferCode(10L, "WELCOME100", 1000.0, null, null).get("valid"));
        assertFalse((Boolean) frequencyOfferService.validateOfferCode(10L, "FREQ3TRIP", 1000.0, null, null).get("valid"));

        // 2) User 20: 3 recent confirmed trips + 1 cancelled trip -> FREQ3TRIP unlocked, capped at 150
        List<Booking> repeatBookings = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            Booking b = new Booking();
            b.setUserId(20L);
            b.setStatus("CONFIRMED");
            b.setBookingTimestamp(java.time.LocalDateTime.now().minusDays(i * 3));
            repeatBookings.add(b);
        }
        Booking cancelled = new Booking();
        cancelled.setUserId(20L);
        cancelled.setStatus("CANCELLED");
        cancelled.setBookingTimestamp(java.time.LocalDateTime.now().minusDays(1));
        repeatBookings.add(cancelled);

        when(bookingRepository.findByUserId(20L)).thenReturn(repeatBookings);
        Map<String, Object> repeatRes = frequencyOfferService.validateOfferCode(20L, "FREQ3TRIP", 2000.0, null, null);
        assertTrue((Boolean) repeatRes.get("valid"));
        assertEquals(150.0, ((Number) repeatRes.get("discountAmount")).doubleValue(), 0.01);
        assertFalse((Boolean) frequencyOfferService.validateOfferCode(20L, "WELCOME100", 1000.0, null, null).get("valid"));

        // 3) User 30: last trip was 60 days ago -> COMEBACK150 unlocked
        Booking oldTrip = new Booking();
        oldTrip.setUserId(30L);
        oldTrip.setStatus("COMPLETED");
        oldTrip.setBookingTimestamp(java.time.LocalDateTime.now().minusDays(60));
        when(bookingRepository.findByUserId(30L)).thenReturn(List.of(oldTrip));
        Map<String, Object> winBackRes = frequencyOfferService.validateOfferCode(30L, "COMEBACK150", 900.0, null, null);
        assertTrue((Boolean) winBackRes.get("valid"));
        assertEquals(150.0, ((Number) winBackRes.get("discountAmount")).doubleValue(), 0.01);
    }
}
