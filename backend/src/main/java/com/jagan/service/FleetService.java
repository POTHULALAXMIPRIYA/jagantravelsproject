package com.jagan.service;

import com.jagan.entity.*;
import com.jagan.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

@Service
public class FleetService {

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private DriverRepository driverRepository;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private DriverAssignmentRepository driverAssignmentRepository;

    @Autowired
    private BookingRepository bookingRepository;

    public static String normalizeCity(String city) {
        if (city == null) return "";
        String c = city.trim();
        if (c.equalsIgnoreCase("Bangalore")) return "Bengaluru";
        return c;
    }

    public static boolean sameCity(String a, String b) {
        return normalizeCity(a).equalsIgnoreCase(normalizeCity(b));
    }

    public static String formatRoute(String src, String dest) {
        return normalizeCity(src) + " -> " + normalizeCity(dest);
    }

    private static int toMinutes(String timeStr) {
        if (timeStr == null || !timeStr.contains(":")) return 0;
        try {
            String[] parts = timeStr.trim().split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    public static boolean timesOverlap(String dep1, String arr1, String dep2, String arr2) {
        if (dep1 == null || arr1 == null || dep2 == null || arr2 == null) {
            return true;
        }
        int s1 = toMinutes(dep1);
        int e1 = toMinutes(arr1);
        int s2 = toMinutes(dep2);
        int e2 = toMinutes(arr2);
        if (e1 <= s1) e1 += 24 * 60;
        if (e2 <= s2) e2 += 24 * 60;
        return s1 < e2 && s2 < e1;
    }

    public boolean driverPrefersRoute(Driver driver, String sourceCity, String destinationCity) {
        if (driver == null || driver.getPreferredRoutes() == null || driver.getPreferredRoutes().isBlank()) {
            return false;
        }
        String targetFwd = formatRoute(sourceCity, destinationCity).toLowerCase();
        String targetRev = formatRoute(destinationCity, sourceCity).toLowerCase();
        String prefs = driver.getPreferredRoutes().toLowerCase()
                .replace("→", "->")
                .replace("bangalore", "bengaluru");
        for (String token : prefs.split("[,;|]")) {
            String t = token.trim();
            if (t.isEmpty()) continue;
            if (t.equals(targetFwd) || t.equals(targetRev)) {
                return true;
            }
        }
        return false;
    }

    public List<RouteMaster> getAllRoutes() {
        return routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
    }

    public List<Driver> getAllDrivers() {
        return driverRepository.findAllByOrderByDriverCodeAsc();
    }

    @Transactional
    public Driver saveDriver(Driver input) {
        Driver drv = input.getId() != null
                ? driverRepository.findById(input.getId()).orElse(new Driver())
                : new Driver();
        if (drv.getDriverCode() == null || drv.getDriverCode().isBlank()) {
            if (input.getDriverCode() != null && !input.getDriverCode().isBlank()) {
                drv.setDriverCode(input.getDriverCode().trim());
            } else {
                long nextNum = driverRepository.count() + 1;
                drv.setDriverCode(String.format("D-%03d", nextNum));
            }
        }
        drv.setName(input.getName() != null ? input.getName().trim() : "Driver");
        drv.setPhone(input.getPhone() != null ? input.getPhone().trim() : "");
        drv.setLicenseNumber(input.getLicenseNumber() != null ? input.getLicenseNumber().trim() : "");
        drv.setExperienceYears(input.getExperienceYears() != null ? input.getExperienceYears() : 5);
        drv.setHomeHub(normalizeCity(input.getHomeHub()));
        drv.setPreferredRoutes(input.getPreferredRoutes() != null ? input.getPreferredRoutes().trim() : "");
        drv.setStatus(input.getStatus() != null && !input.getStatus().isBlank() ? input.getStatus().trim() : "Available");
        drv.setNotes(input.getNotes());
        return driverRepository.save(drv);
    }

    @Transactional
    public void deleteDriver(Long id) {
        driverAssignmentRepository.deleteByDriverId(id);
        driverRepository.deleteById(id);
    }

    @Transactional
    public void ensureSchedulesForBus(Bus bus, int daysAhead, boolean isExtraBus) {
        if (bus == null || bus.getId() == null) return;
        if ("RESERVE".equalsIgnoreCase(bus.getFleetStatus())) return;
        LocalDate start = LocalDate.now();
        for (int i = 0; i < daysAhead; i++) {
            ensureScheduleForDate(bus, start.plusDays(i), isExtraBus);
        }
    }

    @Transactional
    public TripSchedule ensureScheduleForDate(Bus bus, LocalDate date, boolean isExtraBus) {
        Optional<TripSchedule> existing = tripScheduleRepository.findByBusIdAndJourneyDate(bus.getId(), date);
        if (existing.isPresent()) {
            return existing.get();
        }
        int totalSeats = bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 40;
        int booked = countBookedSeatsForBusDate(bus.getId(), date.toString());

        TripSchedule ts = new TripSchedule();
        ts.setBusId(bus.getId());
        ts.setBusCode(bus.getBusCode());
        ts.setBusName(bus.getBusName());
        ts.setRouteCode(bus.getRouteCode());
        ts.setSourceCity(bus.getSource());
        ts.setDestinationCity(bus.getDestination());
        ts.setJourneyDate(date);
        ts.setDepartureTime(bus.getDepartureTime());
        ts.setArrivalTime(bus.getArrivalTime());
        ts.setTotalSeats(totalSeats);
        ts.setBookedSeats(booked);
        ts.setAvailableSeats(Math.max(0, totalSeats - booked));
        ts.setFare(bus.getFare());
        ts.setIsExtraBus(isExtraBus);
        ts.setScheduleStatus(isExtraBus ? "EXTRA_BUS" : "SCHEDULED");
        return tripScheduleRepository.save(ts);
    }

    public int countBookedSeatsForBusDate(Long busId, String journeyDateStr) {
        if (busId == null || journeyDateStr == null) return 0;
        List<Booking> bookings = bookingRepository.findByJourneyDate(journeyDateStr);
        int count = 0;
        for (Booking b : bookings) {
            if (b.getBusId() != null && b.getBusId().equals(busId) && "CONFIRMED".equalsIgnoreCase(b.getStatus())) {
                if (b.getSeatNumber() != null && !b.getSeatNumber().isBlank()) {
                    for (String s : b.getSeatNumber().split(",")) {
                        if (s != null && !s.isBlank() && !s.trim().equalsIgnoreCase("null")) {
                            count++;
                        }
                    }
                } else {
                    count++;
                }
            }
        }
        return count;
    }

    public List<TripSchedule> getSchedules(LocalDate date, String source, String destination) {
        if (source != null && !source.isBlank() && destination != null && !destination.isBlank()) {
            List<TripSchedule> allOnDate = tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(date);
            List<TripSchedule> filtered = new ArrayList<>();
            for (TripSchedule ts : allOnDate) {
                if (sameCity(ts.getSourceCity(), source) && sameCity(ts.getDestinationCity(), destination)) {
                    filtered.add(ts);
                }
            }
            return filtered;
        }
        return tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(date);
    }

    public List<DriverAssignment> getAssignments(LocalDate date) {
        if (date != null) {
            return driverAssignmentRepository.findByJourneyDateOrderByJourneyDateAscDepartureTimeAsc(date);
        }
        return driverAssignmentRepository.findAllByOrderByJourneyDateDescDepartureTimeAsc();
    }

    @Transactional
    public DriverAssignment assignDriver(Long driverId, Long busId, LocalDate date) {
        Driver driver = driverRepository.findById(driverId)
                .orElseThrow(() -> new IllegalArgumentException("Selected driver not found."));
        if ("Leave".equalsIgnoreCase(driver.getStatus())) {
            throw new IllegalArgumentException("Driver " + driver.getName() + " is currently marked On Leave.");
        }
        Bus bus = busRepository.findById(busId)
                .orElseThrow(() -> new IllegalArgumentException("Selected bus not found."));

        // Ensure a per-date TripSchedule exists for this bus and date
        TripSchedule schedule = ensureScheduleForDate(bus, date, "RESERVE".equalsIgnoreCase(bus.getFleetStatus()));

        // Check time conflict against all other buses assigned to this driver on the same date
        List<DriverAssignment> driverDuties = driverAssignmentRepository.findByDriverIdAndJourneyDate(driverId, date);
        for (DriverAssignment duty : driverDuties) {
            if (!duty.getBusId().equals(busId)
                    && !"CANCELLED".equalsIgnoreCase(duty.getAssignmentStatus())
                    && timesOverlap(bus.getDepartureTime(), bus.getArrivalTime(), duty.getDepartureTime(), duty.getArrivalTime())) {
                throw new IllegalArgumentException(
                        "Conflict: " + driver.getName() + " is already assigned to "
                                + duty.getBusName() + " (" + duty.getRoute() + ", "
                                + duty.getDepartureTime() + "-" + duty.getArrivalTime() + ") on " + date + "."
                );
            }
        }

        // Overwrite if this bus already had another driver on that date
        Optional<DriverAssignment> existingBusAsg = driverAssignmentRepository.findByBusIdAndJourneyDate(busId, date);
        DriverAssignment asg = existingBusAsg.orElseGet(DriverAssignment::new);
        Long previousDriverId = existingBusAsg.map(DriverAssignment::getDriverId).orElse(null);

        if (asg.getAssignmentCode() == null) {
            asg.setAssignmentCode("ASG-" + (1000 + driverAssignmentRepository.count() + 1));
        }
        asg.setDriverId(driver.getId());
        asg.setDriverCode(driver.getDriverCode());
        asg.setDriverName(driver.getName());
        asg.setBusId(bus.getId());
        asg.setBusName(bus.getBusName());
        asg.setTripScheduleId(schedule.getId());
        asg.setRoute(bus.getSource() + " -> " + bus.getDestination());
        asg.setJourneyDate(date);
        asg.setDepartureTime(bus.getDepartureTime());
        asg.setArrivalTime(bus.getArrivalTime());
        asg.setAssignmentStatus("ASSIGNED");
        DriverAssignment saved = driverAssignmentRepository.save(asg);

        driver.setStatus("On Duty");
        driverRepository.save(driver);

        if (previousDriverId != null && !previousDriverId.equals(driverId)) {
            refreshDriverStatus(previousDriverId);
        }
        return saved;
    }

    @Transactional
    public void removeAssignment(Long assignmentId) {
        Optional<DriverAssignment> opt = driverAssignmentRepository.findById(assignmentId);
        if (opt.isEmpty()) return;
        Long driverId = opt.get().getDriverId();
        driverAssignmentRepository.deleteById(assignmentId);
        refreshDriverStatus(driverId);
    }

    @Transactional
    public void refreshDriverStatus(Long driverId) {
        driverRepository.findById(driverId).ifPresent(drv -> {
            if ("Leave".equalsIgnoreCase(drv.getStatus())) return;
            LocalDate today = LocalDate.now();
            boolean hasUpcoming = driverAssignmentRepository.findAll().stream()
                    .anyMatch(a -> a.getDriverId().equals(driverId)
                            && !"CANCELLED".equalsIgnoreCase(a.getAssignmentStatus())
                            && !a.getJourneyDate().isBefore(today));
            drv.setStatus(hasUpcoming ? "On Duty" : "Available");
            driverRepository.save(drv);
        });
    }

    public Map<String, Object> getRouteAvailability(String source, String destination, LocalDate date, String depTime, String arrTime) {
        List<Driver> allDrivers = getAllDrivers();
        List<DriverAssignment> dateAssignments = driverAssignmentRepository.findByJourneyDateOrderByJourneyDateAscDepartureTimeAsc(date);
        List<TripSchedule> dateSchedules = tripScheduleRepository.findByJourneyDateOrderBySourceCityAscDepartureTimeAsc(date);

        Map<Long, List<DriverAssignment>> dutiesByDriver = new HashMap<>();
        for (DriverAssignment a : dateAssignments) {
            if (!"CANCELLED".equalsIgnoreCase(a.getAssignmentStatus())) {
                dutiesByDriver.computeIfAbsent(a.getDriverId(), k -> new ArrayList<>()).add(a);
            }
        }

        List<Map<String, Object>> freeDriversRanked = new ArrayList<>();
        List<Map<String, Object>> occupiedDrivers = new ArrayList<>();
        int leaveCount = 0;

        for (Driver d : allDrivers) {
            boolean onLeave = "Leave".equalsIgnoreCase(d.getStatus());
            if (onLeave) {
                leaveCount++;
                continue;
            }
            List<DriverAssignment> duties = dutiesByDriver.getOrDefault(d.getId(), Collections.emptyList());
            boolean hasConflict = false;
            if (!duties.isEmpty()) {
                if (depTime != null && !depTime.isBlank() && arrTime != null && !arrTime.isBlank()) {
                    for (DriverAssignment duty : duties) {
                        if (timesOverlap(depTime, arrTime, duty.getDepartureTime(), duty.getArrivalTime())) {
                            hasConflict = true;
                            break;
                        }
                    }
                } else {
                    hasConflict = true;
                }
            }

            boolean prefersRoute = driverPrefersRoute(d, source, destination);
            boolean matchesHub = sameCity(d.getHomeHub(), source);

            if (hasConflict) {
                DriverAssignment first = duties.get(0);
                Map<String, Object> occ = new LinkedHashMap<>();
                occ.put("id", d.getId());
                occ.put("driverCode", d.getDriverCode());
                occ.put("name", d.getName());
                occ.put("phone", d.getPhone());
                occ.put("homeHub", d.getHomeHub());
                occ.put("preferredRoutes", d.getPreferredRoutes());
                occ.put("matchesPreferredRoute", prefersRoute);
                occ.put("assignedBusName", first.getBusName());
                occ.put("assignedRoute", first.getRoute());
                occ.put("departureTime", first.getDepartureTime());
                occ.put("arrivalTime", first.getArrivalTime());
                occupiedDrivers.add(occ);
            } else {
                Map<String, Object> free = new LinkedHashMap<>();
                free.put("id", d.getId());
                free.put("driverCode", d.getDriverCode());
                free.put("name", d.getName());
                free.put("phone", d.getPhone());
                free.put("experienceYears", d.getExperienceYears());
                free.put("homeHub", d.getHomeHub());
                free.put("preferredRoutes", d.getPreferredRoutes());
                free.put("status", d.getStatus());
                free.put("matchesPreferredRoute", prefersRoute);
                free.put("matchesHomeHub", matchesHub);
                free.put("rankTag", prefersRoute ? "PREFERRED_FREE" : (matchesHub ? "HUB_FREE" : "OTHER_FREE"));
                freeDriversRanked.add(free);
            }
        }

        freeDriversRanked.sort((a, b) -> {
            int p = Boolean.compare((Boolean) b.get("matchesPreferredRoute"), (Boolean) a.get("matchesPreferredRoute"));
            if (p != 0) return p;
            int h = Boolean.compare((Boolean) b.get("matchesHomeHub"), (Boolean) a.get("matchesHomeHub"));
            if (h != 0) return h;
            return Integer.compare((Integer) b.get("experienceYears"), (Integer) a.get("experienceYears"));
        });

        long freePreferredCount = freeDriversRanked.stream()
                .filter(d -> Boolean.TRUE.equals(d.get("matchesPreferredRoute")))
                .count();

        // Buses & schedules summary for route+date
        List<Bus> allBuses = busRepository.findAll();
        Set<Long> scheduledBusIdsOnDate = new HashSet<>();
        List<TripSchedule> routeSchedules = new ArrayList<>();
        for (TripSchedule ts : dateSchedules) {
            scheduledBusIdsOnDate.add(ts.getBusId());
            if (sameCity(ts.getSourceCity(), source) && sameCity(ts.getDestinationCity(), destination)
                    && !"CANCELLED".equalsIgnoreCase(ts.getScheduleStatus())) {
                routeSchedules.add(ts);
            }
        }

        List<Map<String, Object>> reserveBusesFree = new ArrayList<>();
        for (Bus b : allBuses) {
            if ("RESERVE".equalsIgnoreCase(b.getFleetStatus()) && !scheduledBusIdsOnDate.contains(b.getId())) {
                Map<String, Object> rb = new LinkedHashMap<>();
                rb.put("id", b.getId());
                rb.put("busCode", b.getBusCode());
                rb.put("busName", b.getBusName());
                rb.put("busType", b.getBusType());
                rb.put("homeHub", b.getHomeHub());
                rb.put("totalSeats", b.getTotalSeats());
                rb.put("matchesHomeHub", sameCity(b.getHomeHub(), source));
                reserveBusesFree.add(rb);
            }
        }
        reserveBusesFree.sort((a, b) -> Boolean.compare((Boolean) b.get("matchesHomeHub"), (Boolean) a.get("matchesHomeHub")));

        int scheduledSeats = routeSchedules.stream().mapToInt(TripSchedule::getTotalSeats).sum();
        int bookedSeats = routeSchedules.stream().mapToInt(TripSchedule::getBookedSeats).sum();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("route", formatRoute(source, destination));
        res.put("date", date.toString());
        res.put("driversTotal", allDrivers.size());
        res.put("driversOccupiedCount", occupiedDrivers.size());
        res.put("driversOnLeaveCount", leaveCount);
        res.put("driversFreeCount", freeDriversRanked.size());
        res.put("driversFreePreferredCount", freePreferredCount);
        res.put("freeDriversRanked", freeDriversRanked);
        res.put("occupiedDrivers", occupiedDrivers);
        res.put("busesScheduledOnDateCount", routeSchedules.size());
        res.put("scheduledSeatsTotal", scheduledSeats);
        res.put("bookedSeatsTotal", bookedSeats);
        res.put("availableSeatsTotal", Math.max(0, scheduledSeats - bookedSeats));
        res.put("routeSchedules", routeSchedules);
        res.put("reserveBusesFreeCount", reserveBusesFree.size());
        res.put("reserveBusesFree", reserveBusesFree);
        return res;
    }

    @Transactional
    public void onSeatsBooked(Long busId, LocalDate journeyDate, int seatDelta) {
        Optional<Bus> busOpt = busRepository.findById(busId);
        if (busOpt.isEmpty()) return;
        Bus bus = busOpt.get();
        TripSchedule ts = ensureScheduleForDate(bus, journeyDate, false);
        int nextBooked = Math.max(0, Math.min(ts.getTotalSeats(), ts.getBookedSeats() + seatDelta));
        ts.setBookedSeats(nextBooked);
        ts.setAvailableSeats(Math.max(0, ts.getTotalSeats() - nextBooked));
        tripScheduleRepository.save(ts);
    }

    @Transactional
    public TripSchedule createExtraSchedule(Long busId, String source, String destination, LocalDate date,
                                            String depTime, String arrTime, Double fare) {
        Bus bus = busRepository.findById(busId)
                .orElseThrow(() -> new IllegalArgumentException("Bus not found."));
        Optional<TripSchedule> existing = tripScheduleRepository.findByBusIdAndJourneyDate(busId, date);
        if (existing.isPresent()) {
            throw new IllegalArgumentException("This bus already has a trip scheduled on " + date + ".");
        }
        TripSchedule ts = new TripSchedule();
        ts.setBusId(bus.getId());
        ts.setBusCode(bus.getBusCode());
        ts.setBusName(bus.getBusName());
        ts.setRouteCode(bus.getRouteCode());
        ts.setSourceCity(source != null && !source.isBlank() ? source : bus.getSource());
        ts.setDestinationCity(destination != null && !destination.isBlank() ? destination : bus.getDestination());
        ts.setJourneyDate(date);
        ts.setDepartureTime(depTime != null && !depTime.isBlank() ? depTime : bus.getDepartureTime());
        ts.setArrivalTime(arrTime != null && !arrTime.isBlank() ? arrTime : bus.getArrivalTime());
        int totalSeats = bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 40;
        ts.setTotalSeats(totalSeats);
        ts.setBookedSeats(0);
        ts.setAvailableSeats(totalSeats);
        ts.setFare(fare != null && fare > 0 ? fare : bus.getFare());
        ts.setIsExtraBus(true);
        ts.setScheduleStatus("EXTRA_BUS");
        return tripScheduleRepository.save(ts);
    }

    @Transactional
    public void seedPocFleetData() {
        // 1. Seed 6 POC Routes (R1-R6)
        if (routeMasterRepository.count() == 0) {
            Object[][] routesData = {
                {"R1", "Bengaluru", "Chennai", "Karnataka", "Tamil Nadu", 5, 40, 2, 1100.0, 850.0, 1650.0},
                {"R2", "Chennai", "Bengaluru", "Tamil Nadu", "Karnataka", 5, 40, 2, 1100.0, 850.0, 1650.0},
                {"R3", "Bengaluru", "Vijayawada", "Karnataka", "Andhra Pradesh", 5, 40, 2, 1300.0, 1000.0, 1950.0},
                {"R4", "Vijayawada", "Bengaluru", "Andhra Pradesh", "Karnataka", 5, 40, 2, 1300.0, 1000.0, 1950.0},
                {"R5", "Chennai", "Madurai", "Tamil Nadu", "Tamil Nadu", 6, 40, 2, 1000.0, 780.0, 1500.0},
                {"R6", "Madurai", "Chennai", "Tamil Nadu", "Tamil Nadu", 6, 40, 2, 1000.0, 780.0, 1500.0},
            };
            for (Object[] r : routesData) {
                RouteMaster rm = new RouteMaster();
                rm.setRouteCode((String) r[0]);
                rm.setOriginCity((String) r[1]);
                rm.setDestinationCity((String) r[2]);
                rm.setOriginRegion((String) r[3]);
                rm.setDestinationRegion((String) r[4]);
                rm.setBaselineBuses((Integer) r[5]);
                rm.setSeatsPerBus((Integer) r[6]);
                rm.setReserveBuses((Integer) r[7]);
                rm.setBaseFareInr((Double) r[8]);
                rm.setMinFareInr((Double) r[9]);
                rm.setMaxFareInr((Double) r[10]);
                rm.setActive(true);
                routeMasterRepository.save(rm);
            }
            System.out.println("✓ route_master seeded with 6 POC routes");
        }

        // 2. Seed POC Fleet Buses (32 Active + 12 Reserve = 44 buses) idempotently by busCode
        List<RouteMaster> routes = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
        String[][] slotTimings = {
            {"06:30", "13:00"},
            {"10:15", "16:45"},
            {"14:30", "21:15"},
            {"21:00", "04:30"},
            {"22:15", "05:30"},
            {"23:15", "06:30"},
        };

        List<Bus> seededActiveBuses = new ArrayList<>();
        for (RouteMaster rm : routes) {
            int baseCount = rm.getBaselineBuses() != null ? rm.getBaselineBuses() : 5;
            for (int i = 1; i <= baseCount; i++) {
                String code = String.format("JT-%s-%02d", rm.getRouteCode(), i);
                Bus bus = busRepository.findByBusCode(code).orElseGet(() -> {
                    Bus b = new Bus();
                    b.setBusCode(code);
                    b.setRouteCode(rm.getRouteCode());
                    b.setHomeHub(rm.getOriginCity());
                    b.setFleetStatus("ACTIVE");
                    b.setBusName("Jagan Express " + rm.getRouteCode() + "-" + String.format("%02d", baseSlotIndex(code)));
                    b.setBusType(baseSlotIndex(code) >= 4 ? "AC Sleeper (2+1)" : "AC Semi-Sleeper (2+2)");
                    b.setSource(rm.getOriginCity());
                    b.setDestination(rm.getDestinationCity());
                    String[] slot = slotTimings[(baseSlotIndex(code) - 1) % slotTimings.length];
                    b.setDepartureTime(slot[0]);
                    b.setArrivalTime(slot[1]);
                    b.setFare(rm.getBaseFareInr());
                    int seats = rm.getSeatsPerBus() != null ? rm.getSeatsPerBus() : 40;
                    b.setTotalSeats(seats);
                    b.setAvailableSeats(seats);
                    return busRepository.save(b);
                });
                seededActiveBuses.add(bus);
            }

            int resCount = rm.getReserveBuses() != null ? rm.getReserveBuses() : 2;
            for (int r = 1; r <= resCount; r++) {
                String code = String.format("JT-%s-RES-%02d", rm.getRouteCode(), r);
                if (busRepository.findByBusCode(code).isEmpty()) {
                    Bus b = new Bus();
                    b.setBusCode(code);
                    b.setRouteCode("RESERVE_POOL");
                    b.setHomeHub(rm.getOriginCity());
                    b.setFleetStatus("RESERVE");
                    b.setBusName("Jagan Reserve " + rm.getOriginCity() + " #" + r);
                    b.setBusType("AC Semi-Sleeper (Reserve)");
                    b.setSource(rm.getOriginCity());
                    b.setDestination(rm.getDestinationCity());
                    b.setDepartureTime("22:30");
                    b.setArrivalTime("05:45");
                    b.setFare(rm.getBaseFareInr());
                    int seats = rm.getSeatsPerBus() != null ? rm.getSeatsPerBus() : 40;
                    b.setTotalSeats(seats);
                    b.setAvailableSeats(seats);
                    busRepository.save(b);
                }
            }
        }

        // 3. Seed 44 Drivers with Home Hub & Route Preferences (if fewer than 10 drivers exist)
        if (driverRepository.count() == 0) {
            String[] firstNames = {
                "Ramesh", "Suresh", "Anil", "Vijay", "Karthik", "Murugan", "Prakash", "Venkatesh",
                "Srinivas", "Rajesh", "Manoj", "Deepak", "Sathish", "Nagaraj", "Arjun", "Mahesh",
                "Harish", "Santosh", "Dinesh", "Ganesh", "Naveen", "Kiran", "Mohan", "Babu",
                "Selvam", "Ravi", "Balaji", "Ashok", "Prasad", "Lokesh", "Vamsi", "Raghu",
                "Shankar", "Surya", "Gopal", "Vikram", "Charan", "Pavan", "Madhan", "Thiru",
                "Sudheer", "Govind", "Chandra", "Vinod"
            };
            String[] lastNames = {
                "Kumar", "Naidu", "Reddy", "Gowda", "Pillai", "Rao", "Murthy", "Verma", "Nair", "Yadav", "Sharma"
            };
            String[][] routePairs = {
                {"Bengaluru", "Bengaluru -> Chennai, Chennai -> Bengaluru"},
                {"Chennai", "Chennai -> Bengaluru, Bengaluru -> Chennai"},
                {"Bengaluru", "Bengaluru -> Vijayawada, Vijayawada -> Bengaluru"},
                {"Vijayawada", "Vijayawada -> Bengaluru, Bengaluru -> Vijayawada"},
                {"Chennai", "Chennai -> Madurai, Madurai -> Chennai"},
                {"Madurai", "Madurai -> Chennai, Chennai -> Madurai"},
            };

            for (int i = 0; i < 44; i++) {
                String code = String.format("D-%03d", i + 1);
                String[] rp = routePairs[i % routePairs.length];
                Driver drv = new Driver();
                drv.setDriverCode(code);
                drv.setName(firstNames[i % firstNames.length] + " " + lastNames[i % lastNames.length]);
                drv.setPhone(String.format("98400%05d", 101 + i));
                drv.setLicenseNumber(String.format("KA-TN-%06d", 240100 + i));
                drv.setExperienceYears(4 + (i * 3) % 13);
                drv.setHomeHub(rp[0]);
                drv.setPreferredRoutes(rp[1]);
                drv.setStatus(i % 15 == 14 ? "Leave" : "Available");
                drv.setNotes(i >= 32 ? "Reserve / Standby Pool Driver" : "Primary Route Driver");
                driverRepository.save(drv);
            }
            System.out.println("✓ drivers table seeded with 44 route-preference drivers");
        }

        // 4. Ensure 14-day rolling per-date trip_schedules exist for active buses
        for (Bus bus : seededActiveBuses) {
            ensureSchedulesForBus(bus, 14, false);
        }

        // 5. Seed initial sample driver duties for today if driver_assignments is empty
        if (driverAssignmentRepository.count() == 0) {
            List<Driver> allDrivers = driverRepository.findAllByOrderByDriverCodeAsc();
            LocalDate today = LocalDate.now();
            int assigned = 0;
            for (Bus bus : seededActiveBuses) {
                if (assigned >= 12) break;
                for (Driver d : allDrivers) {
                    if ("Available".equalsIgnoreCase(d.getStatus())
                            && driverPrefersRoute(d, bus.getSource(), bus.getDestination())
                            && driverAssignmentRepository.findByDriverIdAndJourneyDate(d.getId(), today).isEmpty()) {
                        assignDriver(d.getId(), bus.getId(), today);
                        assigned++;
                        break;
                    }
                }
            }
            System.out.println("✓ Seeded " + assigned + " sample driver assignments for " + today);
        }
    }

    private int baseSlotIndex(String code) {
        try {
            String[] parts = code.split("-");
            return Integer.parseInt(parts[parts.length - 1]);
        } catch (Exception e) {
            return 1;
        }
    }
}
