package com.jagan.service;

import com.jagan.entity.*;
import com.jagan.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class PriceLockService {

    @Autowired
    private ManualPriceLockRepository manualPriceLockRepository;

    @Autowired
    private PricingHistoryLogRepository pricingHistoryLogRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private TripScheduleRepository tripScheduleRepository;

    @Autowired
    private RouteMasterRepository routeMasterRepository;

    public List<ManualPriceLock> getActiveLocks() {
        return manualPriceLockRepository.findByActiveTrueOrderByJourneyDateAscBusCodeAsc();
    }

    @Transactional
    public Map<String, Object> lockFare(Map<String, Object> payload) {
        if (payload == null) {
            throw new IllegalArgumentException("Lock request payload is required.");
        }
        String reason = payload.get("reason") != null ? String.valueOf(payload.get("reason")).trim() : "";
        if (reason.isBlank()) {
            throw new IllegalArgumentException("A reason is required to manually lock a fare (e.g. 'Match competitor price').");
        }
        if (!(payload.get("lockedFare") instanceof Number)) {
            throw new IllegalArgumentException("Locked fare amount is required.");
        }
        double lockedFare = Math.round(((Number) payload.get("lockedFare")).doubleValue());
        if (lockedFare <= 0) {
            throw new IllegalArgumentException("Locked fare must be greater than ₹0.");
        }
        String dateStr = payload.get("journeyDate") != null ? String.valueOf(payload.get("journeyDate")).trim() : "";
        if (dateStr.isBlank()) {
            throw new IllegalArgumentException("Journey date is required.");
        }
        LocalDate journeyDate = LocalDate.parse(dateStr);
        String lockedBy = payload.get("lockedBy") != null && !String.valueOf(payload.get("lockedBy")).isBlank()
                ? String.valueOf(payload.get("lockedBy")).trim()
                : "Admin";
        boolean applyToRoute = Boolean.TRUE.equals(payload.get("applyToRoute"));

        List<Bus> targetBuses = new ArrayList<>();
        if (!applyToRoute && payload.get("busId") instanceof Number) {
            Long busId = ((Number) payload.get("busId")).longValue();
            Bus bus = busRepository.findById(busId)
                    .orElseThrow(() -> new IllegalArgumentException("Selected bus not found."));
            targetBuses.add(bus);
        } else {
            String routeCode = payload.get("routeCode") != null ? String.valueOf(payload.get("routeCode")).trim() : "";
            RouteMaster rm = !routeCode.isBlank()
                    ? routeMasterRepository.findByRouteCode(routeCode.toUpperCase()).orElse(null)
                    : null;
            if (rm == null) {
                throw new IllegalArgumentException("Select a bus or route to apply the price lock.");
            }
            for (Bus b : busRepository.findAll()) {
                if (FleetService.sameCity(b.getSource(), rm.getOriginCity())
                        && FleetService.sameCity(b.getDestination(), rm.getDestinationCity())) {
                    targetBuses.add(b);
                }
            }
            if (targetBuses.isEmpty()) {
                throw new IllegalArgumentException("No buses found for route " + rm.getRouteCode() + ".");
            }
        }

        List<ManualPriceLock> savedLocks = new ArrayList<>();
        for (Bus bus : targetBuses) {
            ManualPriceLock lock = manualPriceLockRepository
                    .findByBusIdAndJourneyDate(bus.getId(), journeyDate)
                    .orElseGet(ManualPriceLock::new);

            Double previousFare = (lock.getId() != null && Boolean.TRUE.equals(lock.getActive()))
                    ? lock.getLockedFare()
                    : bus.getFare();

            lock.setBusId(bus.getId());
            lock.setBusCode(bus.getBusCode());
            lock.setBusName(bus.getBusName());
            lock.setRouteCode(bus.getRouteCode());
            lock.setRouteLabel(FleetService.formatRoute(bus.getSource(), bus.getDestination()));
            lock.setJourneyDate(journeyDate);
            lock.setPreviousFare(previousFare);
            lock.setLockedFare(lockedFare);
            lock.setReason(reason);
            lock.setLockedBy(lockedBy);
            lock.setLockedAt(LocalDateTime.now());
            lock.setActive(Boolean.TRUE);
            savedLocks.add(manualPriceLockRepository.save(lock));

            // Keep matching TripSchedule fare in sync if scheduled
            tripScheduleRepository.findByBusIdAndJourneyDate(bus.getId(), journeyDate).ifPresent(ts -> {
                ts.setFare(lockedFare);
                tripScheduleRepository.save(ts);
            });

            // Record immutable audit trail row
            PricingHistoryLog audit = new PricingHistoryLog();
            audit.setBusId(bus.getId());
            audit.setBusName(bus.getBusName());
            audit.setRoute(bus.getSource() + " - " + bus.getDestination());
            audit.setTravelDate(journeyDate.toString());
            audit.setBaseFare(bus.getFare());
            audit.setPreviousFare(previousFare);
            audit.setFinalFare(lockedFare);
            audit.setAppliedSurges("Manual Lock (" + reason + ")");
            audit.setAppliedDiscounts("");
            audit.setChangeType("MANUAL_LOCK");
            audit.setChangeReason(reason);
            audit.setChangedBy(lockedBy);
            audit.setPricingTimestamp(LocalDateTime.now());
            pricingHistoryLogRepository.save(audit);
        }

        String message = savedLocks.size() == 1
                ? "Locked fare at ₹" + Math.round(lockedFare) + " for " + savedLocks.get(0).getBusName() + " on " + journeyDate + "."
                : "Locked fare at ₹" + Math.round(lockedFare) + " across " + savedLocks.size() + " buses on " + journeyDate + ".";

        return Map.of(
                "status", "LOCKED",
                "message", message,
                "count", savedLocks.size(),
                "locks", savedLocks
        );
    }

    @Transactional
    public Map<String, Object> unlockFare(Long lockId) {
        ManualPriceLock lock = manualPriceLockRepository.findById(lockId)
                .orElseThrow(() -> new IllegalArgumentException("Price lock record not found."));

        double lockedVal = lock.getLockedFare();
        Double restoredFare = lock.getPreviousFare();
        if (restoredFare == null) {
            restoredFare = busRepository.findById(lock.getBusId()).map(Bus::getFare).orElse(lockedVal);
        }

        lock.setActive(Boolean.FALSE);
        manualPriceLockRepository.save(lock);

        final Double restoreVal = restoredFare;
        tripScheduleRepository.findByBusIdAndJourneyDate(lock.getBusId(), lock.getJourneyDate()).ifPresent(ts -> {
            ts.setFare(restoreVal);
            tripScheduleRepository.save(ts);
        });

        PricingHistoryLog audit = new PricingHistoryLog();
        audit.setBusId(lock.getBusId());
        audit.setBusName(lock.getBusName());
        audit.setRoute(lock.getRouteLabel() != null ? lock.getRouteLabel().replace(" -> ", " - ") : "");
        audit.setTravelDate(lock.getJourneyDate().toString());
        audit.setBaseFare(restoredFare);
        audit.setPreviousFare(lockedVal);
        audit.setFinalFare(restoredFare);
        audit.setAppliedSurges("");
        audit.setAppliedDiscounts("Manual Lock Removed (Restored Auto Rules)");
        audit.setChangeType("MANUAL_UNLOCK");
        audit.setChangeReason("Unlocked fare (was: " + lock.getReason() + ")");
        audit.setChangedBy("Admin");
        audit.setPricingTimestamp(LocalDateTime.now());
        pricingHistoryLogRepository.save(audit);

        return Map.of(
                "status", "UNLOCKED",
                "message", "Unlocked fare for " + lock.getBusName() + " on " + lock.getJourneyDate() + " (auto pricing resumed).",
                "id", lockId
        );
    }

    public List<PricingHistoryLog> getPriceHistory(String changeType, String routeFilter, String travelDate, String query) {
        List<PricingHistoryLog> recent = pricingHistoryLogRepository.findTop200ByOrderByPricingTimestampDescIdDesc();
        List<PricingHistoryLog> filtered = new ArrayList<>();
        String q = query != null ? query.trim().toLowerCase() : "";
        String rFilter = routeFilter != null ? routeFilter.trim().toLowerCase() : "";
        String typeFilter = changeType != null ? changeType.trim().toUpperCase() : "ALL";
        String dtFilter = travelDate != null ? travelDate.trim() : "";

        for (PricingHistoryLog log : recent) {
            String rowType = log.getChangeType() != null ? log.getChangeType().toUpperCase() : "AUTO_RULE";
            if (!"ALL".equals(typeFilter) && !rowType.equals(typeFilter)) continue;

            if (!dtFilter.isEmpty() && (log.getTravelDate() == null || !dtFilter.equals(log.getTravelDate()))) continue;

            String routeStr = log.getRoute() != null ? log.getRoute().toLowerCase().replace("->", "-").replace("bengaluru", "bangalore") : "";
            if (!rFilter.isEmpty() && !"all".equals(rFilter)) {
                String rfNorm = rFilter.replace("->", "-").replace("➔", "-").replace("bengaluru", "bangalore");
                if (!routeStr.contains(rfNorm)) continue;
            }

            if (!q.isEmpty()) {
                String hay = (String.valueOf(log.getBusName()) + " "
                        + String.valueOf(log.getRoute()) + " "
                        + String.valueOf(log.getChangeReason()) + " "
                        + String.valueOf(log.getChangedBy()) + " "
                        + String.valueOf(log.getAppliedSurges()) + " "
                        + String.valueOf(log.getAppliedDiscounts())).toLowerCase();
                if (!hay.contains(q)) continue;
            }
            filtered.add(log);
        }
        return filtered;
    }
}
