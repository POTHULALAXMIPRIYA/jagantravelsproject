import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";

function MissedDemandSvgChart({ items }) {
  const rows = Array.isArray(items) ? items.slice(0, 10) : [];
  if (rows.length === 0) return null;

  const maxVal = Math.max(
    10,
    ...rows.map((r) => (r.soldOutSearches || 0) + (r.failedSeatAttempts || 0) + (r.criticalLowSeatSearches || 0))
  );
  const svgWidth = Math.max(720, rows.length * 84);
  const svgHeight = 235;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 28;
  const padBottom = 52;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yPos = (val) => padTop + plotH - (Math.min(maxVal, Math.max(0, val)) / maxVal) * plotH;
  const colW = plotW / rows.length;
  const barW = Math.min(34, Math.max(16, colW * 0.48));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px", marginBottom: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px", fontSize: "0.76rem", fontWeight: "700" }}>
        <span style={{ color: "#0f172a", fontWeight: "800" }}>
          Top Constrained Trips by Turned-Away Search Volume
        </span>
        <div style={{ display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "#dc2626" }}>■ Sold-Out Searches (0 Seats Left)</span>
          <span style={{ color: "#7c3aed" }}>■ Checkout Seat Blocks</span>
          <span style={{ color: "#f59e0b" }}>■ Critical Low-Seat Searches (1–5 Left)</span>
        </div>
      </div>

      <div style={{ overflowX: "auto", overflowY: "hidden" }}>
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ width: "100%", minWidth: "560px", height: "auto", display: "block" }}>
          {ticks.map((tv) => {
            const y = yPos(tv);
            return (
              <g key={tv}>
                <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={tv === 0 ? undefined : "3 3"} />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="#64748b">
                  {tv}
                </text>
              </g>
            );
          })}
          <line x1={padLeft} y1={padTop + plotH} x2={svgWidth - padRight} y2={padTop + plotH} stroke="#94a3b8" strokeWidth="1.4" />

          {rows.map((r, idx) => {
            const cx = padLeft + idx * colW + colW / 2;
            const soldOut = r.soldOutSearches || 0;
            const failed = r.failedSeatAttempts || 0;
            const critical = r.criticalLowSeatSearches || 0;
            const totalHits = soldOut + failed + critical;

            const hSold = soldOut > 0 ? Math.max(3, (soldOut / maxVal) * plotH) : 0;
            const hFail = failed > 0 ? Math.max(3, (failed / maxVal) * plotH) : 0;
            const hCrit = critical > 0 ? Math.max(3, (critical / maxVal) * plotH) : 0;

            const ySold = padTop + plotH - hSold;
            const yFail = ySold - hFail;
            const yCrit = yFail - hCrit;
            const topY = Math.min(yCrit, yFail, ySold);

            const shortRoute = `${(r.originCity || "").slice(0, 3)}➔${(r.destinationCity || "").slice(0, 3)}`;

            return (
              <g key={`${r.routeCode}-${r.date}-${idx}`}>
                {hSold > 0 && <rect x={cx - barW / 2} y={ySold} width={barW} height={hSold} rx="2" fill="#dc2626" />}
                {hFail > 0 && <rect x={cx - barW / 2} y={yFail} width={barW} height={hFail} rx="2" fill="#7c3aed" />}
                {hCrit > 0 && <rect x={cx - barW / 2} y={yCrit} width={barW} height={hCrit} rx="2" fill="#f59e0b" />}
                <text x={cx} y={Math.max(12, topY - 6)} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0f172a">
                  {totalHits > 0 ? `${totalHits}` : "0 left"}
                </text>
                <text x={cx} y={padTop + plotH + 15} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1e293b">
                  {shortRoute}
                </text>
                <text x={cx} y={padTop + plotH + 29} textAnchor="middle" fontSize="9" fontWeight="700" fill="#64748b">
                  {String(r.date || "").slice(5)} ({r.dayOfWeek})
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function MissedDemandPanel({ showAlert, onFleetChanged }) {
  const [routeOpen, setRouteOpen] = useState(false);
  const [hoveredRoute, setHoveredRoute] = useState(null);
  const routeRef = useRef(null);
  const [modeOpen, setModeOpen] = useState(false);
  const [hoveredMode, setHoveredMode] = useState(null);
  const modeRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (routeRef.current && !routeRef.current.contains(e.target)) {
        setRouteOpen(false);
      }
      if (modeRef.current && !modeRef.current.contains(e.target)) {
        setModeOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const [routeFilter, setRouteFilter] = useState("ALL");
  const [horizonDays, setHorizonDays] = useState(14);
  const [mode, setMode] = useState("ALL");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState(null);
  const [simulating, setSimulating] = useState(false);

  const reloadReport = useCallback(async (r = routeFilter, d = horizonDays, sd = startDate, m = mode) => {
    setLoading(true);
    try {
      const res = await axios.get("/api/admin/fleet/missed-demand", {
        params: { routeId: r, days: d, startDate: sd, mode: m }
      });
      setReport(res.data || null);
    } catch (err) {
      console.error("Failed to fetch missed demand report:", err);
      if (showAlert) showAlert("Could not load Missed Demand report.");
    } finally {
      setLoading(false);
    }
  }, [routeFilter, horizonDays, startDate, mode, showAlert]);

  useEffect(() => {
    let active = true;
    axios.get("/api/admin/fleet/missed-demand", {
      params: { routeId: routeFilter, days: horizonDays, startDate, mode }
    })
      .then((res) => {
        if (active) setReport(res.data || null);
      })
      .catch((err) => {
        console.error("Failed to fetch missed demand report:", err);
      });
    return () => {
      active = false;
    };
  }, [routeFilter, horizonDays, startDate, mode]);

  const handleDispatch = async (item) => {
    const key = `${item.routeCode}-${item.date}`;
    setBusyKey(key);
    try {
      const res = await axios.post("/api/admin/fleet/missed-demand/dispatch", {
        routeCode: item.routeCode,
        originCity: item.originCity,
        destinationCity: item.destinationCity,
        date: item.date
      });
      if (showAlert) showAlert(res.data?.message || "Extra reserve bus dispatched.");
      await reloadReport();
      if (onFleetChanged) onFleetChanged();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not dispatch reserve bus.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSimulatePoc = async () => {
    setSimulating(true);
    try {
      const res = await axios.post("/api/admin/fleet/missed-demand/simulate-poc", null, {
        params: { startDate }
      });
      if (showAlert) showAlert(res.data?.message || "Simulated sold-out search demand for POC testing.");
      await reloadReport();
      if (onFleetChanged) onFleetChanged();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not simulate demo searches.");
    } finally {
      setSimulating(false);
    }
  };

  const handleClearDemo = async () => {
    setSimulating(true);
    try {
      const res = await axios.delete("/api/admin/fleet/missed-demand/demo");
      if (showAlert) showAlert(`Cleared ${res.data?.removedIntents || 0} demo search logs.`);
      await reloadReport();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not clear demo search logs.");
    } finally {
      setSimulating(false);
    }
  };

  const items = Array.isArray(report?.items) ? report.items : [];

  return (
    <div style={{ animation: "fadeIn 0.3s ease-in-out", textAlign: "left" }}>
      {/* Header & Controls */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "900", color: "#0f172a" }}>
            Missed Demand Report (Sold-Out Searches)
          </h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "0.84rem", color: "#64748b", fontWeight: "500" }}>
            Tracks customer searches when 0 seats remain (plus critical &le;5 seat searches &amp; checkout blocks) so you can dispatch extra buses where demand already exists.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={simulating}
            onClick={handleSimulatePoc}
            style={{
              padding: "8px 13px", background: "#faf5ff", border: "1px solid #d8b4fe",
              color: "#6b21a8", borderRadius: "9px", fontSize: "0.78rem", fontWeight: "800",
              cursor: "pointer", opacity: simulating ? 0.6 : 1
            }}
          >
            {simulating ? "Working..." : "Simulate Sold-Out Searches (POC Demo)"}
          </button>
          <button
            type="button"
            disabled={simulating}
            onClick={handleClearDemo}
            style={{
              padding: "8px 12px", background: "#f8fafc", border: "1px solid #cbd5e1",
              color: "#475569", borderRadius: "9px", fontSize: "0.78rem", fontWeight: "700",
              cursor: "pointer"
            }}
          >
            Clear Demo Logs
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div style={{
        display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", justifyContent: "space-between",
        background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px 14px", marginBottom: "18px"
      }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <div ref={routeRef} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setRouteOpen((prev) => !prev)}
              style={{
                padding: "7px 10px",
                borderRadius: "8px",
                border: routeOpen ? "1.5px solid #cf2e2e" : "1px solid #cbd5e1",
                fontSize: "0.82rem",
                fontWeight: "700",
                background: "#ffffff",
                color: "#1e293b",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                cursor: "pointer"
              }}
            >
              <span>
                {({
                  ALL: "All 6 Key Routes",
                  R1: "Bengaluru ➔ Chennai",
                  R2: "Chennai ➔ Bengaluru",
                  R3: "Bengaluru ➔ Vijayawada",
                  R4: "Vijayawada ➔ Bengaluru",
                  R5: "Chennai ➔ Madurai",
                  R6: "Madurai ➔ Chennai"
                })[routeFilter] || "All 6 Key Routes"}
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={{ transform: routeOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {routeOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  left: 0,
                  minWidth: "210px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                  zIndex: 50,
                  overflow: "hidden"
                }}
              >
                {[
                  { value: "ALL", label: "All 6 Key Routes" },
                  { value: "R1", label: "Bengaluru ➔ Chennai" },
                  { value: "R2", label: "Chennai ➔ Bengaluru" },
                  { value: "R3", label: "Bengaluru ➔ Vijayawada" },
                  { value: "R4", label: "Vijayawada ➔ Bengaluru" },
                  { value: "R5", label: "Chennai ➔ Madurai" },
                  { value: "R6", label: "Madurai ➔ Chennai" }
                ].map((opt) => {
                  const isSelected = routeFilter === opt.value;
                  const isHovered = hoveredRoute === opt.value;
                  return (
                    <div
                      key={opt.value}
                      onMouseEnter={() => setHoveredRoute(opt.value)}
                      onMouseLeave={() => setHoveredRoute(null)}
                      onClick={() => {
                        setRouteFilter(opt.value);
                        setRouteOpen(false);
                      }}
                      style={{
                        padding: "9px 12px",
                        fontSize: "0.82rem",
                        fontWeight: isSelected ? "800" : "600",
                        cursor: "pointer",
                        background: isSelected ? "#cf2e2e" : isHovered ? "#fef2f2" : "#ffffff",
                        color: isSelected ? "#ffffff" : isHovered ? "#cf2e2e" : "#334155",
                        transition: "background 0.12s, color 0.12s"
                      }}
                    >
                      {opt.label}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setHorizonDays(d)}
              style={{
                padding: "7px 11px", borderRadius: "8px", fontSize: "0.78rem", fontWeight: "800", cursor: "pointer",
                border: horizonDays === d ? "1px solid #cf2e2e" : "1px solid #cbd5e1",
                background: horizonDays === d ? "#cf2e2e" : "#ffffff",
                color: horizonDays === d ? "#ffffff" : "#334155",
                transition: "all 0.15s"
              }}
            >
              Next {d} Days
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <div ref={modeRef} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setModeOpen((prev) => !prev)}
              style={{
                padding: "7px 10px",
                borderRadius: "8px",
                border: modeOpen ? "1.5px solid #cf2e2e" : "1px solid #cbd5e1",
                fontSize: "0.8rem",
                fontWeight: "700",
                background: "#ffffff",
                color: "#1e293b",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                cursor: "pointer"
              }}
            >
              <span>{mode === "SOLD_OUT" ? "Sold-Out Only (0 Seats Left)" : "All Unmet Demand Signals"}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={{ transform: modeOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {modeOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  left: 0,
                  minWidth: "230px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                  zIndex: 50,
                  overflow: "hidden"
                }}
              >
                {[
                  { value: "ALL", label: "All Unmet Demand Signals" },
                  { value: "SOLD_OUT", label: "Sold-Out Only (0 Seats Left)" }
                ].map((opt) => {
                  const isSelected = mode === opt.value;
                  const isHovered = hoveredMode === opt.value;
                  return (
                    <div
                      key={opt.value}
                      onMouseEnter={() => setHoveredMode(opt.value)}
                      onMouseLeave={() => setHoveredMode(null)}
                      onClick={() => {
                        setMode(opt.value);
                        setModeOpen(false);
                      }}
                      style={{
                        padding: "9px 12px",
                        fontSize: "0.8rem",
                        fontWeight: isSelected ? "800" : "600",
                        cursor: "pointer",
                        background: isSelected ? "#cf2e2e" : isHovered ? "#fef2f2" : "#ffffff",
                        color: isSelected ? "#ffffff" : isHovered ? "#cf2e2e" : "#334155",
                        transition: "background 0.12s, color 0.12s"
                      }}
                    >
                      {opt.label}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", fontWeight: "700", color: "#475569" }}>
            From:
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }}
            />
          </label>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: "14px", marginBottom: "20px" }}>
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#991b1b", textTransform: "uppercase" }}>Sold-Out Searches</div>
          <div style={{ fontSize: "1.55rem", fontWeight: "900", color: "#7f1d1d" }}>
            {(report?.totalSoldOutSearches || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#b91c1c" }}>
            +{report?.totalFailedSeatAttempts || 0} blocked checkout attempts
          </div>
        </div>

        <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#92400e", textTransform: "uppercase" }}>Est. Missed Passengers</div>
          <div style={{ fontSize: "1.55rem", fontWeight: "900", color: "#78350f" }}>
            {(report?.totalEstimatedMissedPassengers || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#b45309" }}>
            Across {report?.totalOpportunities || 0} constrained trip dates
          </div>
        </div>

        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#065f46", textTransform: "uppercase" }}>Missed Revenue Opportunity</div>
          <div style={{ fontSize: "1.55rem", fontWeight: "900", color: "#064e3b" }}>
            ₹{(report?.totalMissedRevenueInr || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#047857" }}>
            Capturable by adding reserve buses
          </div>
        </div>

        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#1e40af", textTransform: "uppercase" }}>Top Constrained Route</div>
          <div style={{ fontSize: "1.12rem", fontWeight: "900", color: "#1e3a8a", marginTop: "4px" }}>
            {report?.topMissedRoute || "None yet"}
          </div>
          <div style={{ fontSize: "0.74rem", color: "#1d4ed8", marginTop: "2px" }}>
            Highest unmet passenger searches
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: "28px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
          Scanning search logs and seat capacity...
        </div>
      ) : items.length === 0 ? (
        <div style={{
          padding: "32px", textAlign: "center", background: "#f8fafc",
          border: "1px dashed #cbd5e1", borderRadius: "14px", color: "#475569"
        }}>
          <div style={{ fontSize: "1rem", fontWeight: "800", marginBottom: "6px" }}>
            No Sold-Out or Critical-Seat Searches Recorded Yet
          </div>
          <div style={{ fontSize: "0.82rem", maxWidth: "560px", margin: "0 auto", lineHeight: "1.5" }}>
            Every passenger search on the booking page is now automatically logged with live open-seat counts. You can test the report right away using <strong>Simulate Sold-Out Searches (POC Demo)</strong> above, or search a sold-out date on the passenger portal.
          </div>
        </div>
      ) : (
        <>
          <MissedDemandSvgChart items={items} />

          <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "14px", overflow: "hidden" }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem", textAlign: "left" }}>
                <thead style={{ background: "#f1f5f9", borderBottom: "1.5px solid #cbd5e1" }}>
                  <tr>
                    <th style={{ padding: "11px" }}>Route &amp; Date</th>
                    <th style={{ padding: "11px", textAlign: "center" }}>Live Seats Open</th>
                    <th style={{ padding: "11px", textAlign: "right" }}>Sold-Out Searches</th>
                    <th style={{ padding: "11px", textAlign: "right" }}>Est. Lost Seats</th>
                    <th style={{ padding: "11px", textAlign: "right" }}>Missed Revenue</th>
                    <th style={{ padding: "11px" }}>Why &amp; Fleet Readiness</th>
                    <th style={{ padding: "11px", textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const key = `${item.routeCode}-${item.date}`;
                    const busy = busyKey === key;
                    const canDispatch = (item.reserveBusesFreeCount || 0) > 0;
                    const priorityColor = item.priority === "HIGH" ? "#dc2626" : (item.priority === "MEDIUM" ? "#d97706" : "#2563eb");

                    return (
                      <tr key={key} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "11px", whiteSpace: "nowrap" }}>
                          <div style={{ fontWeight: "800", color: "#0f172a" }}>{item.routeLabel}</div>
                          <div style={{ fontSize: "0.74rem", color: "#475569", fontWeight: "700" }}>
                            {item.date} ({item.dayOfWeek})
                            <span style={{
                              marginLeft: "6px", padding: "1px 6px", borderRadius: "999px", fontSize: "0.66rem",
                              background: "#f1f5f9", color: priorityColor, fontWeight: "800"
                            }}>
                              {item.priority}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: "11px", textAlign: "center", fontWeight: "800", color: item.openSeatsNow === 0 ? "#dc2626" : "#059669" }}>
                          {item.openSeatsNow} / {item.scheduledTotalSeats}
                          <div style={{ fontSize: "0.68rem", color: "#64748b", fontWeight: "600" }}>
                            {item.scheduledBuses} buses running
                          </div>
                        </td>
                        <td style={{ padding: "11px", textAlign: "right", fontWeight: "900", color: "#dc2626" }}>
                          {item.soldOutSearches}
                          {item.failedSeatAttempts > 0 && (
                            <div style={{ fontSize: "0.68rem", color: "#7c3aed" }}>+{item.failedSeatAttempts} checkout blocks</div>
                          )}
                        </td>
                        <td style={{ padding: "11px", textAlign: "right", fontWeight: "900", color: "#1e293b" }}>
                          {item.estimatedMissedPassengers} pax
                          <div style={{ fontSize: "0.68rem", color: "#64748b", fontWeight: "700" }}>
                            Rec: +{item.recommendedExtraBuses} bus
                          </div>
                        </td>
                        <td style={{ padding: "11px", textAlign: "right", fontWeight: "900", color: "#059669" }}>
                          ₹{(item.estimatedMissedRevenueInr || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: "11px", fontSize: "0.74rem", color: "#334155" }}>
                          <div style={{ fontWeight: "700" }}>{item.summaryReason}</div>
                          <div style={{ color: "#64748b", marginTop: "2px" }}>
                            Reserve ready: <strong>{item.recommendedReserveBus}</strong> ({item.reserveBusesFreeCount} free) · Driver: <strong>{item.recommendedDriver}</strong>
                          </div>
                        </td>
                        <td style={{ padding: "11px", textAlign: "center", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            disabled={busy || !canDispatch}
                            onClick={() => handleDispatch(item)}
                            style={{
                              padding: "7px 11px", borderRadius: "8px", border: "none", fontSize: "0.74rem", fontWeight: "800",
                              cursor: canDispatch ? "pointer" : "not-allowed",
                              background: canDispatch ? "#059669" : "#e2e8f0",
                              color: canDispatch ? "#ffffff" : "#64748b",
                              opacity: busy ? 0.6 : 1
                            }}
                          >
                            {busy ? "Dispatching..." : (canDispatch ? "+ Dispatch Reserve Bus" : "No Reserve Free")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
