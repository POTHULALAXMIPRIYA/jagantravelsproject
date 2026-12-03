"""
Clean and prepare the raw Kaggle bus dataset (transactions.csv) into a
real-time-ready POC dataset for Jagan Travels (6 target routes + 100-route
scale-invariant multi-horizon ML training pool).

Usage:
    python3 prepare_poc_dataset.py --input-zip /path/to/transactions.csv.zip
"""

from __future__ import annotations

import argparse
import bisect
import csv
import gzip
import io
import math
import os
import random
import statistics
import zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

DEFAULT_RAW_ZIP = (
    "/Users/praharshithavishnubhatla/.gemini/antigravity/brain/"
    "321d4d1e-fd92-4da5-9ba2-45f71100ff5d/.user_uploaded/"
    "media_1796288361045_50c7c006.zip"
)
DEFAULT_OUT_DIR = Path(__file__).resolve().parent / "poc_final"

# 6 high-volume South India routes selected for the Jagan Travels POC
POC_ROUTES = [
    {
        "route_id": "R1",
        "srcid": "45",
        "destid": "46",
        "origin_label": "Bengaluru",
        "destination_label": "Chennai",
        "baseline_buses_per_day": 5,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1100,
        "min_fare_inr": 850,
        "max_fare_inr": 1650,
    },
    {
        "route_id": "R2",
        "srcid": "46",
        "destid": "45",
        "origin_label": "Chennai",
        "destination_label": "Bengaluru",
        "baseline_buses_per_day": 5,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1100,
        "min_fare_inr": 850,
        "max_fare_inr": 1650,
    },
    {
        "route_id": "R3",
        "srcid": "45",
        "destid": "47",
        "origin_label": "Bengaluru",
        "destination_label": "Vijayawada",
        "baseline_buses_per_day": 5,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1300,
        "min_fare_inr": 1000,
        "max_fare_inr": 1950,
    },
    {
        "route_id": "R4",
        "srcid": "47",
        "destid": "45",
        "origin_label": "Vijayawada",
        "destination_label": "Bengaluru",
        "baseline_buses_per_day": 5,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1300,
        "min_fare_inr": 1000,
        "max_fare_inr": 1950,
    },
    {
        "route_id": "R5",
        "srcid": "46",
        "destid": "9",
        "origin_label": "Chennai",
        "destination_label": "Madurai",
        "baseline_buses_per_day": 6,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1000,
        "min_fare_inr": 780,
        "max_fare_inr": 1500,
    },
    {
        "route_id": "R6",
        "srcid": "9",
        "destid": "46",
        "origin_label": "Madurai",
        "destination_label": "Chennai",
        "baseline_buses_per_day": 6,
        "seats_per_bus": 40,
        "reserve_buses": 2,
        "base_fare_inr": 1000,
        "min_fare_inr": 780,
        "max_fare_inr": 1500,
    },
]

OPERATOR_SHARE = 0.04
HORIZON_START = "2025-01-01"
VAL_START = "2024-10-01"
WARMUP_DAYS = 28
# Lead times sampled for multi-horizon training so real-time forecasts work at any dbd
TRAIN_DBDS = (30, 21, 15, 14, 10, 7, 5, 3, 1)
HORIZON_DBDS = (30, 21, 15)

