# Jagan Travels — Final Admin POC Features & Timeline

Target Scope: **5–6 Key Routes** (`R1–R6` in `data/poc_final/routes_master.csv`)
Schedule Window: **December 3 – December 31, 2026**

## Finalized POC Feature Plan

| Priority / Dates | Area | POC Feature | Current Status | What It Does | Example | Est. Effort |
|---|---|---|---|---|---|---|
| **1 (Dec 3 – Dec 7)** | Operations Setup | **7. Shared Bus, Schedule & Driver Records** | Saved on one PC only (`localStorage` + global `buses`) | Moves buses, date-by-date trip schedules/seat counts, and driver assignments into PostgreSQL for multi-user access and accurate ML inputs. | "Any manager can assign a driver or add an extra Friday bus from any laptop, keeping today's and Sunday's seat counts separate." | 4–5 days |
| **2 (Dec 8 – Dec 12)** | Demand & Buses | **1. Passenger Demand Forecast** | Basic formula ready | Predicts passengers per route for the next 7–30 days using LightGBM, compared with last year + festival markers. | "Next Friday on Chennai -> Bengaluru, ~195 passengers are expected (vs. 165 last year) due to weekend travel." | 4 days |
| **3 (Dec 13 – Dec 16)** | Demand & Buses | **2. Extra-Bus & Reduce-Bus Alerts** | View-only alerts exist | Alerts team on bus shortage or excess capacity with plain-English reasons and persistent **Approve / Reject** buttons. | "Sankranti is in 9 days and bookings are +18% ahead of last year (short by 45 seats). Suggested: Add 1 extra bus [Approve / Reject]." | 4 days |
| **4 (Dec 17 – Dec 20)** | Demand & Buses | **3. Festival & Event Calendar Editor** | DB table read-only | Screen to add/edit festivals, pilgrimages (Kumbh, Pushkaralu), strikes, or local events with expected crowd & price uplift %. | "Team adds 'Godavari Pushkaralu (July 10–20)' with +40% expected passengers — forecasts and prices adjust automatically." | 3–4 days |
| **5 (Dec 21 – Dec 24)** | Demand & Buses | **4. Missed Demand Report (Sold-Out Searches)** | Search logs captured | Highlights routes & dates with high customer searches when 0 seats remain to spot extra-trip opportunities. | "120 people searched for Mumbai -> Pune on Sunday night with 0 seats left — adding a late-night bus can capture those bookings." | 4–5 days |
| **6 (Dec 25 – Dec 28)** | Ticket Pricing | **5. Route-Wise Price Limits & Auto Rules** | Global rules only | Per-route min/max ticket price bounds and automatic adjustments by seats left & days before departure. | "Chennai -> Bengaluru AC Sleeper stays strictly between ₹850 and ₹1,650 — slight discount 15+ days early, higher when <5 seats remain." | 2–3 days |
| **7 (Dec 29 – Dec 31)** | Ticket Pricing | **6. Manual Price Lock & Change History** | History saved (no screen) | Manual fare override for any bus/date with required reason + full searchable fare-change audit log UI. | "Manager locks Dec 25 fare at ₹1,500 ('Match competitor price') and can review every fare change anytime." | 2–3 days |

## Core Architecture Decisions

- **Demand Forecasting ML Model:** `LightGBM` (Gradient Boosted Decision Trees) trained on [ml_training_multihorizon.csv.gz](file:///Users/praharshithavishnubhatla/Downloads/LetitbeX/Jagan_Travels/jagantravelsproject/data/poc_final/ml_training_multihorizon.csv.gz) (`100` routes, multi-horizon `dbd = 1..30`) predicting `target_demand_multiplier` (scale-invariant vs route baseline), benchmarked against Moving Average and Ridge Regression baselines on chronological `val` (`2024-10`–`2024-12`).
- **Dynamic Pricing Strategy:** Constrained yield-management rules per route (`min_fare` / `base_fare` / `max_fare`) driven by predicted occupancy + days-to-departure (no black-box ML pricing until historical price-elasticity data is logged).
- **Service Topology:** React Admin UI (`frontend/`) ↔ Spring Boot REST API (`backend/`) ↔ Python FastAPI ML Service (`ml/`), backed by shared PostgreSQL (`jagantravels`).
