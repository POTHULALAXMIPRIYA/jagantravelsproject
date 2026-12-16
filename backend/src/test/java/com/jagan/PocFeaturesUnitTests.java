package com.jagan;

import com.jagan.controller.MlForecastController;
import com.jagan.entity.*;
import com.jagan.repository.*;
import com.jagan.service.FestivalService;
import com.jagan.service.FleetAlertService;
import com.jagan.service.FleetService;
import com.jagan.service.PredictionEngine;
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
    @Mock private PredictionEngine predictionEngine;
    @Mock private FleetAlertDecisionRepository decisionRepository;

    @InjectMocks
    private FleetService fleetService;

    @InjectMocks
    private MlForecastController mlForecastController;

    private FleetAlertService fleetAlertService;
    private FestivalService festivalService;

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
}
