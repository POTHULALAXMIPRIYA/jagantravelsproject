package com.jagan.service;

import com.jagan.entity.Booking;
import com.jagan.entity.FrequencyOffer;
import com.jagan.entity.RouteMaster;
import com.jagan.entity.User;
import com.jagan.repository.BookingRepository;
import com.jagan.repository.FrequencyOfferRepository;
import com.jagan.repository.RouteMasterRepository;
import com.jagan.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class FrequencyOfferService {

    private static final Set<String> VALID_RULE_TYPES = Set.of(
            "FIRST_TIME", "RECENT_FREQUENCY", "MILESTONE", "WIN_BACK", "ALL"
    );

    @Autowired
    private FrequencyOfferRepository offerRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired(required = false)
    private RouteMasterRepository routeMasterRepository;

    public void seedDefaultOffersIfEmpty() {
        if (offerRepository.count() > 0) {
            return;
        }
        List<FrequencyOffer> defaults = List.of(
                buildDefaultOffer("WELCOME100", "First Ride Welcome",
                        "₹100 OFF on your very first booking with Jagan Travels",
                        "FIRST_TIME", 0, 0, 0, 30, "FLAT", 100.0, null, 500.0, null),
                buildDefaultOffer("FREQ3TRIP", "Frequent Traveler Bonus",
                        "₹150 OFF unlocked when you book 3+ trips within 30 days",
                        "RECENT_FREQUENCY", 0, null, 3, 30, "FLAT", 150.0, null, 500.0, null),
                buildDefaultOffer("SILVER5", "Silver Milestone Reward",
                        "₹120 OFF for completing 5+ lifetime trips (Silver Tier)",
                        "MILESTONE", 5, null, 0, 30, "FLAT", 120.0, null, 600.0, null),
                buildDefaultOffer("GOLD10", "Gold Frequent Flyer",
                        "10% OFF (up to ₹250) after 10+ trips (Gold Tier)",
                        "MILESTONE", 10, null, 0, 30, "PERCENT", 10.0, 250.0, 600.0, null),
                buildDefaultOffer("PLATINUM20", "Platinum VIP Saver",
                        "15% OFF (up to ₹350) for our top riders with 20+ trips",
                        "MILESTONE", 20, null, 0, 30, "PERCENT", 15.0, 350.0, 600.0, null),
                buildDefaultOffer("COMEBACK150", "We Miss You Comeback",
                        "₹150 OFF for returning travelers who haven't booked in 45+ days",
                        "WIN_BACK", 1, null, 0, 45, "FLAT", 150.0, null, 600.0, null),
                buildDefaultOffer("JAGAN50", "Flat Saver Offer",
                        "Flat ₹50 OFF on any bus booking above ₹400",
                        "ALL", 0, null, 0, 30, "FLAT", 50.0, null, 400.0, null)
        );
        offerRepository.saveAll(defaults);
        System.out.println("✓ Seeded " + defaults.size() + " booking-frequency offer rules.");
    }

    private FrequencyOffer buildDefaultOffer(String code, String title, String desc, String ruleType,
                                             int minTotal, Integer maxTotal, int minRecent, int lookbackDays,
                                             String discountType, double discountVal, Double maxDiscount,
                                             double minFare, String routeCode) {
        FrequencyOffer o = new FrequencyOffer();
        o.setOfferCode(code);
        o.setTitle(title);
        o.setDescription(desc);
        o.setRuleType(ruleType);
        o.setMinTotalTrips(minTotal);
        o.setMaxTotalTrips(maxTotal);
        o.setMinRecentTrips(minRecent);
        o.setLookbackDays(lookbackDays);
        o.setDiscountType(discountType);
        o.setDiscountValue(discountVal);
        o.setMaxDiscountInr(maxDiscount);
        o.setMinFareInr(minFare);
        o.setRouteCode(routeCode);
        o.setActive(true);
        return o;
    }

    public Map<String, Object> getUserOffers(Long userId, Double fare, String source, String destination) {
        List<Booking> activeBookings = loadValidUserBookings(userId);
        Map<String, Object> userStats = buildUserFrequencyStats(userId, activeBookings);

        Map<String, RouteMaster> routeByCode = loadRouteMap();
        String targetRouteCode = resolveRouteCode(source, destination, routeByCode.values());

        List<FrequencyOffer> activeRules = offerRepository.findByActiveTrueOrderByIdAsc();
        List<Map<String, Object>> unlockedOffers = new ArrayList<>();
        List<Map<String, Object>> lockedOffers = new ArrayList<>();

        double evalFare = (fare != null && fare > 0) ? fare : 1000.0;
        for (FrequencyOffer rule : activeRules) {
            OfferEvaluation eval = evaluateRule(rule, activeBookings, evalFare, targetRouteCode, fare != null && fare > 0);
            Map<String, Object> dto = toOfferMap(rule, eval, routeByCode);
            if (eval.eligible) {
                unlockedOffers.add(dto);
            } else {
                lockedOffers.add(dto);
            }
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("userStats", userStats);
        res.put("unlockedOffers", unlockedOffers);
        res.put("lockedOffers", lockedOffers);
        return res;
    }

    public Map<String, Object> validateOfferCode(Long userId, String rawCode, Double fare, String source, String destination) {
        Map<String, Object> res = new LinkedHashMap<>();
        String code = rawCode != null ? rawCode.trim().toUpperCase() : "";
        if (code.isEmpty()) {
            res.put("valid", false);
            res.put("message", "Please enter a coupon code.");
            return res;
        }

        double evalFare = (fare != null && fare > 0) ? fare : 0.0;
        Optional<FrequencyOffer> opt = offerRepository.findByOfferCodeIgnoreCase(code);
        if (opt.isPresent()) {
            FrequencyOffer rule = opt.get();
            if (Boolean.FALSE.equals(rule.getActive())) {
                res.put("valid", false);
                res.put("message", "This offer is currently paused by management.");
                return res;
            }
            List<Booking> activeBookings = loadValidUserBookings(userId);
            String targetRouteCode = resolveRouteCode(source, destination, loadRouteMap().values());
            OfferEvaluation eval = evaluateRule(rule, activeBookings, evalFare, targetRouteCode, fare != null && fare > 0);
            if (!eval.eligible) {
                res.put("valid", false);
                res.put("code", rule.getOfferCode());
                res.put("message", eval.reason);
                return res;
            }
            res.put("valid", true);
            res.put("code", rule.getOfferCode());
            res.put("title", rule.getTitle());
            res.put("discountAmount", eval.discountAmount);
            res.put("discountLabel", formatDiscountLabel(rule));
            res.put("message", "Offer '" + rule.getOfferCode() + "' applied! ₹" + Math.round(eval.discountAmount) + " discount added.");
            return res;
        }

        // Backward compatibility for existing static promotional coupons
        Map<String, Double> promoCodes = Map.of(
                "FESTIVE200", 200.0,
                "WOMEN", 100.0,
                "WOMEN100", 100.0,
                "SUPER300", 300.0,
                "WEEKEND150", 150.0
        );
        String normalizedCode = code.replace(" ", "");
        if ("WOMEN100OFF".equals(normalizedCode) || "WOMEN100".equals(normalizedCode) || "WOMEN".equals(normalizedCode)) {
            res.put("valid", true);
            res.put("code", "WOMEN100");
            res.put("title", "Women's Safety Special");
            res.put("discountAmount", 100.0);
            res.put("message", "Coupon 'WOMEN100' applied successfully! ₹100 Discount added.");
            return res;
        }
        if (promoCodes.containsKey(code)) {
            double disc = promoCodes.get(code);
            if ("SUPER300".equals(code) && evalFare > 0 && evalFare < 1500.0) {
                res.put("valid", false);
                res.put("message", "SUPER300 requires a minimum fare of ₹1,500.");
                return res;
            }
            res.put("valid", true);
            res.put("code", code);
            res.put("title", "Promotional Offer");
            res.put("discountAmount", disc);
            res.put("message", "Coupon '" + code + "' applied successfully! ₹" + Math.round(disc) + " Discount added.");
            return res;
        }

        res.put("valid", false);
        res.put("message", "This coupon is not applicable or does not exist.");
        return res;
    }

    public List<Map<String, Object>> listAllAdminOffers() {
        List<FrequencyOffer> allRules = offerRepository.findAllByOrderByIdAsc();
        List<User> passengers = userRepository.findAll().stream()
                .filter(u -> u.getRole() == null || !"ADMIN".equalsIgnoreCase(u.getRole()))
                .toList();
        List<Booking> allBookings = bookingRepository.findAll();

        Map<Long, List<Booking>> validBookingsByUser = new HashMap<>();
        for (Booking b : allBookings) {
            if (b.getUserId() != null && isCountedBooking(b)) {
                validBookingsByUser.computeIfAbsent(b.getUserId(), k -> new ArrayList<>()).add(b);
            }
        }

        Map<String, RouteMaster> routeByCode = loadRouteMap();
        List<Map<String, Object>> out = new ArrayList<>();
        for (FrequencyOffer rule : allRules) {
            int eligibleCount = 0;
            for (User u : passengers) {
                List<Booking> uBookings = validBookingsByUser.getOrDefault(u.getId(), Collections.emptyList());
                if (evaluateRule(rule, uBookings, 1000.0, null, false).eligible) {
                    eligibleCount++;
                }
            }
            Map<String, Object> m = toOfferMap(rule, evaluateRule(rule, Collections.emptyList(), 1000.0, null, false), routeByCode);
            m.put("eligibleUsersCount", eligibleCount);
            m.put("totalPassengersEvaluated", passengers.size());
            out.add(m);
        }
        return out;
    }

    public FrequencyOffer saveAdminOffer(Long id, FrequencyOffer payload) {
        if (payload.getOfferCode() == null || payload.getOfferCode().trim().isEmpty()) {
            throw new IllegalArgumentException("Offer code is required.");
        }
        if (payload.getTitle() == null || payload.getTitle().trim().isEmpty()) {
            throw new IllegalArgumentException("Offer title is required.");
        }
        if (payload.getDiscountValue() == null || payload.getDiscountValue() <= 0) {
            throw new IllegalArgumentException("Discount value must be greater than 0.");
        }
        String ruleType = payload.getRuleType() != null ? payload.getRuleType().trim().toUpperCase() : "MILESTONE";
        if (!VALID_RULE_TYPES.contains(ruleType)) {
            throw new IllegalArgumentException("Invalid rule type: " + ruleType);
        }
        String discountType = payload.getDiscountType() != null ? payload.getDiscountType().trim().toUpperCase() : "FLAT";
        if (!"FLAT".equals(discountType) && !"PERCENT".equals(discountType)) {
            throw new IllegalArgumentException("Discount type must be FLAT or PERCENT.");
        }
        if ("PERCENT".equals(discountType) && payload.getDiscountValue() > 50.0) {
            throw new IllegalArgumentException("Percentage discount cannot exceed 50%.");
        }

        String normalizedCode = payload.getOfferCode().trim().toUpperCase().replaceAll("\\s+", "");
        Optional<FrequencyOffer> duplicate = offerRepository.findByOfferCodeIgnoreCase(normalizedCode);
        if (duplicate.isPresent() && (id == null || !duplicate.get().getId().equals(id))) {
            throw new IllegalArgumentException("Offer code '" + normalizedCode + "' already exists.");
        }

        FrequencyOffer entity = id != null
                ? offerRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Offer not found."))
                : new FrequencyOffer();

        entity.setOfferCode(normalizedCode);
        entity.setTitle(payload.getTitle().trim());
        entity.setDescription(payload.getDescription() != null ? payload.getDescription().trim() : "");
        entity.setRuleType(ruleType);
        entity.setMinTotalTrips(payload.getMinTotalTrips() != null ? Math.max(0, payload.getMinTotalTrips()) : 0);
        entity.setMaxTotalTrips(payload.getMaxTotalTrips());
        entity.setMinRecentTrips(payload.getMinRecentTrips() != null ? Math.max(0, payload.getMinRecentTrips()) : 0);
        entity.setLookbackDays(payload.getLookbackDays() != null && payload.getLookbackDays() > 0 ? payload.getLookbackDays() : 30);
        entity.setDiscountType(discountType);
        entity.setDiscountValue(payload.getDiscountValue());
        entity.setMaxDiscountInr("PERCENT".equals(discountType) ? payload.getMaxDiscountInr() : null);
        entity.setMinFareInr(payload.getMinFareInr() != null ? Math.max(0.0, payload.getMinFareInr()) : 0.0);
        String route = payload.getRouteCode() != null && !payload.getRouteCode().isBlank() && !"ALL".equalsIgnoreCase(payload.getRouteCode())
                ? payload.getRouteCode().trim().toUpperCase()
                : null;
        entity.setRouteCode(route);
        if (payload.getActive() != null) {
            entity.setActive(payload.getActive());
        }
        return offerRepository.save(entity);
    }

    public FrequencyOffer toggleOffer(Long id) {
        FrequencyOffer entity = offerRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Offer not found."));
        entity.setActive(!Boolean.TRUE.equals(entity.getActive()));
        return offerRepository.save(entity);
    }

    public void deleteOffer(Long id) {
        if (!offerRepository.existsById(id)) {
            throw new IllegalArgumentException("Offer not found.");
        }
        offerRepository.deleteById(id);
    }

    private List<Booking> loadValidUserBookings(Long userId) {
        if (userId == null) {
            return Collections.emptyList();
        }
        List<Booking> raw = bookingRepository.findByUserId(userId);
        if (raw == null || raw.isEmpty()) {
            return Collections.emptyList();
        }
        List<Booking> valid = new ArrayList<>();
        for (Booking b : raw) {
            if (isCountedBooking(b)) {
                valid.add(b);
            }
        }
        return valid;
    }

    private boolean isCountedBooking(Booking b) {
        if (b == null || b.getStatus() == null) {
            return false;
        }
        String st = b.getStatus().trim().toUpperCase();
        return "CONFIRMED".equals(st) || "COMPLETED".equals(st);
    }

    private Map<String, Object> buildUserFrequencyStats(Long userId, List<Booking> validBookings) {
        int totalTrips = validBookings.size();
        int recent30 = countRecentBookings(validBookings, 30);
        Long daysSinceLast = computeDaysSinceLastTrip(validBookings);

        String tier = "Bronze";
        String nextTier = "Silver";
        int tripsToNext = Math.max(0, 5 - totalTrips);
        if (totalTrips >= 20) {
            tier = "Platinum";
            nextTier = "Max Tier Reached";
            tripsToNext = 0;
        } else if (totalTrips >= 10) {
            tier = "Gold";
            nextTier = "Platinum";
            tripsToNext = 20 - totalTrips;
        } else if (totalTrips >= 5) {
            tier = "Silver";
            nextTier = "Gold";
            tripsToNext = 10 - totalTrips;
        }

        if (userId != null) {
            Optional<User> uOpt = userRepository.findById(userId);
            if (uOpt.isPresent() && uOpt.get().getLoyaltyLevel() != null && totalTrips == 0 && uOpt.get().getTotalTrips() != null && uOpt.get().getTotalTrips() > 0) {
                tier = uOpt.get().getLoyaltyLevel();
            }
        }

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalTrips", totalTrips);
        stats.put("recentTrips30d", recent30);
        stats.put("daysSinceLastTrip", daysSinceLast);
        stats.put("loyaltyLevel", tier);
        stats.put("nextTier", nextTier);
        stats.put("tripsToNextTier", tripsToNext);
        return stats;
    }

    private int countRecentBookings(List<Booking> validBookings, int lookbackDays) {
        LocalDateTime cutoff = LocalDateTime.now().minusDays(lookbackDays);
        int count = 0;
        for (Booking b : validBookings) {
            if (b.getBookingTimestamp() != null && !b.getBookingTimestamp().isBefore(cutoff)) {
                count++;
            }
        }
        return count;
    }

    private Long computeDaysSinceLastTrip(List<Booking> validBookings) {
        LocalDateTime latest = null;
        for (Booking b : validBookings) {
            if (b.getBookingTimestamp() != null && (latest == null || b.getBookingTimestamp().isAfter(latest))) {
                latest = b.getBookingTimestamp();
            }
        }
        if (latest == null) {
            return null;
        }
        return Math.max(0L, ChronoUnit.DAYS.between(latest.toLocalDate(), LocalDateTime.now().toLocalDate()));
    }

    private OfferEvaluation evaluateRule(FrequencyOffer rule, List<Booking> validBookings,
                                         double evalFare, String targetRouteCode, boolean enforceMinFare) {
        int totalTrips = validBookings.size();
        int lookbackDays = rule.getLookbackDays() != null && rule.getLookbackDays() > 0 ? rule.getLookbackDays() : 30;
        int recentTrips = countRecentBookings(validBookings, lookbackDays);
        Long daysSinceLast = computeDaysSinceLastTrip(validBookings);

        // Route check (when both rule and search specify a route)
        if (rule.getRouteCode() != null && !rule.getRouteCode().isBlank() && targetRouteCode != null && !rule.getRouteCode().equalsIgnoreCase(targetRouteCode)) {
            return new OfferEvaluation(false, 0.0,
                    "Valid only on route " + rule.getRouteCode() + ".", 0, 1);
        }

        // Minimum fare check when evaluating an actual checkout cart
        double minFare = rule.getMinFareInr() != null ? rule.getMinFareInr() : 0.0;
        if (enforceMinFare && minFare > 0 && evalFare < minFare) {
            return new OfferEvaluation(false, 0.0,
                    "Requires minimum fare of ₹" + Math.round(minFare) + ".", 0, 1);
        }

        String ruleType = rule.getRuleType() != null ? rule.getRuleType().toUpperCase() : "MILESTONE";
        boolean eligible = false;
        String reason;
        int progressCurrent = totalTrips;
        int progressTarget = Math.max(1, rule.getMinTotalTrips() != null ? rule.getMinTotalTrips() : 1);

        switch (ruleType) {
            case "FIRST_TIME":
                eligible = totalTrips == 0;
                progressCurrent = totalTrips == 0 ? 1 : 0;
                progressTarget = 1;
                reason = eligible
                        ? "Unlocked for your first trip!"
                        : "First-time user offer only (you already have " + totalTrips + " completed/confirmed trips).";
                break;

            case "RECENT_FREQUENCY":
                int reqRecent = rule.getMinRecentTrips() != null && rule.getMinRecentTrips() > 0 ? rule.getMinRecentTrips() : 2;
                eligible = recentTrips >= reqRecent;
                progressCurrent = Math.min(recentTrips, reqRecent);
                progressTarget = reqRecent;
                reason = eligible
                        ? "Unlocked! You made " + recentTrips + " bookings in the last " + lookbackDays + " days."
                        : "Book " + (reqRecent - recentTrips) + " more trip" + ((reqRecent - recentTrips) == 1 ? "" : "s")
                        + " within " + lookbackDays + " days to unlock.";
                break;

            case "WIN_BACK":
                int minPast = rule.getMinTotalTrips() != null && rule.getMinTotalTrips() > 0 ? rule.getMinTotalTrips() : 1;
                eligible = totalTrips >= minPast && daysSinceLast != null && daysSinceLast >= lookbackDays;
                progressCurrent = totalTrips >= minPast && daysSinceLast != null ? (int) Math.min(daysSinceLast, lookbackDays) : 0;
                progressTarget = lookbackDays;
                if (totalTrips < minPast) {
                    reason = "Available to returning travelers after " + lookbackDays + "+ days between trips.";
                } else if (eligible) {
                    reason = "Unlocked! Welcome back after " + daysSinceLast + " days away.";
                } else {
                    reason = "Reserved for inactive riders (" + (daysSinceLast != null ? daysSinceLast : 0) + "/" + lookbackDays + " days).";
                }
                break;

            case "ALL":
                eligible = true;
                progressCurrent = 1;
                progressTarget = 1;
                reason = "Available on all bookings" + (minFare > 0 ? " above ₹" + Math.round(minFare) : "") + ".";
                break;

            case "MILESTONE":
            default:
                int minLifetime = rule.getMinTotalTrips() != null ? rule.getMinTotalTrips() : 1;
                Integer maxLifetime = rule.getMaxTotalTrips();
                eligible = totalTrips >= minLifetime && (maxLifetime == null || totalTrips <= maxLifetime);
                progressCurrent = Math.min(totalTrips, Math.max(1, minLifetime));
                progressTarget = Math.max(1, minLifetime);
                if (eligible) {
                    reason = "Unlocked at " + totalTrips + " lifetime trips!";
                } else {
                    int remaining = Math.max(1, minLifetime - totalTrips);
                    reason = "Book " + remaining + " more trip" + (remaining == 1 ? "" : "s") + " (" + totalTrips + "/" + minLifetime + ") to unlock.";
                }
                break;
        }

        double discount = calculateDiscountAmount(rule, evalFare);
        return new OfferEvaluation(eligible, discount, reason, progressCurrent, progressTarget);
    }

    private double calculateDiscountAmount(FrequencyOffer rule, double fare) {
        if (fare <= 0) {
            return rule.getDiscountValue() != null ? rule.getDiscountValue() : 0.0;
        }
        if ("PERCENT".equalsIgnoreCase(rule.getDiscountType())) {
            double raw = Math.round(fare * (rule.getDiscountValue() / 100.0));
            if (rule.getMaxDiscountInr() != null && rule.getMaxDiscountInr() > 0) {
                raw = Math.min(raw, rule.getMaxDiscountInr());
            }
            return Math.min(fare, raw);
        }
        return Math.min(fare, rule.getDiscountValue() != null ? rule.getDiscountValue() : 0.0);
    }

    private String formatDiscountLabel(FrequencyOffer rule) {
        if ("PERCENT".equalsIgnoreCase(rule.getDiscountType())) {
            String cap = rule.getMaxDiscountInr() != null && rule.getMaxDiscountInr() > 0
                    ? " (Up to ₹" + Math.round(rule.getMaxDiscountInr()) + ")"
                    : "";
            return Math.round(rule.getDiscountValue()) + "% OFF" + cap;
        }
        return "₹" + Math.round(rule.getDiscountValue()) + " OFF";
    }

    private Map<String, RouteMaster> loadRouteMap() {
        Map<String, RouteMaster> map = new LinkedHashMap<>();
        if (routeMasterRepository == null) {
            return map;
        }
        try {
            for (RouteMaster rm : routeMasterRepository.findByActiveTrueOrderByRouteCodeAsc()) {
                map.put(rm.getRouteCode(), rm);
            }
        } catch (Exception ignored) {
        }
        return map;
    }

    private String resolveRouteCode(String source, String destination, Collection<RouteMaster> routes) {
        if (source == null || destination == null) {
            return null;
        }
        for (RouteMaster rm : routes) {
            if (FleetService.sameCity(rm.getOriginCity(), source) && FleetService.sameCity(rm.getDestinationCity(), destination)) {
                return rm.getRouteCode();
            }
        }
        return null;
    }

    private Map<String, Object> toOfferMap(FrequencyOffer rule, OfferEvaluation eval, Map<String, RouteMaster> routeByCode) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rule.getId());
        m.put("offerCode", rule.getOfferCode());
        m.put("title", rule.getTitle());
        m.put("description", rule.getDescription());
        m.put("ruleType", rule.getRuleType());
        m.put("minTotalTrips", rule.getMinTotalTrips());
        m.put("maxTotalTrips", rule.getMaxTotalTrips());
        m.put("minRecentTrips", rule.getMinRecentTrips());
        m.put("lookbackDays", rule.getLookbackDays());
        m.put("discountType", rule.getDiscountType());
        m.put("discountValue", rule.getDiscountValue());
        m.put("maxDiscountInr", rule.getMaxDiscountInr());
        m.put("minFareInr", rule.getMinFareInr());
        m.put("routeCode", rule.getRouteCode());
        String routeLabel = "All Routes";
        if (rule.getRouteCode() != null && routeByCode.containsKey(rule.getRouteCode())) {
            RouteMaster rm = routeByCode.get(rule.getRouteCode());
            routeLabel = rm.getOriginCity() + " → " + rm.getDestinationCity();
        } else if (rule.getRouteCode() != null) {
            routeLabel = rule.getRouteCode();
        }
        m.put("routeLabel", routeLabel);
        m.put("active", rule.getActive());
        m.put("discountLabel", formatDiscountLabel(rule));
        m.put("eligible", eval.eligible);
        m.put("discountPreview", eval.discountAmount);
        m.put("reason", eval.reason);
        m.put("progressCurrent", eval.progressCurrent);
        m.put("progressTarget", eval.progressTarget);
        return m;
    }

    private static class OfferEvaluation {
        final boolean eligible;
        final double discountAmount;
        final String reason;
        final int progressCurrent;
        final int progressTarget;

        OfferEvaluation(boolean eligible, double discountAmount, String reason, int progressCurrent, int progressTarget) {
            this.eligible = eligible;
            this.discountAmount = discountAmount;
            this.reason = reason;
            this.progressCurrent = progressCurrent;
            this.progressTarget = progressTarget;
        }
    }
}
