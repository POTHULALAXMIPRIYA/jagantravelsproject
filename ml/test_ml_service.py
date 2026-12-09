import json
import unittest
from fastapi import HTTPException

import ml.api as api


class TestMlService(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        api.load_engine()

    def test_benchmark_artifact_beats_rule_baseline(self):
        bench_path = api.ARTIFACTS_DIR / "benchmark_report.json"
        self.assertTrue(bench_path.exists(), "benchmark_report.json must exist")
        report = json.loads(bench_path.read_text())
        self.assertEqual(report.get("winner"), "lightgbm")

        poc = report.get("poc_6routes_scaled_transfer", {})
        lgb_poc_wape = poc["lightgbm"]["wape_pct"]
        rule_poc_wape = poc["rule_heuristic"]["wape_pct"]
        self.assertLess(lgb_poc_wape, 15.0)
        self.assertLess(lgb_poc_wape, rule_poc_wape)

    def test_health_and_benchmark_endpoints(self):
        health = api.health()
        self.assertEqual(health["status"], "UP")
        self.assertEqual(health["modelName"], "lightgbm")
        self.assertEqual(health["routesCount"], 6)

        bench = api.get_benchmark()
        self.assertEqual(bench.get("winner"), "lightgbm")

    def test_forecast_single_route_and_all_routes(self):
        data1 = api.get_forecast(route_id="R1", days=30, start_date="2026-12-10")
        self.assertEqual(len(data1["forecasts"]), 30)
        first = data1["forecasts"][0]
        for key in (
            "routeId",
            "routeLabel",
            "date",
            "predictedPassengers",
            "lastYearPassengers",
            "capacitySeats",
            "busesNeeded",
            "busGap",
            "reasonSummary",
        ):
            self.assertIn(key, first)
        self.assertGreater(first["predictedPassengers"], 0)
        self.assertGreaterEqual(first["busesNeeded"], 1)

        all_res = api.get_forecast(route_id="ALL", days=7, start_date="2026-12-10")
        all_rows = all_res["forecasts"]
        self.assertEqual(len(all_rows), 42)
        self.assertEqual(sorted({row["routeId"] for row in all_rows}), ["R1", "R2", "R3", "R4", "R5", "R6"])

    def test_festival_window_and_error_handling(self):
        pongal = api.get_forecast(route_id="R1", days=3, start_date="2027-01-13")
        rows = pongal["forecasts"]
        self.assertTrue(any(r.get("festivalName") for r in rows), "Expected Pongal/Sankranti festival marker")

        with self.assertRaises(HTTPException) as bad_route_ctx:
            api.get_forecast(route_id="UNKNOWN", days=7, start_date="2026-12-10")
        self.assertEqual(bad_route_ctx.exception.status_code, 404)

        with self.assertRaises(HTTPException) as bad_date_ctx:
            api.get_forecast(route_id="R1", days=7, start_date="10-12-2026")
        self.assertEqual(bad_date_ctx.exception.status_code, 400)


if __name__ == "__main__":
    unittest.main()
