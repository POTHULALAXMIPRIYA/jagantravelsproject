"""
Feature 1: Python FastAPI Microservice for Passenger Demand Forecasting.

Loads the winning LightGBM model (`ml/artifacts/demand_model.joblib`), combines
live PostgreSQL trip/booking counts with historical POC route baselines & booking
curves, and serves 7-30 day forecasts with Last Year comparison, festival markers,
and plain-English reason drivers.

Run:
    ml/.venv/bin/uvicorn ml.api:app --host 0.0.0.0 --port 8001
"""

from __future__ import annotations

import json
import math
import os
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
import psycopg2
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data" / "poc_final"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "demand_model.joblib"
BENCHMARK_PATH = ARTIFACTS_DIR / "benchmark_report.json"

# Extend festival calendar through 2026-2027 so live Dec 2026 / Jan 2027 forecasts show markers
EXTRA_2026_2027_FESTIVALS = [
    ("Christmas", "high", "2026-12-25", "2026-12-25"),
    ("New Year", "high", "2026-12-31", "2027-01-01"),
    ("Sankranti / Pongal", "high", "2027-01-14", "2027-01-16"),
    ("Republic Day", "medium", "2027-01-26", "2027-01-26"),
    ("Maha Shivaratri", "medium", "2027-03-06", "2027-03-06"),
    ("Holi", "high", "2027-03-22", "2027-03-22"),
    ("Ugadi / Gudi Padwa", "high", "2027-04-07", "2027-04-07"),
    ("Sankranti / Pongal", "high", "2026-01-14", "2026-01-16"),
    ("Ugadi / Gudi Padwa", "high", "2026-03-19", "2026-03-19"),
    ("Independence Day", "high", "2026-08-15", "2026-08-15"),
    ("Vinayaka Chavithi", "high", "2026-09-14", "2026-09-14"),
    ("Dussehra / Vijayadashami", "high", "2026-10-19", "2026-10-20"),
    ("Diwali (Deepavali)", "high", "2026-11-08", "2026-11-09"),
]
IMPACT_CODE = {"none": 0, "low": 1, "medium": 2, "high": 3}
TIER_MAP = {"Tier 1": 1, "Tier 2": 2, "Tier2": 2, "Tier 3": 3, "Tier 4": 4}