# Verified Indian national + South Indian festival & pilgrimage events (2023-2025)
FESTIVAL_EVENTS = [
    # 2023
    ("F23-01", "New Year", "national", "India", "2023-01-01", "2023-01-01", "high"),
    ("F23-02", "Sankranti / Pongal", "regional", "AP/TN/KA", "2023-01-14", "2023-01-16", "high"),
    ("F23-03", "Republic Day", "national", "India", "2023-01-26", "2023-01-26", "medium"),
    ("F23-04", "Maha Shivaratri", "regional", "India", "2023-02-18", "2023-02-18", "medium"),
    ("F23-05", "Holi", "national", "India", "2023-03-08", "2023-03-08", "high"),
    ("F23-06", "Ugadi / Gudi Padwa", "regional", "AP/KA/MH", "2023-03-22", "2023-03-22", "high"),
    ("F23-07", "Sri Rama Navami", "regional", "AP/TN", "2023-03-30", "2023-03-30", "medium"),
    ("F23-08", "Good Friday", "national", "India", "2023-04-07", "2023-04-07", "medium"),
    ("F23-09", "Id-ul-Fitr (Ramzan)", "national", "India", "2023-04-22", "2023-04-22", "high"),
    ("F23-10", "May Day", "regional", "TN/KA", "2023-05-01", "2023-05-01", "low"),
    ("F23-11", "Bakrid (Id-ul-Zuha)", "national", "India", "2023-06-29", "2023-06-29", "medium"),
    ("F23-12", "Independence Day", "national", "India", "2023-08-15", "2023-08-15", "high"),
    ("F23-13", "Onam", "regional", "KL/TN", "2023-08-29", "2023-08-29", "medium"),
    ("F23-14", "Krishna Janmashtami", "national", "India", "2023-09-07", "2023-09-07", "medium"),
    ("F23-15", "Vinayaka Chavithi", "regional", "AP/TN/KA/MH", "2023-09-18", "2023-09-19", "high"),
    ("F23-16", "Gandhi Jayanti", "national", "India", "2023-10-02", "2023-10-02", "medium"),
    ("F23-17", "Dussehra / Vijayadashami", "national", "India", "2023-10-22", "2023-10-24", "high"),
    ("F23-18", "Diwali (Deepavali)", "national", "India", "2023-11-12", "2023-11-13", "high"),
    ("F23-19", "Christmas", "national", "India", "2023-12-25", "2023-12-25", "high"),
    # 2024
    ("F24-01", "New Year", "national", "India", "2024-01-01", "2024-01-01", "high"),
    ("F24-02", "Sankranti / Pongal", "regional", "AP/TN/KA", "2024-01-14", "2024-01-16", "high"),
    ("F24-03", "Republic Day", "national", "India", "2024-01-26", "2024-01-26", "medium"),
    ("F24-04", "Maha Shivaratri", "regional", "India", "2024-03-08", "2024-03-08", "medium"),
    ("F24-05", "Holi", "national", "India", "2024-03-25", "2024-03-25", "high"),
    ("F24-06", "Good Friday", "national", "India", "2024-03-29", "2024-03-29", "medium"),
    ("F24-07", "Ugadi / Gudi Padwa", "regional", "AP/KA/MH", "2024-04-09", "2024-04-09", "high"),
    ("F24-08", "Id-ul-Fitr (Ramzan)", "national", "India", "2024-04-11", "2024-04-11", "high"),
    ("F24-09", "Sri Rama Navami", "regional", "AP/TN", "2024-04-17", "2024-04-17", "medium"),
    ("F24-10", "May Day", "regional", "TN/KA", "2024-05-01", "2024-05-01", "low"),
    ("F24-11", "Bakrid (Id-ul-Zuha)", "national", "India", "2024-06-17", "2024-06-17", "medium"),
    ("F24-12", "Independence Day", "national", "India", "2024-08-15", "2024-08-15", "high"),
    ("F24-13", "Krishna Janmashtami", "national", "India", "2024-08-26", "2024-08-26", "medium"),
    ("F24-14", "Vinayaka Chavithi", "regional", "AP/TN/KA/MH", "2024-09-07", "2024-09-07", "high"),
    ("F24-15", "Onam", "regional", "KL/TN", "2024-09-15", "2024-09-15", "medium"),
    ("F24-16", "Gandhi Jayanti", "national", "India", "2024-10-02", "2024-10-02", "medium"),
    ("F24-17", "Dussehra / Vijayadashami", "national", "India", "2024-10-11", "2024-10-12", "high"),
    ("F24-18", "Diwali (Deepavali)", "national", "India", "2024-10-31", "2024-11-01", "high"),
    ("F24-19", "Christmas", "national", "India", "2024-12-25", "2024-12-25", "high"),
    # 2025
    ("F25-01", "New Year", "national", "India", "2025-01-01", "2025-01-01", "high"),
    ("F25-02", "Sankranti / Pongal", "regional", "AP/TN/KA", "2025-01-13", "2025-01-15", "high"),
    ("F25-03", "Republic Day", "national", "India", "2025-01-26", "2025-01-26", "medium"),
    ("F25-04", "Maha Shivaratri", "regional", "India", "2025-02-26", "2025-02-26", "medium"),
]

# Track long multi-week pilgrimages separately so they don't mask single-day festival windows
PILGRIMAGE_WINDOWS = [
    ("P25-01", "Maha Kumbh Mela (Prayagraj)", "pilgrimage", "North India", "2025-01-13", "2025-02-26", "high"),
    ("P23-01", "Tirupati Brahmotsavam", "pilgrimage", "AP", "2023-09-18", "2023-09-26", "medium"),
    ("P24-01", "Tirupati Brahmotsavam", "pilgrimage", "AP", "2024-10-04", "2024-10-12", "medium"),
]

IMPACT_CODE = {"none": 0, "low": 1, "medium": 2, "high": 3}
TIER_MAP = {"Tier 1": 1, "Tier 2": 2, "Tier2": 2, "Tier 3": 3, "Tier 4": 4}


def clean_tier(raw: str) -> str:
    return "Tier 2" if raw == "Tier2" else raw


def parse_date(s: str) -> date:
    return datetime.strptime(s, "%Y-%m-%d").date()


