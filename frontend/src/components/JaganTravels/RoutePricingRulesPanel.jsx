import { useState, useEffect, useCallback } from "react";
import axios from "axios";

export default function RoutePricingRulesPanel({ showAlert }) {
  const [routes, setRoutes] = useState([]);
  const [savingCode, setSavingCode] = useState(null);
  const [previewRoute, setPreviewRoute] = useState("R1");
  const [previewMatrix, setPreviewMatrix] = useState(null);

  const fetchMatrix = useCallback(async (routeCode) => {
    if (!routeCode) return;
    try {
      const res = await axios.get(`/api/dynamic-pricing/route-rules/${routeCode}/preview`);
      setPreviewMatrix(res.data || null);
    } catch (err) {
      console.error("Could not load route fare preview:", err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    axios.get("/api/dynamic-pricing/route-rules")
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setRoutes(list);
        if (list.length > 0) {
          axios.get(`/api/dynamic-pricing/route-rules/${list[0].routeCode}/preview`)
            .then((pRes) => {
              if (active) setPreviewMatrix(pRes.data || null);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        console.error("Failed to fetch route pricing rules:", err);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateLocalField = (routeCode, field, value) => {
    setRoutes((prev) =>
      prev.map((r) => (r.routeCode === routeCode ? { ...r, [field]: value } : r))
    );
  };

  const handleSaveRoute = async (rule) => {
    const minF = Number(rule.minFareInr);
    const baseF = Number(rule.baseFareInr);
    const maxF = Number(rule.maxFareInr);
    if (minF <= 0 || baseF < minF || maxF < baseF) {
      if (showAlert) showAlert("Check bounds: 0 < Min Fare <= Base Fare <= Max Fare.");
      return;
    }

    setSavingCode(rule.routeCode);
    try {
      const res = await axios.put(`/api/dynamic-pricing/route-rules/${rule.routeCode}`, {
        minFareInr: minF,
        baseFareInr: baseF,
        maxFareInr: maxF,
        earlyBirdDiscountPct: Number(rule.earlyBirdDiscountPct) || 0,
        lowLoadDiscountPct: Number(rule.lowLoadDiscountPct) || 0,
        scarcitySurgePct: Number(rule.scarcitySurgePct) || 0,
        autoRulesEnabled: Boolean(rule.autoRulesEnabled)
      });
      const updated = res.data;
      setRoutes((prev) => prev.map((r) => (r.routeCode === rule.routeCode ? updated : r)));
      if (previewRoute === rule.routeCode) {
        await fetchMatrix(rule.routeCode);
      }
      if (showAlert) showAlert(`Saved fare limits & auto rules for ${rule.routeLabel}.`);
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Failed to save route pricing rule.");
    } finally {
      setSavingCode(null);
    }
  };

  const handleSelectPreview = async (routeCode) => {
    setPreviewRoute(routeCode);
    await fetchMatrix(routeCode);
  };

  return (
    <div style={{ background: "#ffffff", padding: "22px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 4px 20px rgba(15, 23, 42, 0.04)", marginBottom: "24px", textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "1.08rem", fontWeight: "900", color: "#0f172a" }}>
            Route-Wise Price Limits &amp; Auto Rules (Min / Max + Curves)
          </h4>
          <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "#64748b" }}>
            Set strict minimum &amp; maximum fares per route and tune how fares adjust automatically by <strong>days to departure</strong> and <strong>seats left</strong>.
          </p>
        </div>
      </div>

      <div style={{ marginBottom: "20px", background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.66rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "#ffffff", borderBottom: "1px solid #e2e8f0" }}>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Route</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Min (₹)</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Base (₹)</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Max (₹)</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Early Bird %</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Low Load %</th>
              <th style={{ padding: "8px 5px", whiteSpace: "nowrap" }}>Scarcity %</th>
              <th style={{ padding: "8px 5px", textAlign: "center", whiteSpace: "nowrap" }}>Auto</th>
              <th style={{ padding: "8px 5px", textAlign: "center", whiteSpace: "nowrap" }}>Live Preview</th>
              <th style={{ padding: "8px 5px", textAlign: "center", whiteSpace: "nowrap" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {routes.map((r) => {
              const busy = savingCode === r.routeCode;
              const isSelected = previewRoute === r.routeCode;
              return (
                <tr key={r.routeCode} style={{ borderBottom: "1px solid #f1f5f9", background: isSelected ? "#f8fafc" : "#ffffff" }}>
                  <td style={{ padding: "9px 10px", whiteSpace: "nowrap" }}>
                    <div style={{ fontWeight: "800", color: "#0f172a" }}>{r.routeLabel}</div>
                    <div style={{ fontSize: "0.68rem", color: "#64748b", fontWeight: "700" }}>{r.routeCode}</div>
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="100"
                      value={r.minFareInr ?? 750}
                      onChange={(e) => updateLocalField(r.routeCode, "minFareInr", e.target.value)}
                      style={{ width: "56px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="100"
                      value={r.baseFareInr ?? 1000}
                      onChange={(e) => updateLocalField(r.routeCode, "baseFareInr", e.target.value)}
                      style={{ width: "56px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="100"
                      value={r.maxFareInr ?? 1650}
                      onChange={(e) => updateLocalField(r.routeCode, "maxFareInr", e.target.value)}
                      style={{ width: "56px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="0"
                      max="40"
                      value={r.earlyBirdDiscountPct ?? 10}
                      onChange={(e) => updateLocalField(r.routeCode, "earlyBirdDiscountPct", e.target.value)}
                      style={{ width: "46px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="0"
                      max="40"
                      value={r.lowLoadDiscountPct ?? 10}
                      onChange={(e) => updateLocalField(r.routeCode, "lowLoadDiscountPct", e.target.value)}
                      style={{ width: "46px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px" }}>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={r.scarcitySurgePct ?? 15}
                      onChange={(e) => updateLocalField(r.routeCode, "scarcitySurgePct", e.target.value)}
                      style={{ width: "46px", padding: "4px 5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.7rem", fontWeight: "700" }}
                    />
                  </td>
                  <td style={{ padding: "9px 6px", textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(r.autoRulesEnabled)}
                      onChange={(e) => updateLocalField(r.routeCode, "autoRulesEnabled", e.target.checked)}
                      style={{ width: "16px", height: "16px", cursor: "pointer" }}
                    />
                  </td>
                  <td style={{ padding: "9px 8px", textAlign: "center", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
                    <span style={{ color: "#059669", fontWeight: "800" }}>₹{r.previewEarly20d}</span>
                    {" → "}
                    <span style={{ color: "#1e293b", fontWeight: "800" }}>₹{r.previewNormal7d}</span>
                    {" → "}
                    <span style={{ color: "#dc2626", fontWeight: "800" }}>₹{r.previewScarcity3Seats}</span>
                  </td>
                  <td style={{ padding: "9px 8px", textAlign: "center", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", gap: "6px" }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveRoute(r)}
                        style={{ padding: "5px 10px", background: "#cf2e2e", color: "#fff", border: "none", borderRadius: "6px", fontSize: "0.74rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                      >
                        {busy ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectPreview(r.routeCode)}
                        style={{
                          padding: "5px 9px",
                          background: isSelected ? "#0f172a" : "#eff6ff",
                          color: isSelected ? "#ffffff" : "#1d4ed8",
                          border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "800", cursor: "pointer"
                        }}
                      >
                        Curve
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Fare Curve Matrix Preview */}
      {previewMatrix && Array.isArray(previewMatrix.matrix) && (
        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
            <div style={{ fontSize: "0.84rem", fontWeight: "800", color: "#0f172a" }}>
              Auto-Pricing Curve Preview: {previewMatrix.routeLabel} (Protected Range: ₹{previewMatrix.minFareInr} – ₹{previewMatrix.maxFareInr})
            </div>
            <div style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: "700" }}>
              Base Fare: ₹{previewMatrix.baseFareInr} · {previewMatrix.totalSeats}-Seat Bus
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.76rem", textAlign: "center" }}>
              <thead>
                <tr style={{ borderBottom: "1.5px solid #cbd5e1", background: "#ffffff" }}>
                  <th style={{ padding: "8px", textAlign: "left" }}>Days Before Departure</th>
                  {(previewMatrix.seatsBuckets || []).map((sb) => (
                    <th key={sb} style={{ padding: "8px" }}>{sb} Seats Left</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewMatrix.matrix.map((row) => (
                  <tr key={row.daysBeforeDeparture} style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "8px", textAlign: "left", fontWeight: "800", color: "#334155" }}>
                      {row.daysBeforeDeparture} {row.daysBeforeDeparture === 1 ? "day" : "days"} before ({row.date})
                    </td>
                    {(row.cells || []).map((cell) => {
                      const atFloor = Math.abs(cell.fare - previewMatrix.minFareInr) < 1;
                      const atCap = Math.abs(cell.fare - previewMatrix.maxFareInr) < 1;
                      return (
                        <td key={cell.seatsLeft} title={cell.reason} style={{ padding: "8px", fontWeight: "900", color: atCap ? "#dc2626" : (atFloor ? "#059669" : "#1e293b") }}>
                          ₹{cell.fare}
                          {atCap && <span style={{ display: "block", fontSize: "0.64rem", color: "#dc2626" }}>Max Cap</span>}
                          {atFloor && <span style={{ display: "block", fontSize: "0.64rem", color: "#059669" }}>Min Floor</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
