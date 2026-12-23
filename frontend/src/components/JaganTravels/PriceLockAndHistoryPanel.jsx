import { useState, useEffect, useCallback } from "react";
import axios from "axios";

const ROUTE_OPTIONS = [
  { code: "R1", label: "R1 · Bengaluru ➔ Chennai" },
  { code: "R2", label: "R2 · Chennai ➔ Bengaluru" },
  { code: "R3", label: "R3 · Bengaluru ➔ Vijayawada" },
  { code: "R4", label: "R4 · Vijayawada ➔ Bengaluru" },
  { code: "R5", label: "R5 · Chennai ➔ Madurai" },
  { code: "R6", label: "R6 · Madurai ➔ Chennai" }
];

export default function PriceLockAndHistoryPanel({ buses, showAlert }) {
  const [locks, setLocks] = useState([]);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(10);

  const [applyMode, setApplyMode] = useState("BUS"); // BUS | ROUTE
  const [selectedBusId, setSelectedBusId] = useState("");
  const [selectedRouteCode, setSelectedRouteCode] = useState("R1");
  const [journeyDate, setJourneyDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  });
  const [lockedFare, setLockedFare] = useState(1500);
  const [reason, setReason] = useState("");
  const [submittingLock, setSubmittingLock] = useState(false);

  // History filters
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const reloadData = useCallback(async (cType = typeFilter, dt = dateFilter, q = searchQuery) => {
    setLoadingHistory(true);
    try {
      const [lockRes, histRes] = await Promise.all([
        axios.get("/api/dynamic-pricing/locks"),
        axios.get("/api/dynamic-pricing/history", {
          params: {
            changeType: cType,
            ...(dt ? { travelDate: dt } : {}),
            ...(q.trim() ? { q: q.trim() } : {})
          }
        })
      ]);
      setLocks(Array.isArray(lockRes.data) ? lockRes.data : []);
      setHistory(Array.isArray(histRes.data) ? histRes.data : []);
    } catch (err) {
      console.error("Error loading price locks or history:", err);
    } finally {
      setLoadingHistory(false);
    }
  }, [typeFilter, dateFilter, searchQuery]);

  useEffect(() => {
    let active = true;
    Promise.all([
      axios.get("/api/dynamic-pricing/locks"),
      axios.get("/api/dynamic-pricing/history", {
        params: {
          changeType: typeFilter,
          ...(dateFilter ? { travelDate: dateFilter } : {}),
          ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
        }
      })
    ])
      .then(([lockRes, histRes]) => {
        if (!active) return;
        setLocks(Array.isArray(lockRes.data) ? lockRes.data : []);
        setHistory(Array.isArray(histRes.data) ? histRes.data : []);
      })
      .catch((err) => {
        console.error("Error loading price locks or history:", err);
      });
    return () => {
      active = false;
    };
  }, [typeFilter, dateFilter, searchQuery]);

  const handleLockSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      if (showAlert) showAlert("Please enter a reason before locking a fare.");
      return;
    }
    if (applyMode === "BUS" && !selectedBusId) {
      if (showAlert) showAlert("Please select a bus schedule to lock.");
      return;
    }

    setSubmittingLock(true);
    try {
      const payload = {
        applyToRoute: applyMode === "ROUTE",
        busId: applyMode === "BUS" ? Number(selectedBusId) : null,
        routeCode: applyMode === "ROUTE" ? selectedRouteCode : null,
        journeyDate,
        lockedFare: Number(lockedFare),
        reason: reason.trim(),
        lockedBy: "Admin"
      };
      const res = await axios.post("/api/dynamic-pricing/locks", payload);
      if (showAlert) showAlert(res.data?.message || "Fare locked successfully.");
      setReason("");
      await reloadData();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Failed to lock ticket price.");
    } finally {
      setSubmittingLock(false);
    }
  };

  const handleUnlock = async (lock) => {
    try {
      const res = await axios.delete(`/api/dynamic-pricing/locks/${lock.id}`);
      if (showAlert) showAlert(res.data?.message || "Price lock removed.");
      await reloadData();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not unlock fare.");
    }
  };

  const safeBuses = Array.isArray(buses) ? buses : [];

  const badgeStyle = (changeType) => {
    const ct = (changeType || "AUTO_RULE").toUpperCase();
    if (ct === "MANUAL_LOCK") return { bg: "#fee2e2", fg: "#991b1b", label: "MANUAL LOCK" };
    if (ct === "MANUAL_UNLOCK") return { bg: "#f1f5f9", fg: "#475569", label: "UNLOCKED" };
    if (ct === "ROUTE_RULE_UPDATE") return { bg: "#eff6ff", fg: "#1e40af", label: "ROUTE RULE" };
    return { bg: "#ecfdf5", fg: "#065f46", label: "AUTO PRICING" };
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", marginBottom: "24px", textAlign: "left" }}>
      {/* Manual Price Lock Section */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(300px, 410px) 1fr", gap: "20px", alignItems: "start" }}>
        {/* Left: Lock Form */}
        <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
          <h4 style={{ margin: "0 0 6px 0", fontSize: "1.05rem", fontWeight: "900", color: "#0f172a" }}>
            Manual Price Lock (Override)
          </h4>
          <p style={{ margin: "0 0 14px 0", fontSize: "0.78rem", color: "#64748b" }}>
            Pin a fixed ticket fare for any bus or route on a chosen date — automatic surge/discount rules will pause for locked fares.
          </p>

          <form onSubmit={handleLockSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", gap: "8px" }}>
              {[
                { id: "BUS", label: "Single Bus" },
                { id: "ROUTE", label: "All Buses on Route" }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setApplyMode(m.id)}
                  style={{
                    flex: 1, padding: "8px", borderRadius: "8px", fontSize: "0.76rem", fontWeight: "800", cursor: "pointer",
                    border: applyMode === m.id ? "1px solid #0f172a" : "1px solid #cbd5e1",
                    background: applyMode === m.id ? "#0f172a" : "#f8fafc",
                    color: applyMode === m.id ? "#ffffff" : "#334155"
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {applyMode === "BUS" ? (
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Select Bus *
                </label>
                <select
                  value={selectedBusId}
                  onChange={(e) => {
                    const idVal = e.target.value;
                    setSelectedBusId(idVal);
                    const matched = safeBuses.find((b) => String(b.id) === idVal);
                    if (matched && matched.price) setLockedFare(Math.round(matched.price));
                  }}
                  required
                  style={{ width: "100%", padding: "9px 8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }}
                >
                  <option value="">-- Choose Bus Schedule --</option>
                  {safeBuses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.busCode ? `[${b.busCode}] ` : ""}{b.name} · {b.from}➔{b.to} (Base ₹{b.price})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Select Key Route *
                </label>
                <select
                  value={selectedRouteCode}
                  onChange={(e) => setSelectedRouteCode(e.target.value)}
                  style={{ width: "100%", padding: "9px 8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem", fontWeight: "700" }}
                >
                  {ROUTE_OPTIONS.map((r) => (
                    <option key={r.code} value={r.code}>{r.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Journey Date *
                </label>
                <input
                  type="date"
                  required
                  value={journeyDate}
                  onChange={(e) => setJourneyDate(e.target.value)}
                  style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem", boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Locked Fare (₹) *
                </label>
                <input
                  type="number"
                  min="100"
                  required
                  value={lockedFare}
                  onChange={(e) => setLockedFare(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", fontWeight: "900", boxSizing: "border-box" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                Lock Reason * (Saved in Audit History)
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Match competitor price, Holiday flat fare"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem", boxSizing: "border-box" }}
              />
            </div>

            <button
              type="submit"
              disabled={submittingLock}
              style={{
                width: "100%", padding: "10px", background: "#cf2e2e", color: "#ffffff",
                border: "none", borderRadius: "8px", fontSize: "0.84rem", fontWeight: "800",
                cursor: "pointer", opacity: submittingLock ? 0.65 : 1
              }}
            >
              {submittingLock ? "Locking Fare..." : "🔒 Lock Ticket Price"}
            </button>
          </form>
        </div>

        {/* Right: Active Locks List */}
        <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <h4 style={{ margin: 0, fontSize: "1.02rem", fontWeight: "900", color: "#0f172a" }}>
              Active Manual Price Locks ({locks.length})
            </h4>
          </div>

          {locks.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "10px", color: "#64748b", fontSize: "0.82rem" }}>
              No manual fare locks active right now — all buses are following route auto-pricing rules.
            </div>
          ) : (
            <div style={{ overflowX: "auto", maxHeight: "340px", overflowY: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem", textAlign: "left" }}>
                <thead style={{ position: "sticky", top: 0, background: "#f1f5f9", zIndex: 1 }}>
                  <tr style={{ borderBottom: "1.5px solid #cbd5e1" }}>
                    <th style={{ padding: "9px" }}>Bus &amp; Route</th>
                    <th style={{ padding: "9px" }}>Date</th>
                    <th style={{ padding: "9px", textAlign: "right" }}>Prev → Locked</th>
                    <th style={{ padding: "9px" }}>Reason</th>
                    <th style={{ padding: "9px", textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {locks.map((lk) => (
                    <tr key={lk.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "9px" }}>
                        <div style={{ fontWeight: "800", color: "#0f172a" }}>
                          {lk.busCode ? `[${lk.busCode}] ` : ""}{lk.busName}
                        </div>
                        <div style={{ fontSize: "0.7rem", color: "#64748b" }}>{lk.routeLabel}</div>
                      </td>
                      <td style={{ padding: "9px", fontWeight: "700", whiteSpace: "nowrap" }}>{lk.journeyDate}</td>
                      <td style={{ padding: "9px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <span style={{ color: "#64748b", fontSize: "0.72rem" }}>₹{lk.previousFare ?? "-"} → </span>
                        <strong style={{ color: "#cf2e2e", fontSize: "0.86rem" }}>₹{lk.lockedFare}</strong>
                      </td>
                      <td style={{ padding: "9px", color: "#334155", fontSize: "0.74rem" }}>
                        {lk.reason}
                        <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>By {lk.lockedBy}</div>
                      </td>
                      <td style={{ padding: "9px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => handleUnlock(lk)}
                          style={{ padding: "5px 9px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#334155", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "800", cursor: "pointer" }}
                        >
                          Unlock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Price Change History Audit Log */}
      <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
          <div>
            <h4 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "900", color: "#0f172a" }}>
              Price Change History &amp; Audit Log ({history.length})
            </h4>
            <p style={{ margin: "3px 0 0 0", fontSize: "0.78rem", color: "#64748b" }}>
              Every manual fare lock, unlock, route rule change, and automatic dynamic price update recorded with reason &amp; timestamp.
            </p>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.78rem", fontWeight: "700" }}
            >
              <option value="ALL">All Change Types</option>
              <option value="MANUAL_LOCK">Manual Locks</option>
              <option value="MANUAL_UNLOCK">Manual Unlocks</option>
              <option value="ROUTE_RULE_UPDATE">Route Rule Changes</option>
              <option value="AUTO_RULE">Auto Pricing Shifts</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Filter by Travel Date"
              style={{ padding: "6px 8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.78rem" }}
            />

            <input
              type="text"
              placeholder="Search bus, route, reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.78rem", minWidth: "180px" }}
            />
          </div>
        </div>

        {loadingHistory ? (
          <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
            Loading fare change history...
          </div>
        ) : history.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center", background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "10px", color: "#64748b", fontSize: "0.8rem" }}>
            No fare change history recorded for this filter yet. Lock a fare, update a route rule, or run a live customer search to see entries here.
          </div>
        ) : (
          <div style={{ overflowX: "auto", background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem", textAlign: "left" }}>
              <thead style={{ background: "#ffffff" }}>
                <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>When</th>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Type</th>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Bus / Route</th>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Travel Date</th>
                  <th style={{ padding: "10px 8px", textAlign: "right", whiteSpace: "nowrap" }}>Previous → New Fare</th>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>By</th>
                  <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Reason / Factors</th>
                </tr>
              </thead>
              <tbody>
                {history.slice((historyPage - 1) * historyRowsPerPage, historyPage * historyRowsPerPage).map((h) => {
                  const badge = badgeStyle(h.changeType);
                  const prev = h.previousFare ?? h.baseFare;
                  const diff = prev != null && h.finalFare != null ? Math.round(h.finalFare - prev) : 0;
                  return (
                    <tr key={h.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "9px", whiteSpace: "nowrap", fontSize: "0.72rem", color: "#64748b" }}>
                        {h.pricingTimestamp ? String(h.pricingTimestamp).replace("T", " ").slice(0, 16) : "-"}
                      </td>
                      <td style={{ padding: "9px", whiteSpace: "nowrap" }}>
                        <span style={{ padding: "2px 8px", borderRadius: "999px", fontSize: "0.66rem", fontWeight: "800", background: badge.bg, color: badge.fg }}>
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: "9px" }}>
                        <div style={{ fontWeight: "800", color: "#0f172a" }}>{h.busName || "-"}</div>
                        <div style={{ fontSize: "0.7rem", color: "#64748b" }}>{h.route || "-"}</div>
                      </td>
                      <td style={{ padding: "9px", fontWeight: "700", whiteSpace: "nowrap" }}>{h.travelDate || "-"}</td>
                      <td style={{ padding: "9px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <span style={{ color: "#64748b" }}>₹{prev != null ? Math.round(prev) : "-"} → </span>
                        <strong style={{ color: "#0f172a" }}>₹{h.finalFare != null ? Math.round(h.finalFare) : "-"}</strong>
                        {diff !== 0 && (
                          <span style={{ marginLeft: "5px", fontSize: "0.7rem", fontWeight: "800", color: diff > 0 ? "#dc2626" : "#059669" }}>
                            ({diff > 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`})
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "9px", fontSize: "0.74rem", fontWeight: "700", color: "#334155" }}>{h.changedBy || "System"}</td>
                      <td style={{ padding: "9px", fontSize: "0.74rem", color: "#475569" }}>
                        {h.changeReason || h.appliedSurges || h.appliedDiscounts || "Auto Fare Update"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {(() => {
              const totalEntries = history.length;
              const totalPages = Math.max(1, Math.ceil(totalEntries / historyRowsPerPage));
              const safePage = Math.min(historyPage, totalPages);
              const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * historyRowsPerPage + 1;
              const endEntry = Math.min(safePage * historyRowsPerPage, totalEntries);
              const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
              return (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderTop: "1px solid #e2e8f0", background: "#ffffff", flexWrap: "wrap", gap: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                    <span>
                      Showing <strong style={{ color: "#1e293b" }}>{startEntry}</strong> to <strong style={{ color: "#1e293b" }}>{endEntry}</strong> of <strong style={{ color: "#1e293b" }}>{totalEntries}</strong> entries
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span>Rows per page:</span>
                      <select
                        value={historyRowsPerPage}
                        onChange={(e) => { setHistoryRowsPerPage(Number(e.target.value)); setHistoryPage(1); }}
                        style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#1e293b", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer" }}
                      >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <button type="button" disabled={safePage <= 1} onClick={() => setHistoryPage(1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>«</button>
                    <button type="button" disabled={safePage <= 1} onClick={() => setHistoryPage(safePage - 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>‹</button>
                    {pageNumbers.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setHistoryPage(num)}
                        style={{
                          minWidth: "30px",
                          height: "30px",
                          padding: "0 8px",
                          borderRadius: "6px",
                          border: num === safePage ? "1px solid #cf2e2e" : "1px solid #e2e8f0",
                          background: num === safePage ? "#cf2e2e" : "#ffffff",
                          color: num === safePage ? "#ffffff" : "#475569",
                          cursor: "pointer",
                          fontWeight: "700",
                          fontSize: "0.78rem"
                        }}
                      >
                        {num}
                      </button>
                    ))}
                    <button type="button" disabled={safePage >= totalPages} onClick={() => setHistoryPage(safePage + 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>›</button>
                    <button type="button" disabled={safePage >= totalPages} onClick={() => setHistoryPage(totalPages)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>»</button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