def build_calendar_lookup(min_d: date, max_d: date):
    """Map every calendar date to nearest festival offset (-3..+3), impact, long weekend, pilgrimage."""
    expanded_fests = []
    for fid, name, ftype, region, s_str, e_str, impact in FESTIVAL_EVENTS:
        expanded_fests.append((fid, name, ftype, region, parse_date(s_str), parse_date(e_str), impact))

    expanded_pilg = []
    for pid, name, ftype, region, s_str, e_str, impact in PILGRIMAGE_WINDOWS:
        expanded_pilg.append((pid, name, parse_date(s_str), parse_date(e_str)))

    # Identify holiday dates for long-weekend detection (Fri/Mon adjacent or adjacent to weekend)
    holiday_dates = set()
    for _, _, _, _, sd, ed, imp in expanded_fests:
        if imp in ("medium", "high"):
            cur = sd
            while cur <= ed:
                holiday_dates.add(cur)
                cur += timedelta(days=1)

    cal = {}
    cur = min_d
    while cur <= max_d:
        best_dist = 99
        best_signed = 99
        best_name = ""
        best_impact = "none"
        for _, name, _, _, sd, ed, imp in expanded_fests:
            if sd <= cur <= ed:
                signed = 0
                dist = 0
            elif cur < sd:
                signed = (cur - sd).days  # negative: days before festival start
                dist = abs(signed)
            else:
                signed = (cur - ed).days  # positive: days after festival end
                dist = abs(signed)
            if dist <= 3:
                # Prefer closer festival; break ties by higher impact
                if (dist < best_dist) or (dist == best_dist and IMPACT_CODE[imp] > IMPACT_CODE[best_impact]):
                    best_dist = dist
                    best_signed = signed
                    best_name = name
                    best_impact = imp

        pilg_name = ""
        for _, pname, psd, ped in expanded_pilg:
            if psd <= cur <= ped:
                pilg_name = pname
                break

        dow_num = cur.weekday()  # Mon=0..Sun=6
        is_weekend = 1 if dow_num >= 4 else 0  # Fri(4), Sat(5), Sun(6) peak bus travel days
        # Long weekend: Sat/Sun adjacent to a Fri/Mon/Thu/Tue holiday, or Fri/Mon holiday itself
        is_long_weekend = 0
        for offset in (-2, -1, 0, 1, 2):
            if (cur + timedelta(days=offset)) in holiday_dates and (
                dow_num in (3, 4, 5, 6, 0)
            ):
                is_long_weekend = 1
                break

        doy = cur.timetuple().tm_yday
        cal[cur.isoformat()] = {
            "date_obj": cur,
            "dow": cur.strftime("%A"),
            "dow_num": dow_num,
            "is_weekend": is_weekend,
            "is_long_weekend": is_long_weekend,
            "month": cur.month,
            "sin_doy": round(math.sin(2 * math.pi * doy / 365.25), 4),
            "cos_doy": round(math.cos(2 * math.pi * doy / 365.25), 4),
            "festival_name": best_name,
            "days_from_festival": best_signed,
            "festival_impact": best_impact,
            "festival_impact_code": IMPACT_CODE[best_impact],
            "is_pre_festival": 1 if -3 <= best_signed <= -1 else 0,
            "is_festival_day": 1 if best_signed == 0 else 0,
            "is_post_festival": 1 if 1 <= best_signed <= 3 else 0,
            "is_festival_window": 1 if best_dist <= 3 else 0,
            "pilgrimage_event": pilg_name,
            "pilgrimage_active": 1 if pilg_name else 0,
        }
        cur += timedelta(days=1)
    return cal


def binomial_sample(n: int, p: float, rng: random.Random) -> int:
    """Thin integer count n with Binomial(n, p) efficiently in pure Python."""
    if n <= 0:
        return 0
    if n <= 50:
        return sum(1 for _ in range(n) if rng.random() < p)
    # Normal approximation with continuity for larger n (mean = np, std = sqrt(np(1-p)))
    mean = n * p
    std = math.sqrt(n * p * (1.0 - p))
    val = int(round(rng.gauss(mean, std)))
    return max(0, min(n, val))


def scale_curve_monotone(raw_seats: list[int], raw_searches: list[int], share: float, rng: random.Random):
    """
    Thin incremental daily bookings/searches from dbd=30 down to final dbd
    using Binomial(delta, share) so the cumulative scaled curve stays strictly monotonic.
    Lists are ordered dbd=30 first, descending dbd.
    """
    s_cum = []
    sr_cum = []
    cur_s = 0
    cur_sr = 0
    prev_raw_s = 0
    prev_raw_sr = 0
    for rs, rsr in zip(raw_seats, raw_searches):
        ds = max(0, rs - prev_raw_s)
        dsr = max(0, rsr - prev_raw_sr)
        prev_raw_s = max(prev_raw_s, rs)
        prev_raw_sr = max(prev_raw_sr, rsr)
        cur_s += binomial_sample(ds, share, rng)
        cur_sr += binomial_sample(dsr, share, rng)
        # Keep effective searches >= seats booked
        if cur_sr < cur_s:
            cur_sr = cur_s
        s_cum.append(cur_s)
        sr_cum.append(cur_sr)
    return s_cum, sr_cum


def compute_dynamic_fare(base_fare: int, min_fare: int, max_fare: int, occupancy_pct: float, is_weekend: int, is_fest: int) -> int:
    """Rule-compatible synthetic dynamic fare preview matching Jagan Travels bounds."""
    mult = 1.0
    if occupancy_pct >= 90:
        mult += 0.25
    elif occupancy_pct >= 75:
        mult += 0.12
    elif occupancy_pct <= 40:
        mult -= 0.15
    if is_weekend:
        mult += 0.08
    if is_fest:
        mult += 0.12
    fare = int(round(base_fare * mult / 10.0) * 10)
    return max(min_fare, min(max_fare, fare))