app = FastAPI(title="Jagan Travels ML Demand Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ForecastEngine:
    """In-memory LightGBM forecast state loaded once on startup."""

    def __init__(self) -> None:
        if not MODEL_PATH.exists():
            raise RuntimeError(f"Trained model not found at {MODEL_PATH}. Run train_demand_model.py first.")

        self.bundle = joblib.load(MODEL_PATH)
        self.model = self.bundle["model"]
        self.model_name = self.bundle["model_name"]
        self.all_features = self.bundle["all_features"]
        self.cat_features = self.bundle["categorical_features"]
        self.cat_categories = self.bundle.get("categorical_categories", {})
        self.benchmark = json.loads(BENCHMARK_PATH.read_text(encoding="utf-8")) if BENCHMARK_PATH.exists() else {}

        self.routes_df = pd.read_csv(DATA_DIR / "routes_master.csv")
        self.routes_by_id = {r["route_id"]: r.to_dict() for _, r in self.routes_df.iterrows()}

        # Index cleaned historical 6-route daily + booking curves (2023-03..2024-12 full actuals)
        daily = pd.read_csv(DATA_DIR / "poc_6routes_daily.csv")
        daily["doj_dt"] = pd.to_datetime(daily["doj"])
        daily["dow_num"] = daily["doj_dt"].dt.day_of_week
        self.daily_labeled = daily[daily["split"].isin(["train", "val"])].copy()

        self.daily_map: Dict[tuple, dict] = {}
        self.route_dow_medians: Dict[tuple, float] = {}
        self.route_search_means: Dict[str, float] = {}

        for rid, grp in self.daily_labeled.groupby("route_id"):
            self.route_search_means[rid] = max(1.0, float(grp["searches_total"].mean()))
            for dow, dgrp in grp.groupby("dow_num"):
                self.route_dow_medians[(rid, int(dow))] = max(1.0, float(dgrp["demand_seats"].median()))
            for _, row in grp.iterrows():
                self.daily_map[(rid, row["doj"])] = row.to_dict()

        curve = pd.read_csv(DATA_DIR / "poc_6routes_booking_curve.csv")
        self.curve_map: Dict[tuple, tuple] = {
            (r["route_id"], r["doj"], int(r["dbd"])): (float(r["seats_cum"]), float(r["searches_cum"]))
            for _, r in curve.iterrows()
        }

        # Precompute typical cumulative pace fraction by (route_id, dow_num, dbd) for fallback simulation
        self.typical_pace_frac: Dict[tuple, float] = {}
        self.typical_search_frac: Dict[tuple, float] = {}
        for rid, grp in self.daily_labeled.groupby("route_id"):
            for dow, dgrp in grp.groupby("dow_num"):
                for dbd in range(1, 31):
                    s_fracs, sr_fracs = [], []
                    for _, row in dgrp.tail(16).iterrows():
                        pt = self.curve_map.get((rid, row["doj"], dbd))
                        if pt and row["demand_seats"] > 0:
                            s_fracs.append(pt[0] / row["demand_seats"])
                            sr_fracs.append(pt[1] / max(1.0, row["searches_total"]))
                    self.typical_pace_frac[(rid, int(dow), dbd)] = float(np.median(s_fracs)) if s_fracs else max(0.02, 1.0 - dbd / 35.0)
                    self.typical_search_frac[(rid, int(dow), dbd)] = float(np.median(sr_fracs)) if sr_fracs else max(0.03, 1.0 - dbd / 32.0)

        # Build festival calendar list from CSV + 2026-2027 dates
        fest_df = pd.read_csv(DATA_DIR / "festivals_calendar.csv")
        self.festivals: List[tuple] = []
        for _, f in fest_df.iterrows():
            self.festivals.append((
                str(f["name"]),
                str(f["impact"]).lower(),
                datetime.strptime(str(f["start_date"]), "%Y-%m-%d").date(),
                datetime.strptime(str(f["end_date"]), "%Y-%m-%d").date(),
            ))
        for name, imp, s_str, e_str in EXTRA_2026_2027_FESTIVALS:
            self.festivals.append((
                name,
                imp,
                datetime.strptime(s_str, "%Y-%m-%d").date(),
                datetime.strptime(e_str, "%Y-%m-%d").date(),
            ))

    def _pg_connection(self):
        try:
            db_url = os.environ.get("PG_HOST", "localhost")
            db_name = os.environ.get("PG_DB", "jagantravels")
            db_user = os.environ.get("SPRING_DATASOURCE_USERNAME") or os.environ.get("USER") or "postgres"
            db_pass = os.environ.get("SPRING_DATASOURCE_PASSWORD", "")
            return psycopg2.connect(host=db_url, dbname=db_name, user=db_user, password=db_pass, connect_timeout=2)
        except Exception:
            return None

    @staticmethod
    def _norm_city(city: str) -> str:
        c = (city or "").strip().lower()
        return "bengaluru" if c == "bangalore" else c

    def _fetch_live_db_overlay(self, start_d: date, end_d: date, ref_today: date) -> dict:
        """
        Read live scheduled capacity, everyday booked seats, passenger searches,
        recent 3d/7d booking/search velocity, recent 8-week weekday trend baselines,
        and user-edited festivals from PostgreSQL if available.
        """
        overlay = {
            "schedules": {},
            "searches": {},
            "vel3": {},
            "vel7": {},
            "sr_vel3": {},
            "recent_dow_baseline": {},
            "festivals": [],
            "has_db_festivals": False,
        }
        conn = self._pg_connection()
        if conn is None:
            return overlay
        try:
            with conn.cursor() as cur:
                # 1. Per-date scheduled capacity & live booked seats
                cur.execute(
                    """
                    SELECT LOWER(source_city), LOWER(destination_city), journey_date,
                           COALESCE(SUM(total_seats), 0), COALESCE(SUM(booked_seats), 0), COUNT(*)
                    FROM trip_schedules
                    WHERE journey_date BETWEEN %s AND %s AND schedule_status <> 'CANCELLED'
                    GROUP BY LOWER(source_city), LOWER(destination_city), journey_date
                    """,
                    (start_d, end_d),
                )
                for src, dst, jdate, tot, bkd, buses_cnt in cur.fetchall():
                    key = (self._norm_city(src), self._norm_city(dst), jdate.isoformat())
                    prev = overlay["schedules"].get(key, {"total_seats": 0, "booked_seats": 0, "buses_count": 0})
                    overlay["schedules"][key] = {
                        "total_seats": prev["total_seats"] + int(tot),
                        "booked_seats": prev["booked_seats"] + int(bkd),
                        "buses_count": prev["buses_count"] + int(buses_cnt),
                    }

                # 2. Everyday customer searches (total + recent 3-day surge)
                cur.execute(
                    """
                    SELECT LOWER(source), LOWER(destination), journey_date,
                           COUNT(*),
                           COUNT(*) FILTER (WHERE search_timestamp >= NOW() - INTERVAL '3 days')
                    FROM booking_intent
                    WHERE journey_date BETWEEN %s AND %s
                    GROUP BY LOWER(source), LOWER(destination), journey_date
                    """,
                    (start_d, end_d),
                )
                for src, dst, jdate, cnt, cnt_3d in cur.fetchall():
                    key = (self._norm_city(src), self._norm_city(dst), jdate.isoformat())
                    overlay["searches"][key] = overlay["searches"].get(key, 0) + int(cnt)
                    overlay["sr_vel3"][key] = overlay["sr_vel3"].get(key, 0) + int(cnt_3d or 0)

                # 3. Recent 3-day and 7-day booking velocity from confirmed bookings
                cur.execute(
                    """
                    SELECT LOWER(from_city), LOWER(to_city), journey_date,
                           COUNT(*) FILTER (WHERE booking_timestamp >= NOW() - INTERVAL '3 days'),
                           COUNT(*) FILTER (WHERE booking_timestamp >= NOW() - INTERVAL '7 days')
                    FROM bookings
                    WHERE status = 'CONFIRMED' AND journey_date BETWEEN %s AND %s
                    GROUP BY LOWER(from_city), LOWER(to_city), journey_date
                    """,
                    (start_d.isoformat(), end_d.isoformat()),
                )
                for src, dst, jdate_str, b3, b7 in cur.fetchall():
                    key = (self._norm_city(src), self._norm_city(dst), str(jdate_str))
                    overlay["vel3"][key] = overlay["vel3"].get(key, 0) + int(b3 or 0)
                    overlay["vel7"][key] = overlay["vel7"].get(key, 0) + int(b7 or 0)

                # 4. Recent 8-week (56-day) route-weekday average from departed trips (adapts baseline to live growth/drift)
                hist_start = ref_today - timedelta(days=56)
                hist_end = ref_today - timedelta(days=1)
                cur.execute(
                    """
                    SELECT LOWER(source_city), LOWER(destination_city),
                           EXTRACT(ISODOW FROM journey_date)::INT - 1 AS dow_py,
                           AVG(day_booked) AS avg_seats, COUNT(*) AS day_cnt
                    FROM (
                        SELECT source_city, destination_city, journey_date, SUM(booked_seats) AS day_booked
                        FROM trip_schedules
                        WHERE journey_date BETWEEN %s AND %s AND booked_seats > 0 AND schedule_status <> 'CANCELLED'
                        GROUP BY source_city, destination_city, journey_date
                    ) t
                    GROUP BY LOWER(source_city), LOWER(destination_city), dow_py
                    """,
                    (hist_start, hist_end),
                )
                for src, dst, dow_py, avg_s, cnt_days in cur.fetchall():
                    if cnt_days and int(cnt_days) >= 3 and avg_s and float(avg_s) > 0:
                        overlay["recent_dow_baseline"][(self._norm_city(src), self._norm_city(dst), int(dow_py))] = float(avg_s)

                # 5. Editable festivals & events from PostgreSQL (supports multi-day, route scope, pilgrimages & strikes)
                cur.execute("SELECT COUNT(*) FROM festival_calendar")
                total_db_fests = int(cur.fetchone()[0] or 0)
                overlay["has_db_festivals"] = total_db_fests > 0

                cur.execute(
                    """
                    SELECT festival_name,
                           COALESCE(festival_type, 'Festival'),
                           festival_date,
                           COALESCE(end_date, festival_date),
                           COALESCE(demand_increase_percentage, 20),
                           COALESCE(dynamic_price_percentage, 0),
                           COALESCE(route_code, 'ALL')
                    FROM festival_calendar
                    WHERE COALESCE(is_active, TRUE) = TRUE
                      AND festival_date <= %s
                      AND COALESCE(end_date, festival_date) >= %s
                    """,
                    (end_d + timedelta(days=5), start_d - timedelta(days=5)),
                )
                for fname, ftype, fdate, fend, pct, price_pct, rcode in cur.fetchall():
                    pct_val = int(pct or 0)
                    imp = "high" if abs(pct_val) >= 25 else ("medium" if abs(pct_val) >= 12 else "low")
                    overlay["festivals"].append({
                        "name": str(fname),
                        "type": str(ftype or "Festival"),
                        "impact": imp,
                        "start": fdate,
                        "end": fend or fdate,
                        "demand_pct": pct_val,
                        "price_pct": int(price_pct or 0),
                        "route_code": str(rcode or "ALL").strip().upper(),
                        "is_db": True,
                    })
        except Exception:
            pass
        finally:
            conn.close()
        return overlay

    def _festival_info(self, target_d: date, route_id: str, overlay: dict) -> dict:
        use_db_only = bool(overlay.get("has_db_festivals")) and target_d.year >= 2026
        candidates = []
        rid_upper = (route_id or "ALL").strip().upper()
        for ev in overlay.get("festivals", []):
            rc = ev.get("route_code", "ALL")
            if rc in ("ALL", rid_upper):
                candidates.append(ev)

        if not use_db_only:
            for name, imp, sd, ed in self.festivals:
                candidates.append({
                    "name": name,
                    "type": "Festival",
                    "impact": imp,
                    "start": sd,
                    "end": ed,
                    "demand_pct": 25 if imp == "high" else (15 if imp == "medium" else 8),
                    "price_pct": 0,
                    "route_code": "ALL",
                    "is_db": False,
                })

        best_dist = 99
        best_signed = 99
        best_ev = None
        for ev in candidates:
            sd, ed = ev["start"], ev["end"]
            if sd <= target_d <= ed:
                signed, dist = 0, 0
            elif target_d < sd:
                signed = (target_d - sd).days
                dist = abs(signed)
            else:
                signed = (target_d - ed).days
                dist = abs(signed)
            if dist <= 3:
                ev_spec = 1 if ev.get("route_code", "ALL") != "ALL" else 0
                best_spec = 1 if (best_ev and best_ev.get("route_code", "ALL") != "ALL") else 0
                ev_rank = (dist, -ev_spec, -IMPACT_CODE.get(ev["impact"], 1))
                best_rank = (best_dist, -best_spec, -IMPACT_CODE.get(best_ev["impact"], 0)) if best_ev else (999, 0, 0)
                if ev_rank < best_rank:
                    best_dist = dist
                    best_signed = signed
                    best_ev = ev

        if not best_ev:
            return {
                "festival_name": None,
                "festival_type": None,
                "days_from_festival": 99,
                "festival_impact": "none",
                "festival_impact_code": 0,
                "is_pre_festival": 0,
                "is_festival_day": 0,
                "is_post_festival": 0,
                "is_festival_window": 0,
                "pilgrimage_active": 0,
                "custom_demand_pct": None,
                "is_db_event": False,
            }

        demand_pct = int(best_ev.get("demand_pct", 0))
        is_strike = demand_pct < 0 or "strike" in best_ev["type"].lower()
        is_pilgrimage = 1 if "pilgrimage" in best_ev["type"].lower() else 0

        # Do not feed negative strikes as positive holiday signals into LightGBM
        if is_strike:
            return {
                "festival_name": best_ev["name"],
                "festival_type": best_ev["type"],
                "days_from_festival": int(best_signed),
                "festival_impact": "disruption",
                "festival_impact_code": 0,
                "is_pre_festival": 0,
                "is_festival_day": 0,
                "is_post_festival": 0,
                "is_festival_window": 0,
                "pilgrimage_active": 0,
                "custom_demand_pct": demand_pct,
                "is_db_event": bool(best_ev.get("is_db")),
            }

        imp = best_ev["impact"] if best_ev["impact"] in IMPACT_CODE else "medium"
        return {
            "festival_name": best_ev["name"],
            "festival_type": best_ev["type"],
            "days_from_festival": int(best_signed),
            "festival_impact": imp,
            "festival_impact_code": IMPACT_CODE.get(imp, 1),
            "is_pre_festival": 1 if -3 <= best_signed <= -1 else 0,
            "is_festival_day": 1 if best_signed == 0 else 0,
            "is_post_festival": 1 if 1 <= best_signed <= 3 else 0,
            "is_festival_window": 1 if best_dist <= 3 else 0,
            "pilgrimage_active": is_pilgrimage,
            "custom_demand_pct": demand_pct if best_ev.get("is_db") else None,
            "is_db_event": bool(best_ev.get("is_db")),
        }

    def _find_last_year_ref(self, route_id: str, target_d: date) -> tuple[Optional[dict], Optional[str]]:
        """
        Look back exact 52-week (364-day) multiples (-364d, -728d, -1092d) so weekdays align
        cleanly both on 2024/2025 dates AND live Dec 2026 POC dates.
        """
        for mult in (1, 2, 3):
            ref_d = target_d - timedelta(days=364 * mult)
            ref_iso = ref_d.isoformat()
            rec = self.daily_map.get((route_id, ref_iso))
            if rec is not None:
                return rec, ref_iso
        return None, None

    def forecast(self, route_ids: List[str], start_d: date, days: int, ref_date: Optional[date] = None) -> dict:
        today = ref_date or date.today()
        end_d = start_d + timedelta(days=days - 1)
        overlay = self._fetch_live_db_overlay(start_d, end_d, today)

        feature_rows = []
        meta_rows = []

        for rid in route_ids:
            rmeta = self.routes_by_id.get(rid)
            if rmeta is None:
                continue
            src = str(rmeta["origin_label"])
            dst = str(rmeta["destination_label"])
            src_key = self._norm_city(src)
            dst_key = self._norm_city(dst)
            cap_default = int(rmeta["capacity_seats"])
            spb = int(rmeta["seats_per_bus"])
            src_tier_num = TIER_MAP.get(str(rmeta["srcid_tier"]), 1)
            dest_tier_num = TIER_MAP.get(str(rmeta["destid_tier"]), 1)
            sr_base = self.route_search_means.get(rid, 2500.0)

            for offset in range(days):
                doj_d = start_d + timedelta(days=offset)
                doj_iso = doj_d.isoformat()
                dow = doj_d.weekday()
                dbd = max(1, min(30, (doj_d - today).days if doj_d > today else 1))

                hist_baseline = self.route_dow_medians.get((rid, dow), float(rmeta["avg_daily_demand_seats"]))
                recent_live_baseline = overlay["recent_dow_baseline"].get((src_key, dst_key, dow))
                baseline = recent_live_baseline if recent_live_baseline else hist_baseline

                ly_rec, ly_iso = self._find_last_year_ref(rid, doj_d)
                ly_seats = float(ly_rec["demand_seats"]) if ly_rec else baseline

                # Live DB seats, searches & 3d/7d trends vs POC historical pace curve fallback
                sched_live = overlay["schedules"].get((src_key, dst_key, doj_iso))
                live_booked = float(sched_live["booked_seats"]) if sched_live else 0.0
                capacity = int(sched_live["total_seats"]) if sched_live and sched_live["total_seats"] > 0 else cap_default
                scheduled_buses = int(sched_live["buses_count"]) if sched_live else int(rmeta["baseline_buses_per_day"])

                live_searches = float(overlay["searches"].get((src_key, dst_key, doj_iso), 0))
                ly_curve_pt = self.curve_map.get((rid, ly_iso, dbd)) if ly_iso else None
                ly_p3_pt = self.curve_map.get((rid, ly_iso, min(30, dbd + 3))) if ly_iso else None
                ly_p7_pt = self.curve_map.get((rid, ly_iso, min(30, dbd + 7))) if ly_iso else None

                if live_booked > 0:
                    sc = live_booked
                    sr = max(sc, live_searches)
                    vel3 = float(overlay["vel3"].get((src_key, dst_key, doj_iso), 0))
                    vel7 = float(overlay["vel7"].get((src_key, dst_key, doj_iso), live_booked))
                    sr_vel3 = float(overlay["sr_vel3"].get((src_key, dst_key, doj_iso), 0))
                    pace_source = "LIVE_POSTGRES_BOOKINGS"
                elif ly_curve_pt is not None:
                    sc = float(ly_curve_pt[0])
                    sr = float(max(ly_curve_pt[1], sc))
                    vel3 = max(0.0, sc - float(ly_p3_pt[0])) if ly_p3_pt else 0.0
                    vel7 = max(0.0, sc - float(ly_p7_pt[0])) if ly_p7_pt else 0.0
                    sr_vel3 = max(0.0, sr - float(ly_p3_pt[1])) if ly_p3_pt else 0.0
                    pace_source = "HISTORICAL_SIMILAR_CURVE"
                else:
                    frac_s = self.typical_pace_frac.get((rid, dow, dbd), 0.15)
                    frac_sr = self.typical_search_frac.get((rid, dow, dbd), 0.20)
                    sc = round(baseline * frac_s)
                    sr = max(sc, round(sr_base * frac_sr))
                    vel3 = round(sc * 0.25)
                    vel7 = round(sc * 0.55)
                    sr_vel3 = round(sr * 0.25)
                    pace_source = "ROUTE_CURVE_PROFILE"

                ly_same_dbd = float(ly_curve_pt[0]) if ly_curve_pt else np.nan
                if not np.isnan(ly_same_dbd):
                    pace_ly = (sc / ly_same_dbd) if ly_same_dbd > 0 else (1.0 if sc == 0 else np.nan)
                else:
                    pace_ly = np.nan

                finfo = self._festival_info(doj_d, rid, overlay)
                is_weekend = 1 if dow >= 4 else 0
                is_long_weekend = 1 if (finfo["is_festival_window"] == 1 and dow in (3, 4, 5, 6, 0)) else 0
                doy = doj_d.timetuple().tm_yday

                feature_rows.append({
                    "dbd": dbd,
                    "pace_vs_baseline": sc / baseline,
                    "search_vs_baseline": sr / sr_base,
                    "seats_vel_3d_norm": vel3 / baseline,
                    "seats_vel_7d_norm": vel7 / baseline,
                    "searches_vel_3d_norm": sr_vel3 / sr_base,
                    "search_to_seat_ratio": sr / max(1.0, sc),
                    "pace_vs_ly_same_dbd": pace_ly,
                    "ly_final_vs_baseline": ly_seats / baseline,
                    "src_tier_num": src_tier_num,
                    "dest_tier_num": dest_tier_num,
                    "dow_num": dow,
                    "is_weekend": is_weekend,
                    "is_long_weekend": is_long_weekend,
                    "month": doj_d.month,
                    "sin_doy": math.sin(2 * math.pi * doy / 365.25),
                    "cos_doy": math.cos(2 * math.pi * doy / 365.25),
                    "days_from_festival": float(finfo["days_from_festival"]),
                    "festival_impact_code": finfo["festival_impact_code"],
                    "is_pre_festival": finfo["is_pre_festival"],
                    "is_festival_day": finfo["is_festival_day"],
                    "is_post_festival": finfo["is_post_festival"],
                    "is_festival_window": finfo["is_festival_window"],
                    "pilgrimage_active": finfo["pilgrimage_active"],
                    "srcid_region": rmeta["srcid_region"],
                    "destid_region": rmeta["destid_region"],
                })
                meta_rows.append({
                    "routeId": rid,
                    "routeLabel": f"{src} -> {dst}",
                    "originCity": src,
                    "destinationCity": dst,
                    "date": doj_iso,
                    "dayOfWeek": doj_d.strftime("%a"),
                    "dayOfWeekFull": doj_d.strftime("%A"),
                    "dbd": dbd,
                    "baselinePassengers": round(baseline),
                    "bookedSoFar": int(live_booked if live_booked > 0 else sc),
                    "lastYearPassengers": int(round(ly_seats)),
                    "lastYearRefDate": ly_iso,
                    "capacitySeats": capacity,
                    "scheduledBuses": scheduled_buses,
                    "seatsPerBus": spb,
                    "paceSource": pace_source,
                    "isWeekend": bool(is_weekend),
                    "festivalName": finfo["festival_name"],
                    "festivalType": finfo["festival_type"],
                    "customDemandPct": finfo["custom_demand_pct"],
                    "daysFromFestival": finfo["days_from_festival"] if finfo["festival_name"] else None,
                    "festivalImpact": finfo["festival_impact"] if finfo["festival_name"] else None,
                })

        if not feature_rows:
            return {"modelName": self.model_name, "forecasts": []}

        X = pd.DataFrame(feature_rows)
        for col in self.cat_features:
            cats = self.cat_categories.get(col)
            X[col] = pd.Categorical(X[col], categories=cats) if cats else X[col].astype("category")

        raw_mult = np.clip(self.model.predict(X[self.all_features]), 0.35, 3.50)

        results = []
        shoulder_decay = {0: 1.0, 1: 0.50, 2: 0.25, 3: 0.12}
        for idx, meta in enumerate(meta_rows):
            feat = feature_rows[idx]
            mult = float(raw_mult[idx])

            custom_pct = meta.get("customDemandPct")
            d_off = meta.get("daysFromFestival")
            if custom_pct is not None and d_off is not None:
                dist_days = abs(int(d_off))
                weight = shoulder_decay.get(dist_days, 0.0)
                if custom_pct < 0 and dist_days <= 1:
                    mult = max(0.20, mult * (1.0 + (custom_pct / 100.0) * (1.0 if dist_days == 0 else 0.45)))
                elif custom_pct > 0 and weight > 0:
                    target_mult = 1.0 + (custom_pct / 100.0) * weight
                    mult = max(mult, target_mult)

            pred = int(max(meta["bookedSoFar"], round(mult * meta["baselinePassengers"])))
            ly = meta["lastYearPassengers"]
            vs_ly_pct = round(100.0 * (pred - ly) / max(1, ly), 1)
            buses_needed = int(math.ceil(pred / max(1, meta["seatsPerBus"])))
            occ_pct = round(100.0 * pred / max(1, meta["capacitySeats"]), 1)

            # Confidence improves as departure approaches (and stays bounded 78-96%)
            conf = min(96, max(78, round(93 - 0.35 * meta["dbd"] + (3 if meta["paceSource"] == "LIVE_POSTGRES_BOOKINGS" else 0))))

            reasons = []
            day_full = meta.get("dayOfWeekFull", meta["dayOfWeek"])
            if meta["festivalName"]:
                if custom_pct is not None and custom_pct < 0:
                    if d_off == 0:
                        reasons.append(f"{meta['festivalName']} ({custom_pct}% expected demand)")
                    else:
                        reasons.append(f"{meta['festivalName']} disruption window ({custom_pct}%)")
                elif d_off < 0:
                    d_abs = abs(d_off)
                    reasons.append(f"{meta['festivalName']} in {d_abs} {'day' if d_abs == 1 else 'days'} (pre-festival rush)")
                elif d_off == 0:
                    extra = f" (+{custom_pct}% expected)" if custom_pct and custom_pct > 0 else ""
                    reasons.append(f"{meta['festivalName']} Day{extra}")
                else:
                    reasons.append(f"{meta['festivalName']} return travel ({d_off} {'day' if d_off == 1 else 'days'} after)")
            if meta["isWeekend"]:
                reasons.append(f"{day_full} weekend rush")
            if feat["pace_vs_baseline"] >= 0.15 and meta["dbd"] >= 7:
                reasons.append("Tickets selling fast early")
            elif feat["search_vs_baseline"] >= 0.30:
                reasons.append("High passenger searches")
            if abs(vs_ly_pct) >= 8:
                if vs_ly_pct > 0:
                    reasons.append(f"+{vs_ly_pct}% higher than last year ({ly})")
                else:
                    reasons.append(f"{abs(vs_ly_pct)}% lower than last year ({ly})")
            if not reasons:
                reasons.append(f"Typical {day_full} demand based on recent weeks")

            results.append({
                **meta,
                "predictedPassengers": pred,
                "demandMultiplier": round(mult, 2),
                "vsLastYearPct": vs_ly_pct,
                "predictedOccupancyPct": occ_pct,
                "busesNeeded": buses_needed,
                "busGap": buses_needed - meta["scheduledBuses"],
                "confidenceScore": conf,
                "reasons": reasons,
                "reasonSummary": " · ".join(reasons),
            })

        return {
            "modelName": self.model_name,
            "benchmark": {
                "valWapePct": self.benchmark.get("val_100_routes", {}).get("lightgbm", {}).get("wape_pct"),
                "poc6RouteWapePct": self.benchmark.get("poc_6routes_scaled_transfer", {}).get("lightgbm", {}).get("wape_pct"),
                "poc6RouteMaeSeats": self.benchmark.get("poc_6routes_scaled_transfer", {}).get("lightgbm", {}).get("mae_seats"),
                "ruleHeuristicWapePct": self.benchmark.get("poc_6routes_scaled_transfer", {}).get("rule_heuristic", {}).get("wape_pct"),
                "ridgeWapePct": self.benchmark.get("poc_6routes_scaled_transfer", {}).get("ridge_regression", {}).get("wape_pct"),
            },
            "forecasts": results,
        }


engine: Optional[ForecastEngine] = None


@app.on_event("startup")
def load_engine():
    global engine
    engine = ForecastEngine()


@app.get("/health")
def health():
    return {
        "status": "UP",
        "modelName": engine.model_name if engine else "unloaded",
        "routesCount": len(engine.routes_by_id) if engine else 0,
    }


@app.get("/ml/benchmark")
def get_benchmark():
    if not engine:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return engine.benchmark


@app.get("/ml/forecast")
def get_forecast(
    route_id: str = Query("ALL", description="Route code R1..R6 or ALL"),
    days: int = Query(14, ge=1, le=30),
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
):
    if not engine:
        raise HTTPException(status_code=503, detail="Model not loaded")
    try:
        sd = datetime.strptime(start_date, "%Y-%m-%d").date() if start_date else date.today() + timedelta(days=1)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid start_date; use YYYY-MM-DD")

    if route_id.upper() == "ALL":
        rids = sorted(engine.routes_by_id.keys())
    else:
        rid = route_id.upper()
        if rid not in engine.routes_by_id:
            raise HTTPException(status_code=404, detail=f"Unknown route_id: {route_id}")
        rids = [rid]

    return engine.forecast(rids, sd, days)
