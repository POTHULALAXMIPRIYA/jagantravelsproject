package com.jagan.service;

import com.jagan.dto.FestivalResponse;
import com.jagan.dto.PricingContextDTO;
import com.jagan.entity.Bus;
import com.jagan.entity.ManualPriceLock;
import com.jagan.entity.PricingRuleConfig;
import com.jagan.entity.PricingHistoryLog;
import com.jagan.entity.RouteMaster;
import com.jagan.repository.ManualPriceLockRepository;
import com.jagan.repository.PricingRuleConfigRepository;
import com.jagan.repository.PricingHistoryLogRepository;
import com.jagan.repository.RouteMasterRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class PricingService {

    @Autowired
    private FestivalService festivalService;

    @Autowired
    private PricingRuleConfigRepository pricingRuleConfigRepository;

    @Autowired
    private PricingHistoryLogRepository pricingHistoryLogRepository;

    @Autowired(required = false)
    private RouteMasterRepository routeMasterRepository;

    @Autowired(required = false)
    private ManualPriceLockRepository manualPriceLockRepository;

    public FareBreakdown calculateFare(Bus bus, String travelDate, LocalTime boardingTime) {
        return calculateFare(bus, travelDate, boardingTime, new PricingContextDTO());
    }

    public FareBreakdown calculateFare(Bus bus, String travelDate, LocalTime boardingTime, PricingContextDTO context) {
        double baseFare = bus.getFare();
        LocalDate date = parseDate(travelDate);

        // Feature 6: Manual Price Lock overrides auto rules when active for this bus & date
        if (manualPriceLockRepository != null && bus.getId() != null && bus.getId() > 0) {
            try {
                java.util.Optional<ManualPriceLock> lockOpt =
                        manualPriceLockRepository.findByBusIdAndJourneyDateAndActiveTrue(bus.getId(), date);
                if (lockOpt.isPresent()) {
                    ManualPriceLock lock = lockOpt.get();
                    double lockedFare = Math.round(lock.getLockedFare());
                    String lockReason = "Manual Price Lock: ₹" + Math.round(lockedFare)
                            + (lock.getReason() != null && !lock.getReason().isBlank() ? " (" + lock.getReason() + ")" : "");
                    return new FareBreakdown(baseFare, 0.0, 0.0, lockedFare, lockReason,
                            50.0, 0.0, false, 0.0, 0.0, 0.0, 0.0);
                }
            } catch (Exception ignored) {
            }
        }

        // Fetch Route-Wise Limits & Auto Rules if configured on route_master
        RouteMaster matchedRouteRule = resolveRouteRule(bus.getSource(), bus.getDestination());
        boolean routeAutoEnabled = matchedRouteRule == null || !Boolean.FALSE.equals(matchedRouteRule.getAutoRulesEnabled());

        // Fetch Rule Configurations from DB for Admin Rules
        boolean earlyBirdActive = getRuleActive("Early Bird Discounts", true);
        double earlyBirdConfigPct = matchedRouteRule != null && matchedRouteRule.getEarlyBirdDiscountPct() != null
                ? matchedRouteRule.getEarlyBirdDiscountPct()
                : getRulePct("Early Bird Discounts", 20.0);

        boolean groupActive = getRuleActive("Group Booking Discounts", true);
        double groupConfigPct = getRulePct("Group Booking Discounts", 15.0);

        boolean loyaltyActive = getRuleActive("Loyalty Rewards", true);
        double loyaltyConfigPct = getRulePct("Loyalty Rewards", 15.0);

        boolean seasonalActive = getRuleActive("Seasonal Pricing", true);
        double seasonalConfigPct = getRulePct("Seasonal Pricing", 15.0);

        boolean lowOccupancyActive = getRuleActive("Low Occupancy Discounts", true);
        double lowOccupancyConfigPct = matchedRouteRule != null && matchedRouteRule.getLowLoadDiscountPct() != null
                ? matchedRouteRule.getLowLoadDiscountPct()
                : getRulePct("Low Occupancy Discounts", 20.0);

        boolean demandScoreActive = getRuleActive("Demand Score Pricing", true);
        double demandScoreConfigPct = getRulePct("Demand Score Pricing", 10.0);

        boolean bookingVelocityActive = getRuleActive("Booking Velocity Pricing", true);
        double bookingVelocityConfigPct = getRulePct("Booking Velocity Pricing", 15.0);

        boolean flashSaleActive = getRuleActive("Flash Sales", true);
        double flashSaleConfigPct = getRulePct("Flash Sales", 25.0);

        double routeScarcityPct = matchedRouteRule != null && matchedRouteRule.getScarcitySurgePct() != null
                ? matchedRouteRule.getScarcitySurgePct()
                : 15.0;

        List<String> surgesApplied = new ArrayList<>();
        List<String> discountsApplied = new ArrayList<>();

        // 1. Dynamic Pricing & 2. Real-Time Pricing (Merged in sequence)
        double currentFare = baseFare;
        double totalSurgePct = 0.0;
        double totalDiscountPct = 0.0;

        // 3. Search Based (Demand Score) Pricing
        double demandScoreVal = 50.0;
        if (context.getDemandScore() != null) {
            demandScoreVal = context.getDemandScore();
        } else {
            // Calculate demand score: 40% Searches + 30% Bookings + 20% Occupancy + 10% Selections
            double searchesVal = context.getSearchCounts() != null ? context.getSearchCounts() : 10.0;
            double bookingsVal = context.getBookingCounts() != null ? context.getBookingCounts() : 5.0;
            double occupancyPctVal = context.getOccupancyPercentage() != null ? context.getOccupancyPercentage() : 30.0;
            double selectionsVal = context.getSeatSelections() != null ? context.getSeatSelections() : 3.0;

            demandScoreVal = (0.40 * searchesVal) + (0.30 * bookingsVal) + (0.20 * occupancyPctVal) + (0.10 * selectionsVal);
        }

        if (demandScoreActive) {
            if (demandScoreVal >= 80) {
                totalSurgePct += demandScoreConfigPct; // Default +10%
                surgesApplied.add("Demand Score Surge (" + demandScoreConfigPct + "%)");
            } else if (demandScoreVal >= 60) {
                totalSurgePct += (demandScoreConfigPct / 2.0); // Default +5%
                surgesApplied.add("Demand Score Surge (" + (demandScoreConfigPct / 2.0) + "%)");
            }
        }

        // 4. Booking Velocity Pricing
        double velocityRatioVal = 0.0;
        if (context.getVelocityRatio() != null) {
            velocityRatioVal = context.getVelocityRatio();
        } else {
            // Simulate/calculate from recent bookings count in last 15/30 minutes
            double recentBookings = context.getBookingCounts() != null ? context.getBookingCounts() : 0.0;
            double totalSeatsVal = bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 36.0;
            velocityRatioVal = (recentBookings / totalSeatsVal) * 100.0;
        }

        if (bookingVelocityActive) {
            if (velocityRatioVal >= 50.0) {
                totalSurgePct += bookingVelocityConfigPct; // Default +15%
                surgesApplied.add("Booking Velocity Surge (" + bookingVelocityConfigPct + "%)");
            } else if (velocityRatioVal >= 20.0) {
                totalSurgePct += (bookingVelocityConfigPct / 3.0); // Default +5%
                surgesApplied.add("Booking Velocity Surge (" + Math.round(bookingVelocityConfigPct / 3.0) + "%)");
            }
        }

        // 5. Time-Based Pricing & Per-Date Seat Capacity
        double timeDiscountVal = 0.0;
        LocalDate today = LocalDate.now();
        int totalSeats = context.getTotalSeatsForDate() != null && context.getTotalSeatsForDate() > 0
                ? context.getTotalSeatsForDate()
                : (bus.getTotalSeats() > 0 ? bus.getTotalSeats() : 36);
        int availableSeats;
        if (context.getAvailableSeatsForDate() != null) {
            availableSeats = Math.max(0, context.getAvailableSeatsForDate());
        } else if (context.getOccupancyPercentage() != null) {
            int bookedFromPct = (int) Math.round((context.getOccupancyPercentage() / 100.0) * totalSeats);
            availableSeats = Math.max(0, totalSeats - bookedFromPct);
        } else {
            availableSeats = Math.max(0, bus.getAvailableSeats());
        }
        double occupancyRate = (double) (totalSeats - availableSeats) / totalSeats;
        double occupancyPercentageVal = occupancyRate * 100.0;

        if (date.isEqual(today) && availableSeats > 10) {
            LocalTime now = LocalTime.now();
            LocalTime depTime = boardingTime != null ? boardingTime : parseTime(bus.getDepartureTime());
            if (now.isBefore(depTime)) {
                double hoursRemaining = Duration.between(now, depTime).toMinutes() / 60.0;
                if (hoursRemaining > 0 && hoursRemaining <= 8.0) {
                    double timeScore = (8.0 - hoursRemaining) / 8.0; // 0.0 → 1.0

                    if (occupancyRate < 0.50) {
                        timeDiscountVal = timeScore * 15.0; // max 15% discount
                        totalDiscountPct += timeDiscountVal;
                        discountsApplied.add("Time Decay Discount (" + Math.round(timeDiscountVal) + "%)");
                    } else {
                        double occupancyScore = (occupancyRate - 0.50) / 0.50; // 0.0 → 1.0
                        double combinedScore = (occupancyScore + timeScore) / 2.0;
                        timeDiscountVal = combinedScore * 30.0; // max 30% discount
                        totalDiscountPct += timeDiscountVal;
                        discountsApplied.add("Combined Time-Occupancy Discount (" + Math.round(timeDiscountVal) + "%)");
                    }
                }
            }
        }

        // 6. Weekend Pricing
        double weekendPct = 0.0;
        switch (date.getDayOfWeek()) {
            case WEDNESDAY: weekendPct = 2.0; break;
            case THURSDAY:  weekendPct = 3.0; break;
            case FRIDAY:    weekendPct = 5.0; break;
            case SATURDAY:  weekendPct = 8.0; break;
            case SUNDAY:    weekendPct = 12.0; break;
            default:        weekendPct = 0.0; break;
        }
        if (weekendPct > 0.0) {
            totalSurgePct += weekendPct;
            surgesApplied.add("Weekend Surge (" + weekendPct + "%)");
        }

        // 7. Festival Pricing
        double festivalPct = 0.0;
        boolean isFestivalDay = false;
        try {
            FestivalResponse festResponse = festivalService.getFestivalDetails(bus.getSource(), bus.getDestination(), date);
            if (festResponse != null && festResponse.isFestivalAvailable()) {
                festivalPct = festResponse.getDynamicPricePercentage();
                isFestivalDay = true;
            }
        } catch (Exception e) {
            System.err.println("Error fetching festival details: " + e.getMessage());
        }
        if (festivalPct > 0.0) {
            totalSurgePct += festivalPct;
            surgesApplied.add("Festival Surge (" + festivalPct + "%)");
        }

        // 8. Seasonal Pricing
        if (seasonalActive) {
            double seasonalPct = 0.0;
            int month = date.getMonthValue();
            int dayOfMonth = date.getDayOfMonth();
            
            // Summer Holidays: Apr 1 - Jun 15 (+10%)
            if ((month == 4) || (month == 5) || (month == 6 && dayOfMonth <= 15)) {
                seasonalPct = (seasonalConfigPct / 1.5); // Default +10%
                surgesApplied.add("Summer Holiday Surge (" + Math.round(seasonalPct) + "%)");
            }
            // Christmas Holidays: Dec 15 - Jan 5 (+15%)
            else if ((month == 12 && dayOfMonth >= 15) || (month == 1 && dayOfMonth <= 5)) {
                seasonalPct = seasonalConfigPct; // Default +15%
                surgesApplied.add("Christmas Holiday Surge (" + Math.round(seasonalPct) + "%)");
            }
            // Vacation Seasons: Oct 1 - Nov 15 (+10%)
            else if ((month == 10) || (month == 11 && dayOfMonth <= 15)) {
                seasonalPct = (seasonalConfigPct / 1.5); // Default +10%
                surgesApplied.add("Vacation Season Surge (" + Math.round(seasonalPct) + "%)");
            }
            totalSurgePct += seasonalPct;
        }

        // 9. Seat Scarcity Pricing (Route-Aware % + Scarcity Curve)
        double seatSurcharge = 0.0;
        if (routeAutoEnabled && routeScarcityPct > 0) {
            double scarcityAppliedPct = 0.0;
            if (availableSeats <= 2) {
                scarcityAppliedPct = routeScarcityPct * 1.4;
            } else if (availableSeats <= 5) {
                scarcityAppliedPct = routeScarcityPct;
            } else if (availableSeats <= 10) {
                scarcityAppliedPct = routeScarcityPct * 0.4;
            }
            if (scarcityAppliedPct > 0) {
                if (matchedRouteRule != null) {
                    totalSurgePct += scarcityAppliedPct;
                    surgesApplied.add("Seat Scarcity (" + availableSeats + " left, +" + Math.round(scarcityAppliedPct) + "%)");
                } else {
                    seatSurcharge = availableSeats <= 2 ? 150.0 : (availableSeats <= 5 ? 100.0 : 50.0);
                    surgesApplied.add("Seat Scarcity Surcharge (₹" + Math.round(seatSurcharge) + ")");
                }
            }
        }

        // 10. Low Occupancy Discounts (Apply ONLY on normal days: Not weekend/festival/high-demand)
        boolean isWeekendDay = (date.getDayOfWeek() == java.time.DayOfWeek.FRIDAY || date.getDayOfWeek() == java.time.DayOfWeek.SATURDAY || date.getDayOfWeek() == java.time.DayOfWeek.SUNDAY);
        boolean isHighDemandRoute = demandScoreVal >= 80.0;
        
        // Flash Sale conditions check: Departure <= 3 hours, Occupancy < 20%, Not festival/weekend
        boolean isFlashSaleTriggered = false;
        double hoursRemainingToDep = 999.0;
        if (date.isEqual(today)) {
            LocalTime now = LocalTime.now();
            LocalTime depTime = parseTime(bus.getDepartureTime());
            if (now.isBefore(depTime)) {
                hoursRemainingToDep = Duration.between(now, depTime).toMinutes() / 60.0;
            }
        }
        
        if (flashSaleActive && hoursRemainingToDep <= 3.0 && occupancyPercentageVal < 20.0 && !isFestivalDay && !isWeekendDay) {
            isFlashSaleTriggered = true;
        }

        if (routeAutoEnabled && lowOccupancyActive && !isWeekendDay && !isFestivalDay && !isHighDemandRoute && !isFlashSaleTriggered) {
            double lowOccupancyDiscountPct = 0.0;
            if (occupancyPercentageVal < 20.0) {
                lowOccupancyDiscountPct = lowOccupancyConfigPct; // Default 20%
                discountsApplied.add("Low Occupancy Discount (" + lowOccupancyConfigPct + "%)");
            } else if (occupancyPercentageVal < 30.0) {
                lowOccupancyDiscountPct = lowOccupancyConfigPct * 0.75; // Default 15%
                discountsApplied.add("Low Occupancy Discount (" + Math.round(lowOccupancyConfigPct * 0.75) + "%)");
            } else if (occupancyPercentageVal < 40.0) {
                lowOccupancyDiscountPct = lowOccupancyConfigPct * 0.50; // Default 10%
                discountsApplied.add("Low Occupancy Discount (" + Math.round(lowOccupancyConfigPct * 0.50) + "%)");
            }
            totalDiscountPct += lowOccupancyDiscountPct;
        }

        // 11. Early Bird Discounts
        if (routeAutoEnabled && earlyBirdActive && earlyBirdConfigPct > 0) {
            long daysBefore = ChronoUnit.DAYS.between(today, date);
            double earlyBirdDiscountPct = 0.0;
            if (daysBefore >= 60) {
                earlyBirdDiscountPct = earlyBirdConfigPct; // Default 20%
                discountsApplied.add("Early Bird Discount (" + earlyBirdDiscountPct + "%)");
            } else if (daysBefore >= 45) {
                earlyBirdDiscountPct = earlyBirdConfigPct * 0.75; // Default 15%
                discountsApplied.add("Early Bird Discount (" + (earlyBirdConfigPct * 0.75) + "%)");
            } else if (daysBefore >= 30) {
                earlyBirdDiscountPct = earlyBirdConfigPct * 0.50; // Default 10%
                discountsApplied.add("Early Bird Discount (" + (earlyBirdConfigPct * 0.50) + "%)");
            } else if (daysBefore >= 15) {
                earlyBirdDiscountPct = earlyBirdConfigPct * 0.25; // Default 5%
                discountsApplied.add("Early Bird Discount (" + (earlyBirdConfigPct * 0.25) + "%)");
            }
            totalDiscountPct += earlyBirdDiscountPct;
        }

        // 12. Group Booking Discounts
        int passengerCountVal = context.getPassengerCount() != null ? context.getPassengerCount() : 1;
        if (groupActive && passengerCountVal >= 4) {
            double groupDiscountPct = 0.0;
            if (passengerCountVal >= 10) {
                groupDiscountPct = groupConfigPct; // Default 15%
                discountsApplied.add("Group Discount (" + groupDiscountPct + "%)");
            } else if (passengerCountVal >= 6) {
                groupDiscountPct = groupConfigPct * 0.67; // Default 10%
                discountsApplied.add("Group Discount (" + Math.round(groupConfigPct * 0.67) + "%)");
            } else {
                groupDiscountPct = groupConfigPct * 0.33; // Default 5%
                discountsApplied.add("Group Discount (" + Math.round(groupConfigPct * 0.33) + "%)");
            }
            totalDiscountPct += groupDiscountPct;
        }

        // 13. Loyalty Rewards
        String loyaltyLevelVal = context.getLoyaltyLevel() != null ? context.getLoyaltyLevel() : "Bronze";
        if (loyaltyActive) {
            double loyaltyDiscountPct = 0.0;
            if ("Platinum".equalsIgnoreCase(loyaltyLevelVal)) {
                loyaltyDiscountPct = loyaltyConfigPct; // Default 15%
                discountsApplied.add("Loyalty Platinum Discount (" + loyaltyDiscountPct + "%)");
            } else if ("Gold".equalsIgnoreCase(loyaltyLevelVal)) {
                loyaltyDiscountPct = loyaltyConfigPct * 0.67; // Default 10%
                discountsApplied.add("Loyalty Gold Discount (" + Math.round(loyaltyConfigPct * 0.67) + "%)");
            } else if ("Silver".equalsIgnoreCase(loyaltyLevelVal)) {
                loyaltyDiscountPct = loyaltyConfigPct * 0.33; // Default 5%
                discountsApplied.add("Loyalty Silver Discount (" + Math.round(loyaltyConfigPct * 0.33) + "%)");
            }
            totalDiscountPct += loyaltyDiscountPct;
        }

        // 14. Flash Sales (Overrides Low Occupancy Discounts if active)
        if (isFlashSaleTriggered) {
            totalDiscountPct += flashSaleConfigPct; // Default 25%
            discountsApplied.add("Flash Sale Discount (" + flashSaleConfigPct + "%)");
        }

        // --- Apply System Limit Safeguards (Fare Protection Rules) ---
        // Maximum Surge Cap: +50%
        if (totalSurgePct > 50.0) {
            totalSurgePct = 50.0;
        }
        // Maximum Discount Cap: -40%
        if (totalDiscountPct > 40.0) {
            totalDiscountPct = 40.0;
        }

        // Calculate subtotal before flat surcharges
        double effectiveBaseFare = (matchedRouteRule != null && matchedRouteRule.getBaseFareInr() != null && baseFare <= 0)
                ? matchedRouteRule.getBaseFareInr()
                : baseFare;
        double rateModifier = routeAutoEnabled ? (1.0 + (totalSurgePct / 100.0) - (totalDiscountPct / 100.0)) : 1.0;
        double modifiedFare = effectiveBaseFare * rateModifier;

        // Apply seat scarcity surcharge after percentage caps
        double subFare = modifiedFare + (routeAutoEnabled ? seatSurcharge : 0.0);

        // Route-wise strict Fare Protection Bounds (fallback to 70%..150% if no RouteMaster rule)
        double minLimit = (matchedRouteRule != null && matchedRouteRule.getMinFareInr() != null && matchedRouteRule.getMinFareInr() > 0)
                ? matchedRouteRule.getMinFareInr()
                : effectiveBaseFare * 0.70;
        double maxLimit = (matchedRouteRule != null && matchedRouteRule.getMaxFareInr() != null && matchedRouteRule.getMaxFareInr() >= minLimit)
                ? matchedRouteRule.getMaxFareInr()
                : effectiveBaseFare * 1.50;
        double protectedFare = Math.min(maxLimit, Math.max(minLimit, subFare));
        double finalFare = Math.round(protectedFare);

        // Build Explanation
        List<String> explanationsList = new ArrayList<>();
        if (matchedRouteRule != null && !routeAutoEnabled) {
            explanationsList.add("Fixed Base Fare (" + matchedRouteRule.getRouteCode() + " auto-rules paused)");
        } else {
            if (!surgesApplied.isEmpty()) explanationsList.add("Surges: " + String.join(", ", surgesApplied));
            if (!discountsApplied.isEmpty()) explanationsList.add("Discounts: " + String.join(", ", discountsApplied));
            if (seatSurcharge > 0) explanationsList.add("Surcharge: +₹" + Math.round(seatSurcharge));
            if (matchedRouteRule != null && subFare > maxLimit) {
                explanationsList.add("Capped at Route Max ₹" + Math.round(maxLimit));
            } else if (matchedRouteRule != null && subFare < minLimit) {
                explanationsList.add("Protected at Route Min ₹" + Math.round(minLimit));
            }
        }
        String pricingReason = explanationsList.isEmpty() ? "Standard Price" : String.join(" | ", explanationsList);

        // Audit Log Writing (Skip simulation & duplicate unchanged fares so history stays readable)
        if (context.getAdminSimulationStatus() == null || !context.getAdminSimulationStatus()) {
            try {
                List<PricingHistoryLog> lastList = bus.getId() != null
                        ? pricingHistoryLogRepository.findTop1ByBusIdAndTravelDateOrderByPricingTimestampDescIdDesc(bus.getId(), travelDate)
                        : java.util.Collections.emptyList();
                PricingHistoryLog lastEntry = (lastList != null && !lastList.isEmpty()) ? lastList.get(0) : null;
                boolean unchanged = lastEntry != null && lastEntry.getFinalFare() != null
                        && Math.abs(lastEntry.getFinalFare() - finalFare) < 0.5;
                if (!unchanged) {
                    PricingHistoryLog log = new PricingHistoryLog();
                    log.setBusId(bus.getId());
                    log.setBusName(bus.getBusName());
                    log.setRoute(bus.getSource() + " - " + bus.getDestination());
                    log.setTravelDate(travelDate);
                    log.setBaseFare(baseFare);
                    log.setPreviousFare(lastEntry != null ? lastEntry.getFinalFare() : baseFare);
                    log.setOccupancyPercentage(occupancyPercentageVal);
                    log.setDemandScore(demandScoreVal);
                    log.setVelocityRatio(velocityRatioVal);
                    log.setAppliedSurges(String.join(", ", surgesApplied));
                    log.setAppliedDiscounts(String.join(", ", discountsApplied));
                    log.setFinalFare(finalFare);
                    log.setChangeType("AUTO_RULE");
                    log.setChangeReason(pricingReason);
                    log.setChangedBy("Auto Pricing");
                    log.setPricingTimestamp(LocalDateTime.now());
                    pricingHistoryLogRepository.save(log);
                }
            } catch (Exception logErr) {
                System.err.println("Failed to log pricing history audit: " + logErr.getMessage());
            }
        }
        double festivalIncrease = Math.round(baseFare * festivalPct / 100.0);
        double weekendIncrease = Math.round(baseFare * weekendPct / 100.0);
        double timeDiscount = Math.round(baseFare * timeDiscountVal / 100.0);

        return new FareBreakdown(baseFare, totalSurgePct, totalDiscountPct, finalFare, pricingReason, demandScoreVal, velocityRatioVal, isFlashSaleTriggered, festivalIncrease, weekendIncrease, timeDiscount, seatSurcharge);
    }

    private RouteMaster resolveRouteRule(String source, String destination) {
        if (routeMasterRepository == null || source == null || destination == null) {
            return null;
        }
        try {
            List<RouteMaster> active = routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc();
            if (active != null) {
                for (RouteMaster rm : active) {
                    if (FleetService.sameCity(rm.getOriginCity(), source)
                            && FleetService.sameCity(rm.getDestinationCity(), destination)) {
                        return rm;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private boolean getRuleActive(String ruleName, boolean defaultVal) {
        try {
            return pricingRuleConfigRepository.findByRuleName(ruleName)
                    .map(PricingRuleConfig::getActive)
                    .orElse(defaultVal);
        } catch (Exception e) {
            return defaultVal;
        }
    }

    private double getRulePct(String ruleName, double defaultVal) {
        try {
            return pricingRuleConfigRepository.findByRuleName(ruleName)
                    .map(PricingRuleConfig::getPercentage)
                    .orElse(defaultVal);
        } catch (Exception e) {
            return defaultVal;
        }
    }

    private LocalDate parseDate(String travelDate) {
        try {
            if (travelDate.contains("-")) {
                String[] parts = travelDate.split("-");
                if (parts[0].length() == 4) {
                    return LocalDate.parse(travelDate);
                } else {
                    return LocalDate.of(Integer.parseInt(parts[2]), Integer.parseInt(parts[1]), Integer.parseInt(parts[0]));
                }
            }
            return LocalDate.parse(travelDate);
        } catch (Exception e) {
            return LocalDate.now();
        }
    }

    private LocalTime parseTime(String timeStr) {
        try {
            if (timeStr == null || timeStr.trim().isEmpty()) return LocalTime.of(20, 0);
            String cleanTime = timeStr.trim();
            if (cleanTime.toLowerCase().contains("pm") || cleanTime.toLowerCase().contains("am")) {
                DateTimeFormatter f = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH);
                return LocalTime.parse(cleanTime, f);
            }
            return LocalTime.parse(cleanTime);
        } catch (Exception e) {
            return LocalTime.of(20, 0);
        }
    }

    public static class FareBreakdown {
        public final double baseFare;
        public final double totalSurgePct;
        public final double totalDiscountPct;
        public final double finalFare;
        public final String pricingReason;
        public final double demandScore;
        public final double velocityRatio;
        public final boolean isFlashSale;
        public final double festivalIncrease;
        public final double weekendIncrease;
        public final double timeDiscount;
        public final double seatSurcharge;

        public FareBreakdown(double baseFare, double totalSurgePct, double totalDiscountPct, double finalFare, String pricingReason, double demandScore, double velocityRatio, boolean isFlashSale, double festivalIncrease, double weekendIncrease, double timeDiscount, double seatSurcharge) {
            this.baseFare = baseFare;
            this.totalSurgePct = totalSurgePct;
            this.totalDiscountPct = totalDiscountPct;
            this.finalFare = finalFare;
            this.pricingReason = pricingReason;
            this.demandScore = demandScore;
            this.velocityRatio = velocityRatio;
            this.isFlashSale = isFlashSale;
            this.festivalIncrease = festivalIncrease;
            this.weekendIncrease = weekendIncrease;
            this.timeDiscount = timeDiscount;
            this.seatSurcharge = seatSurcharge;
        }
    }
}