def main(raw_zip_path: str, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(42)

    poc_by_pair = {(r["srcid"], r["destid"]): r for r in POC_ROUTES}
    cal = build_calendar_lookup(date(2023, 1, 1), date(2025, 3, 15))

    print(f"[1/4] Reading and cleaning {raw_zip_path} ...")
    # Structure: route_pair -> doj -> {dbd: (seats_int, searches_eff_int)}
    series = defaultdict(dict)
    route_meta = {}
    cleaned_search_lt_seat = 0
    dropped_horizon_zeros = 0
    total_raw = 0

    with zipfile.ZipFile(raw_zip_path) as zf:
        with zf.open("transactions.csv") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding="utf-8"))
            for row in reader:
                total_raw += 1
                doj = row["doj"]
                dbd = int(row["dbd"])
                # Cleaning rule 1: drop masked/zeroed horizon labels (2025 dbd < 15)
                if doj >= HORIZON_START and dbd < 15:
                    dropped_horizon_zeros += 1
                    continue

                rt = (row["srcid"], row["destid"])
                if rt not in route_meta:
                    route_meta[rt] = {
                        "srcid_region": row["srcid_region"],
                        "destid_region": row["destid_region"],
                        "srcid_tier": clean_tier(row["srcid_tier"]),
                        "destid_tier": clean_tier(row["destid_tier"]),
                    }

                sc = int(float(row["cumsum_seatcount"]))
                sr_raw = int(float(row["cumsum_searchcount"]))
                # Cleaning rule 2: enforce effective searches >= booked seats
                if sr_raw < sc:
                    cleaned_search_lt_seat += 1
                    sr = sc
                else:
                    sr = sr_raw

                day_map = series[rt].get(doj)
                if day_map is None:
                    day_map = {}
                    series[rt][doj] = day_map
                day_map[dbd] = (sc, sr)

    print(
        f"  Raw rows={total_raw:,}, dropped poisoned 2025 dbd<15={dropped_horizon_zeros:,}, "
        f"fixed search<seat={cleaned_search_lt_seat:,}, routes={len(series)}"
    )

    # Sort all dates per route once
    sorted_dojs = sorted({doj for rmap in series.values() for doj in rmap.keys()})
    train_dojs = [d for d in sorted_dojs if d < HORIZON_START]
    first_train_date = parse_date(train_dojs[0])

    print("[2/4] Computing strictly causal baselines (as of doi = doj - dbd) & 100-route ML dataset ...")
    # Pre-index departed train history per route for O(log N) strictly causal lookups as of doi
    # route -> {"dates": [date_obj...], "seats": [int...], "searches": [int...],
    #           "dow_dates": {0..6: [date_obj...]}, "dow_seats": {0..6: [int...]}, "final_by_date": {iso: int}}
    route_hist = {}
    for rt, rmap in series.items():
        all_dates = sorted(d for d in rmap.keys() if d < HORIZON_START and 0 in rmap[d])
        dates_list = []
        seats_list = []
        searches_list = []
        dow_dates = defaultdict(list)
        dow_seats = defaultdict(list)
        final_by_date = {}
        for d in all_dates:
            d_obj = parse_date(d)
            fs, fsr = rmap[d][0]
            dates_list.append(d_obj)
            seats_list.append(fs)
            searches_list.append(fsr)
            dow_dates[d_obj.weekday()].append(d_obj)
            dow_seats[d_obj.weekday()].append(fs)
            final_by_date[d] = fs
        route_hist[rt] = {
            "dates": dates_list,
            "seats": seats_list,
            "searches": searches_list,
            "dow_dates": dow_dates,
            "dow_seats": dow_seats,
            "final_by_date": final_by_date,
        }

    def causal_baselines(rh, doj_obj: date, cutoff_obj: date):
        """Return (dow_baseline_56d_med, mean_28d, search_28d_mean) using only journeys < cutoff_obj."""
        # All departed journeys in [cutoff_obj - 28d, cutoff_obj - 1d]
        lo_28 = bisect.bisect_left(rh["dates"], cutoff_obj - timedelta(days=28))
        hi_28 = bisect.bisect_left(rh["dates"], cutoff_obj)
        w28_s = rh["seats"][lo_28:hi_28]
        w28_sr = rh["searches"][lo_28:hi_28]
        mean_28 = (sum(w28_s) / len(w28_s)) if w28_s else 0.0
        sr_mean_28 = (sum(w28_sr) / len(w28_sr)) if w28_sr else 0.0

        dow = doj_obj.weekday()
        dd = rh["dow_dates"][dow]
        ds = rh["dow_seats"][dow]
        lo_dow = bisect.bisect_left(dd, cutoff_obj - timedelta(days=56))
        hi_dow = bisect.bisect_left(dd, cutoff_obj)
        w56_dow = ds[lo_dow:hi_dow]
        if w56_dow:
            dow_med = float(statistics.median(w56_dow))
        elif w28_s:
            dow_med = float(statistics.median(w28_s))
        else:
            dow_med = 0.0
        return dow_med, mean_28, sr_mean_28

    # Write ml_training_multihorizon.csv.gz (100 routes, scale-normalized multi-dbd, <25 MB for GitHub)
    ml_path = out_dir / "ml_training_multihorizon.csv.gz"
    ml_cols = [
        "route_key", "srcid", "destid", "doj", "dbd", "split", "has_warmup",
        "srcid_region", "destid_region", "srcid_tier", "destid_tier",
        "src_tier_num", "dest_tier_num",
        "seats_cum", "searches_cum", "route_dow_baseline", "route_28d_mean", "route_search_28d_mean",
        "pace_vs_baseline", "search_vs_baseline", "seats_vel_3d_norm", "seats_vel_7d_norm",
        "searches_vel_3d_norm", "search_to_seat_ratio",
        "ly_final_seats_364d", "same_dbd_ly_seats", "pace_vs_ly_same_dbd", "ly_final_vs_baseline",
        "dow", "dow_num", "is_weekend", "is_long_weekend", "month", "sin_doy", "cos_doy",
        "festival_name", "days_from_festival", "festival_impact", "festival_impact_code",
        "is_pre_festival", "is_festival_day", "is_post_festival", "is_festival_window",
        "pilgrimage_event", "pilgrimage_active",
        "final_seatcount", "target_demand_multiplier", "is_nonfest_spike_outlier"
    ]

    ml_count = 0
    val_count = 0
    hor_count = 0
    with gzip.open(ml_path, "wt", newline="", encoding="utf-8") as mf:
        writer = csv.writer(mf)
        writer.writerow(ml_cols)
        for rt in sorted(series.keys()):
            srcid, destid = rt
            rkey = f"{srcid}_{destid}"
            meta = route_meta[rt]
            src_t_num = TIER_MAP.get(meta["srcid_tier"], 2)
            dest_t_num = TIER_MAP.get(meta["destid_tier"], 2)
            rmap = series[rt]
            rh = route_hist[rt]
            for doj in sorted(rmap.keys()):
                is_hor = doj >= HORIZON_START
                if is_hor:
                    split = "horizon"
                elif doj >= VAL_START:
                    split = "val"
                else:
                    split = "train"

                cinfo = cal[doj]
                d_obj = cinfo["date_obj"]
                ly_date = (d_obj - timedelta(days=364)).isoformat()
                ly_map = rmap.get(ly_date)
                ly_final = rh["final_by_date"].get(ly_date, "")
                final_sc = rh["final_by_date"].get(doj, None)

                dbds = HORIZON_DBDS if is_hor else TRAIN_DBDS
                dmap = rmap[doj]
                for dbd in dbds:
                    if dbd not in dmap:
                        continue
                    cutoff_obj = d_obj - timedelta(days=dbd)
                    dow_med, mean28, sr_base = causal_baselines(rh, d_obj, cutoff_obj)
                    has_warmup = 1 if (cutoff_obj - first_train_date).days >= WARMUP_DAYS and dow_med > 0 else 0
                    baseline = dow_med if dow_med > 0 else mean28
                    if baseline <= 0:
                        continue
                    if mean28 <= 0:
                        mean28 = baseline
                    if sr_base <= 0:
                        sr_base = baseline * 15.0

                    ly_ratio = round(ly_final / baseline, 4) if ly_final != "" else ""
                    if not is_hor and final_sc is not None:
                        mult = round(final_sc / baseline, 4)
                        is_outlier = 1 if (mult >= 3.5 and cinfo["is_festival_window"] == 0) else 0
                    else:
                        mult = ""
                        is_outlier = ""

                    sc, sr = dmap[dbd]
                    sc_p3, sr_p3 = dmap.get(min(30, dbd + 3), dmap[max(dmap.keys())])
                    sc_p7, _ = dmap.get(min(30, dbd + 7), dmap[max(dmap.keys())])

                    vel3 = max(0, sc - sc_p3)
                    vel7 = max(0, sc - sc_p7)
                    sr_vel3 = max(0, sr - sr_p3)

                    pace_base = round(sc / baseline, 4)
                    sr_vs_base = round(sr / sr_base, 4)
                    vel3_norm = round(vel3 / baseline, 4)
                    vel7_norm = round(vel7 / baseline, 4)
                    sr_vel3_norm = round(sr_vel3 / sr_base, 4)
                    sr_to_seat = round(sr / max(1, sc), 3)

                    ly_same_dbd = ly_map[dbd][0] if (ly_map and dbd in ly_map) else ""
                    if ly_same_dbd != "" and ly_same_dbd > 0:
                        pace_ly = round(sc / ly_same_dbd, 4)
                    elif ly_same_dbd == 0 and sc == 0:
                        pace_ly = 1.0
                    else:
                        pace_ly = ""

                    writer.writerow([
                        rkey, srcid, destid, doj, dbd, split, has_warmup,
                        meta["srcid_region"], meta["destid_region"], meta["srcid_tier"], meta["destid_tier"],
                        src_t_num, dest_t_num,
                        sc, sr, round(baseline, 1), round(mean28, 1), round(sr_base, 1),
                        pace_base, sr_vs_base, vel3_norm, vel7_norm,
                        sr_vel3_norm, sr_to_seat,
                        ly_final, ly_same_dbd, pace_ly, ly_ratio,
                        cinfo["dow"], cinfo["dow_num"], cinfo["is_weekend"], cinfo["is_long_weekend"],
                        cinfo["month"], cinfo["sin_doy"], cinfo["cos_doy"],
                        cinfo["festival_name"], cinfo["days_from_festival"], cinfo["festival_impact"],
                        cinfo["festival_impact_code"],
                        cinfo["is_pre_festival"], cinfo["is_festival_day"], cinfo["is_post_festival"],
                        cinfo["is_festival_window"],
                        cinfo["pilgrimage_event"], cinfo["pilgrimage_active"],
                        final_sc if final_sc is not None else "",
                        mult, is_outlier
                    ])
                    if split == "train":
                        ml_count += 1
                    elif split == "val":
                        val_count += 1
                    else:
                        hor_count += 1

    print(f"  ml_training_multihorizon.csv rows: train={ml_count:,}, val={val_count:,}, horizon={hor_count:,}")

    print("[3/4] Generating 6-route Jagan Travels POC files (scaled 4%, curves, capacity, alerts, fares) ...")
    # Scale the 6 routes cleanly once with monotone binomial thinning
    scaled_curves = {}  # route_id -> doj -> {dbd: (seats, searches)}
    poc_routes_out = []
    for cfg in POC_ROUTES:
        rt = (cfg["srcid"], cfg["destid"])
        rid = cfg["route_id"]
        rmap = series[rt]
        scaled_curves[rid] = {}
        train_finals = []

        for doj in sorted(rmap.keys()):
            dmap = rmap[doj]
            dbds_desc = sorted(dmap.keys(), reverse=True)  # 30 down to 0 (or 30 down to 15 in horizon)
            raw_s = [dmap[d][0] for d in dbds_desc]
            raw_sr = [dmap[d][1] for d in dbds_desc]
            sc_s, sc_sr = scale_curve_monotone(raw_s, raw_sr, OPERATOR_SHARE, rng)
            scaled_curves[rid][doj] = {d: (s, sr) for d, s, sr in zip(dbds_desc, sc_s, sc_sr)}
            if doj < HORIZON_START and 0 in scaled_curves[rid][doj]:
                train_finals.append(scaled_curves[rid][doj][0][0])

        meta = route_meta[rt]
        avg_d = sum(train_finals) / len(train_finals)
        cap = cfg["baseline_buses_per_day"] * cfg["seats_per_bus"]
        poc_routes_out.append({
            "route_id": rid,
            "srcid": cfg["srcid"],
            "destid": cfg["destid"],
            "origin_label": cfg["origin_label"],
            "destination_label": cfg["destination_label"],
            "srcid_region": meta["srcid_region"],
            "destid_region": meta["destid_region"],
            "srcid_tier": meta["srcid_tier"],
            "destid_tier": meta["destid_tier"],
            "avg_daily_demand_seats": round(avg_d, 1),
            "seats_per_bus": cfg["seats_per_bus"],
            "baseline_buses_per_day": cfg["baseline_buses_per_day"],
            "capacity_seats": cap,
            "reserve_buses": cfg["reserve_buses"],
            "base_fare_inr": cfg["base_fare_inr"],
            "min_fare_inr": cfg["min_fare_inr"],
            "max_fare_inr": cfg["max_fare_inr"],
            "operator_share": OPERATOR_SHARE,
            "label_note": "DEMO CITY NAME - source city IDs are anonymized; region/tier are real",
            "fare_note": "SYNTHETIC - replace with Jagan Travels route fares",
        })

    # Write routes_master.csv
    with open(out_dir / "routes_master.csv", "w", newline="", encoding="utf-8") as rf:
        writer = csv.DictWriter(rf, fieldnames=list(poc_routes_out[0].keys()))
        writer.writeheader()
        writer.writerows(poc_routes_out)

    # Write poc_6routes_booking_curve.csv
    curve_count = 0
    with open(out_dir / "poc_6routes_booking_curve.csv", "w", newline="", encoding="utf-8") as bf:
        writer = csv.writer(bf)
        writer.writerow(["route_id", "doj", "doi", "dbd", "split", "seats_cum", "searches_cum"])
        for cfg in POC_ROUTES:
            rid = cfg["route_id"]
            for doj in sorted(scaled_curves[rid].keys()):
                d_obj = parse_date(doj)
                split = "horizon" if doj >= HORIZON_START else ("val" if doj >= VAL_START else "train")
                for dbd in sorted(scaled_curves[rid][doj].keys(), reverse=True):
                    doi = (d_obj - timedelta(days=dbd)).isoformat()
                    s, sr = scaled_curves[rid][doj][dbd]
                    writer.writerow([rid, doj, doi, dbd, split, s, sr])
                    curve_count += 1

    # Write poc_6routes_daily.csv
    daily_count = 0
    sold_out_count = 0
    with open(out_dir / "poc_6routes_daily.csv", "w", newline="", encoding="utf-8") as df:
        writer = csv.writer(df)
        writer.writerow([
            "route_id", "route_label", "doj", "split",
            "demand_seats", "searches_total",
            "seats_d30", "seats_d21", "seats_d15", "searches_d15",
            "seats_d9", "seats_d7", "seats_d3", "seats_d1",
            "trailing_28d_avg_seats", "last_year_seats_364d",
            "capacity_seats", "occupancy_pct", "buses_needed",
            "sim_sold_out", "sim_missed_seats",
            "base_fare_inr", "min_fare_inr", "max_fare_inr", "suggested_fare_inr",
            "bus_action", "action_reason",
            "dow", "is_weekend", "is_long_weekend", "month",
            "festival_name", "days_from_festival", "festival_impact", "is_festival_window", "pilgrimage_event"
        ])
        for cfg, rmeta in zip(POC_ROUTES, poc_routes_out):
            rid = cfg["route_id"]
            rlabel = f"{cfg['origin_label']} -> {cfg['destination_label']}"
            cap = rmeta["capacity_seats"]
            spb = cfg["seats_per_bus"]
            base_buses = cfg["baseline_buses_per_day"]
            history = []

            for doj in sorted(scaled_curves[rid].keys()):
                d_obj = parse_date(doj)
                dmap = scaled_curves[rid][doj]
                cinfo = cal[doj]
                is_hor = doj >= HORIZON_START
                split = "horizon" if is_hor else ("val" if doj >= VAL_START else "train")

                past28 = [v for dt, v in history if 1 <= (d_obj - dt).days <= 28]
                trail28 = round(sum(past28) / len(past28), 1) if past28 else ""
                ly_d = (d_obj - timedelta(days=364)).isoformat()
                ly_seats = scaled_curves[rid][ly_d][0][0] if (ly_d in scaled_curves[rid] and 0 in scaled_curves[rid][ly_d]) else ""

                s30 = dmap[30][0] if 30 in dmap else ""
                s21 = dmap[21][0] if 21 in dmap else ""
                s15, sr15 = dmap.get(15, ("", ""))
                s9 = dmap[9][0] if (not is_hor and 9 in dmap) else ""
                s7 = dmap[7][0] if (not is_hor and 7 in dmap) else ""
                s3 = dmap[3][0] if (not is_hor and 3 in dmap) else ""
                s1 = dmap[1][0] if (not is_hor and 1 in dmap) else ""

                if not is_hor and 0 in dmap:
                    demand, searches = dmap[0]
                    occ = round(100.0 * demand / cap, 1)
                    buses_req = math.ceil(demand / spb) if demand > 0 else 1
                    sold_out = 1 if demand >= cap else 0
                    missed = max(0, demand - cap)
                    if sold_out:
                        sold_out_count += 1
                    sugg_fare = compute_dynamic_fare(
                        cfg["base_fare_inr"], cfg["min_fare_inr"], cfg["max_fare_inr"],
                        min(100.0, occ), cinfo["is_weekend"], cinfo["is_festival_window"]
                    )
                    if buses_req > base_buses:
                        extra = min(cfg["reserve_buses"], buses_req - base_buses)
                        action = f"ADD_{extra}_BUS"
                        action_reason = (
                            f"Demand {demand} exceeds {cap}-seat capacity ({occ:.0f}%)"
                            + (f"; {cinfo['festival_name']} window" if cinfo["festival_name"] else "")
                        )
                    elif occ < 45.0 and base_buses > 1:
                        action = "REDUCE_1_BUS"
                        action_reason = f"Low demand {demand} seats ({occ:.0f}% of {cap} capacity)"
                    else:
                        action = "KEEP_BASELINE"
                        action_reason = f"Normal load ({occ:.0f}% occupancy)"
                    history.append((d_obj, demand))
                else:
                    demand = searches = occ = buses_req = sold_out = missed = sugg_fare = action = action_reason = ""

                writer.writerow([
                    rid, rlabel, doj, split,
                    demand, searches,
                    s30, s21, s15, sr15, s9, s7, s3, s1,
                    trail28, ly_seats,
                    cap, occ, buses_req, sold_out, missed,
                    cfg["base_fare_inr"], cfg["min_fare_inr"], cfg["max_fare_inr"], sugg_fare,
                    action, action_reason,
                    cinfo["dow"], cinfo["is_weekend"], cinfo["is_long_weekend"], cinfo["month"],
                    cinfo["festival_name"],
                    cinfo["days_from_festival"] if cinfo["festival_name"] else "",
                    cinfo["festival_impact"] if cinfo["festival_name"] else "",
                    cinfo["is_festival_window"], cinfo["pilgrimage_event"]
                ])
                daily_count += 1

    print(f"  poc_6routes_daily.csv rows={daily_count:,} (train sold-out days={sold_out_count}), booking_curve rows={curve_count:,}")

    print("[4/4] Measuring empirical festival uplifts & writing festivals_calendar.csv + fleet seeds ...")
    # Compute empirical pre-festival (-3..-1) and window (-3..+3) uplift across all 100 routes in train
    # Baseline = median of same (route, dow) within [-35..-7] & [+7..+35] excluding festival windows
    fest_rows_out = []
    # Pre-index non-festival route-dow medians across full train
    for fid, name, ftype, region, s_str, e_str, imp in FESTIVAL_EVENTS:
        sd = parse_date(s_str)
        ed = parse_date(e_str)
        win_ratios = []
        pre_ratios = []
        peak_ratio = None
        if sd >= date(2023, 4, 1) and ed <= date(2024, 12, 31):
            for rt, rmap in series.items():
                for offset in range(-3, (ed - sd).days + 4):
                    d_obj = sd + timedelta(days=offset)
                    d_str = d_obj.isoformat()
                    if d_str not in rmap or 0 not in rmap[d_str]:
                        continue
                    # local same-dow non-festival baseline +-5 weeks
                    local_vals = []
                    for w in (-5, -4, -3, -2, 2, 3, 4, 5):
                        ref = d_obj + timedelta(days=7 * w)
                        ref_str = ref.isoformat()
                        if ref_str in rmap and 0 in rmap[ref_str] and cal.get(ref_str, {}).get("is_festival_window", 0) == 0:
                            local_vals.append(rmap[ref_str][0][0])
                    if not local_vals:
                        continue
                    base_val = statistics.median(local_vals)
                    if base_val <= 0:
                        continue
                    ratio_pct = 100.0 * (rmap[d_str][0][0] - base_val) / base_val
                    win_ratios.append(ratio_pct)
                    if offset < 0:
                        pre_ratios.append(ratio_pct)
                    if peak_ratio is None or ratio_pct > peak_ratio:
                        peak_ratio = ratio_pct

        fest_rows_out.append({
            "festival_id": fid,
            "name": name,
            "type": ftype,
            "region": region,
            "start_date": s_str,
            "end_date": e_str,
            "impact": imp,
            "observed_window_uplift_pct": round(sum(win_ratios) / len(win_ratios), 1) if win_ratios else "",
            "observed_pre_rush_uplift_pct": round(sum(pre_ratios) / len(pre_ratios), 1) if pre_ratios else "",
            "observed_peak_day_uplift_pct": round(peak_ratio, 1) if peak_ratio is not None else "",
            "recommended_price_uplift_pct": 20 if imp == "high" else (10 if imp == "medium" else 5),
        })

    with open(out_dir / "festivals_calendar.csv", "w", newline="", encoding="utf-8") as ff:
        writer = csv.DictWriter(ff, fieldnames=list(fest_rows_out[0].keys()))
        writer.writeheader()
        writer.writerows(fest_rows_out)

    # Fleet & drivers seed (with explicit RESERVE_POOL home hubs instead of blank route_id)
    buses_out = []
    drivers_out = []
    d_idx = 1
    for cfg in POC_ROUTES:
        rid = cfg["route_id"]
        for i in range(1, cfg["baseline_buses_per_day"] + 1):
            bid = f"JT-{rid}-{i:02d}"
            buses_out.append({
                "bus_id": bid,
                "route_id": rid,
                "home_hub": cfg["origin_label"],
                "bus_type": "AC Semi-Sleeper",
                "seats": cfg["seats_per_bus"],
                "status": "ACTIVE",
            })
            drivers_out.append({
                "driver_id": f"D-{d_idx:03d}",
                "assigned_bus_id": bid,
                "display_name": f"Driver {d_idx:03d} ({cfg['origin_label']})",
                "status": "ACTIVE",
                "note": "SEED RECORD - replace with real Jagan Travels driver roster",
            })
            d_idx += 1

        for r in range(1, cfg["reserve_buses"] + 1):
            bid = f"JT-{rid}-RES-{r:02d}"
            buses_out.append({
                "bus_id": bid,
                "route_id": "RESERVE_POOL",
                "home_hub": cfg["origin_label"],
                "bus_type": "AC Semi-Sleeper",
                "seats": cfg["seats_per_bus"],
                "status": "RESERVE",
            })
            drivers_out.append({
                "driver_id": f"D-{d_idx:03d}",
                "assigned_bus_id": bid,
                "display_name": f"Reserve Driver {d_idx:03d} ({cfg['origin_label']})",
                "status": "STANDBY",
                "note": "SEED RECORD - replace with real Jagan Travels driver roster",
            })
            d_idx += 1

    with open(out_dir / "buses_seed.csv", "w", newline="", encoding="utf-8") as bsf:
        writer = csv.DictWriter(bsf, fieldnames=list(buses_out[0].keys()))
        writer.writeheader()
        writer.writerows(buses_out)

    with open(out_dir / "drivers_seed.csv", "w", newline="", encoding="utf-8") as dsf:
        writer = csv.DictWriter(dsf, fieldnames=list(drivers_out[0].keys()))
        writer.writeheader()
        writer.writerows(drivers_out)

    print("Done! Output written to:", out_dir)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-zip", default=DEFAULT_RAW_ZIP)
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR))
    args = parser.parse_args()
    main(args.input_zip, Path(args.out_dir))
