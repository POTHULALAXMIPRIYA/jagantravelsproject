package com.jagan.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class DatabaseInitializer implements CommandLineRunner {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(String... args) throws Exception {
        System.out.println("=== Running Manual Database Table Creation (Step 1) ===");
        
        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS boarding_points (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                bus_id BIGINT NOT NULL,
                city VARCHAR(100),
                boarding_point VARCHAR(100),
                boarding_time TIME,
                sequence_no INT,
                FOREIGN KEY (bus_id) REFERENCES buses(id)
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS dropping_points (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                bus_id BIGINT NOT NULL,
                city VARCHAR(100),
                dropping_point VARCHAR(100),
                dropping_time TIME,
                sequence_no INT,
                FOREIGN KEY (bus_id) REFERENCES buses(id)
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS booking_intent (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT,
                source VARCHAR(255),
                destination VARCHAR(255),
                journey_date DATE,
                search_timestamp DATETIME(6),
                passenger_count INT,
                bus_type VARCHAR(255),
                available_bus_count INT,
                booking_completed BIT(1),
                selected_bus_id BIGINT,
                weekend_flag BIT(1),
                festival_flag BIT(1)
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS failed_booking (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT,
                bus_id BIGINT,
                source VARCHAR(255),
                destination VARCHAR(255),
                journey_date DATE,
                timestamp DATETIME(6),
                failure_reason VARCHAR(255),
                passenger_count INT
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS daily_analytics (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                route VARCHAR(255),
                date DATE,
                total_booking_intents INT,
                successful_bookings INT,
                failed_bookings INT,
                cancelled_bookings INT,
                total_passengers INT,
                total_seats_available INT,
                occupancy_percentage DOUBLE,
                revenue DOUBLE,
                average_fare DOUBLE,
                peak_booking_hour INT,
                weekend_flag BIT(1),
                festival_flag BIT(1)
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS prediction_history (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                prediction_date DATE,
                route VARCHAR(255),
                predicted_passengers INT,
                actual_passengers INT,
                prediction_accuracy DOUBLE,
                recommended_buses INT,
                recommendation_status VARCHAR(255),
                generated_timestamp DATETIME(6)
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS pricing_rule_config (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                rule_name VARCHAR(100) UNIQUE NOT NULL,
                active BIT(1) NOT NULL,
                percentage DOUBLE NOT NULL
            ) ENGINE=InnoDB;
        """);

        jdbcTemplate.execute("""
            CREATE TABLE IF NOT EXISTS pricing_history_log (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                bus_id BIGINT,
                bus_name VARCHAR(255),
                route VARCHAR(255),
                travel_date VARCHAR(50),
                base_fare DOUBLE,
                occupancy_percentage DOUBLE,
                demand_score DOUBLE,
                velocity_ratio DOUBLE,
                applied_surges VARCHAR(1000),
                applied_discounts VARCHAR(1000),
                final_fare DOUBLE,
                pricing_timestamp DATETIME(6)
            ) ENGINE=InnoDB;
        """);

        try {
            jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS total_trips INT DEFAULT 0");
            jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS total_money_spent DOUBLE DEFAULT 0.0");
            jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS reward_points INT DEFAULT 0");
            jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS loyalty_level VARCHAR(50) DEFAULT 'Bronze'");
            System.out.println("✓ users loyalty columns added/verified");
        } catch (Exception e) {
            System.out.println("Note: users alter columns skipped: " + e.getMessage());
        }

        try {
            jdbcTemplate.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS booking_timestamp DATETIME(6)");
            System.out.println("✓ bookings booking_timestamp column added/verified");
        } catch (Exception e) {
            System.out.println("Note: bookings alter column skipped: " + e.getMessage());
        }

        // Seed default pricing rules
        try {
            Integer ruleCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM pricing_rule_config", Integer.class);
            if (ruleCount == null || ruleCount == 0) {
                jdbcTemplate.execute("INSERT INTO pricing_rule_config (rule_name, active, percentage) VALUES " +
                    "('Early Bird Discounts', 1, 20.0), " +
                    "('Group Booking Discounts', 1, 15.0), " +
                    "('Loyalty Rewards', 1, 15.0), " +
                    "('Seasonal Pricing', 1, 15.0), " +
                    "('Low Occupancy Discounts', 1, 20.0), " +
                    "('Demand Score Pricing', 1, 10.0), " +
                    "('Booking Velocity Pricing', 1, 15.0), " +
                    "('Flash Sales', 1, 25.0)");
                System.out.println("✓ pricing_rule_config seeded successfully");
            }
        } catch (Exception e) {
            System.err.println("Failed to seed pricing_rule_config: " + e.getMessage());
        }

        System.out.println("=== Database Tables Created or Verified Successfully ===");

        // Verify tables exist and log status
        String[] tablesToCheck = {"booking_intent", "failed_booking", "daily_analytics", "prediction_history"};
        for (String t : tablesToCheck) {
            try {
                jdbcTemplate.queryForList("SELECT 1 FROM " + t + " LIMIT 1");
                System.out.println("✓ " + getEntityNameForTable(t) + " table found");
            } catch (Exception e) {
                System.err.println("❌ ERROR: Failed to verify table: " + getEntityNameForTable(t) + " (" + t + ")");
            }
        }

        try {
            jdbcTemplate.execute("ALTER TABLE booking_intent MODIFY COLUMN status VARCHAR(50)");
            System.out.println("✓ booking_intent.status column verified/altered to VARCHAR(50)");
        } catch (Exception e) {
            System.out.println("Note: status column alter skipped or already modified: " + e.getMessage());
        }

        // --- Database Index Optimizations ---
        String[] indexQueries = {
            "CREATE INDEX idx_bookings_journey_date ON bookings (journey_date)",
            "CREATE INDEX idx_bookings_status ON bookings (status)",
            "CREATE INDEX idx_bookings_jd_status ON bookings (journey_date, status)",
            "CREATE INDEX idx_booking_intent_journey_date ON booking_intent (journey_date)",
            "CREATE INDEX idx_booking_intent_status ON booking_intent (status)",
            "CREATE INDEX idx_booking_intent_jd_status ON booking_intent (journey_date, status)",
            "CREATE INDEX idx_daily_analytics_route ON daily_analytics (route)",
            "CREATE INDEX idx_daily_analytics_date ON daily_analytics (date)",
            "CREATE INDEX idx_daily_analytics_route_date ON daily_analytics (route, date)",
            "CREATE INDEX idx_prediction_history_pred_date ON prediction_history (prediction_date)",
            "CREATE INDEX idx_prediction_history_route ON prediction_history (route)",
            "CREATE INDEX idx_prediction_history_route_date ON prediction_history (route, prediction_date)"
        };

        for (String indexQuery : indexQueries) {
            try {
                jdbcTemplate.execute(indexQuery);
                System.out.println("✓ Index created successfully: " + indexQuery.substring(13));
            } catch (Exception e) {
                // Ignore if the index already exists or table doesn't support
                System.out.println("Note: Index skipped (already exists or table locked): " + e.getMessage());
            }
        }


        // Seed data if empty
        Integer boardingCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM boarding_points", Integer.class);
        if (boardingCount == null || boardingCount == 0) {
            System.out.println("=== Seeding Boarding & Dropping Points ===");
            jdbcTemplate.execute("""
                INSERT INTO boarding_points (bus_id, city, boarding_point, boarding_time, sequence_no) VALUES
                (1, 'Chennai', 'Koyambedu', '19:30:00', 1),
                (1, 'Chennai', 'Guindy', '19:50:00', 2),
                (1, 'Chennai', 'Tambaram', '20:10:00', 3),
                (1, 'Chennai', 'Perungalathur', '20:30:00', 4),
                (2, 'Chennai', 'Koyambedu', '20:00:00', 1),
                (2, 'Chennai', 'Guindy', '20:20:00', 2),
                (2, 'Chennai', 'Tambaram', '20:40:00', 3),
                (2, 'Chennai', 'Perungalathur', '21:00:00', 4),
                (3, 'Chennai', 'Koyambedu', '21:30:00', 1),
                (3, 'Chennai', 'Guindy', '21:50:00', 2),
                (3, 'Chennai', 'Tambaram', '22:10:00', 3),
                (3, 'Chennai', 'Perungalathur', '22:30:00', 4);
            """);

            jdbcTemplate.execute("""
                INSERT INTO dropping_points (bus_id, city, dropping_point, dropping_time, sequence_no) VALUES
                (1, 'Hyderabad', 'Kukatpally', '06:30:00', 1),
                (1, 'Hyderabad', 'Ameerpet', '06:50:00', 2),
                (1, 'Hyderabad', 'LB Nagar', '07:10:00', 3),
                (1, 'Hyderabad', 'Uppal', '07:30:00', 4),
                (2, 'Hyderabad', 'Kukatpally', '07:00:00', 1),
                (2, 'Hyderabad', 'Ameerpet', '07:20:00', 2),
                (2, 'Hyderabad', 'LB Nagar', '07:40:00', 3),
                (2, 'Hyderabad', 'Uppal', '08:00:00', 4),
                (3, 'Hyderabad', 'Kukatpally', '08:30:00', 1),
                (3, 'Hyderabad', 'Ameerpet', '08:50:00', 2),
                (3, 'Hyderabad', 'LB Nagar', '09:10:00', 3),
                (3, 'Hyderabad', 'Uppal', '09:30:00', 4);
            """);
            System.out.println("=== Seeding Completed ===");
        }
    }

    private String getEntityNameForTable(String t) {
        if ("booking_intent".equals(t)) return "BookingIntent";
        if ("failed_booking".equals(t)) return "FailedBooking";
        if ("daily_analytics".equals(t)) return "DailyAnalytics";
        if ("prediction_history".equals(t)) return "PredictionHistory";
        return t;
    }
}
