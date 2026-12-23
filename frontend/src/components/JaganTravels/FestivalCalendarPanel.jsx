import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";

const ROUTE_SCOPES = [
  { code: "ALL", label: "All 6 Key Routes (Network-Wide)" },
  { code: "R1", label: "R1 · Bengaluru ➔ Chennai" },
  { code: "R2", label: "R2 · Chennai ➔ Bengaluru" },
  { code: "R3", label: "R3 · Bengaluru ➔ Vijayawada" },
  { code: "R4", label: "R4 · Vijayawada ➔ Bengaluru" },
  { code: "R5", label: "R5 · Chennai ➔ Madurai" },
  { code: "R6", label: "R6 · Madurai ➔ Chennai" }
];

const EVENT_TYPE_DEFAULTS = {
  Festival: { demand: 30, price: 20, holidayType: "Public Holiday" },
  Pilgrimage: { demand: 40, price: 20, holidayType: "Religious Rush" },
  Strike: { demand: -35, price: 0, holidayType: "Service Disruption" },
  "Local Event": { demand: 25, price: 15, holidayType: "City / Venue Event" }
};

function createEmptyForm() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const iso = tomorrow.toISOString().split("T")[0];
  return {
    id: null,
    festivalName: "",
    festivalType: "Festival",
    stateName: "AP/TN/KA",
    holidayType: "Public Holiday",
    festivalDate: iso,
    endDate: iso,
    routeCode: "ALL",
    demandIncreasePercentage: 30,
    dynamicPricePercentage: 20,
    description: "",
    isActive: true
  };
}

export default function FestivalCalendarPanel({ showAlert, onCalendarUpdated, onOpenForecast }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(createEmptyForm);
  const [eventTypeOpen, setEventTypeOpen] = useState(false);
  const [hoveredEventType, setHoveredEventType] = useState(null);
  const eventTypeRef = useRef(null);
  const [routeScopeOpen, setRouteScopeOpen] = useState(false);
  const [hoveredRouteScope, setHoveredRouteScope] = useState(null);
  const routeScopeRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (eventTypeRef.current && !eventTypeRef.current.contains(e.target)) {
        setEventTypeOpen(false);
      }
      if (routeScopeRef.current && !routeScopeRef.current.contains(e.target)) {
        setRouteScopeOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [eventPage, setEventPage] = useState(1);
  const [eventRowsPerPage, setEventRowsPerPage] = useState(5);
  const [searchQuery, setSearchQuery] = useState("");

  const reloadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/admin/festivals");
      setEvents(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to fetch festival calendar:", err);
      if (showAlert) showAlert("Could not load festival & event calendar.");
    } finally {
      setLoading(false);
    }
  }, [showAlert]);

  useEffect(() => {
    let active = true;
    axios.get("/api/admin/festivals")
      .then((res) => {
        if (active) setEvents(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        console.error("Failed to fetch festival calendar:", err);
        if (active && showAlert) showAlert("Could not load festival & event calendar.");
      });
    return () => {
      active = false;
    };
  }, [showAlert]);

  const handleTypeChange = (nextType) => {
    const preset = EVENT_TYPE_DEFAULTS[nextType] || EVENT_TYPE_DEFAULTS.Festival;
    setForm((prev) => ({
      ...prev,
      festivalType: nextType,
      // Apply helpful default % when creating a new event
      ...(prev.id === null
        ? {
            demandIncreasePercentage: preset.demand,
            dynamicPricePercentage: preset.price,
            holidayType: preset.holidayType
          }
        : {})
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.festivalName.trim()) {
      if (showAlert) showAlert("Please enter an event or festival name.");
      return;
    }
    if (form.endDate && form.endDate < form.festivalDate) {
      if (showAlert) showAlert("End date cannot be earlier than start date.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        festivalName: form.festivalName.trim(),
        endDate: form.endDate || form.festivalDate,
        demandIncreasePercentage: parseInt(form.demandIncreasePercentage, 10) || 0,
        dynamicPricePercentage: parseInt(form.dynamicPricePercentage, 10) || 0
      };

      if (form.id) {
        await axios.put(`/api/admin/festivals/${form.id}`, payload);
        if (showAlert) showAlert(`Updated "${payload.festivalName}" — forecasts & prices synced.`);
      } else {
        await axios.post("/api/admin/festivals", payload);
        if (showAlert) showAlert(`Added "${payload.festivalName}" — forecasts & prices synced.`);
      }

      setForm(createEmptyForm());
      await reloadEvents();
      if (onCalendarUpdated) onCalendarUpdated();
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to save event.";
      if (showAlert) showAlert(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (ev) => {
    setForm({
      id: ev.id,
      festivalName: ev.festivalName || "",
      festivalType: ev.festivalType || "Festival",
      stateName: ev.stateName || "AP/TN/KA",
      holidayType: ev.holidayType || "Public Holiday",
      festivalDate: ev.festivalDate || "",
      endDate: ev.endDate || ev.festivalDate || "",
      routeCode: ev.routeCode || "ALL",
      demandIncreasePercentage: ev.demandIncreasePercentage ?? 20,
      dynamicPricePercentage: ev.dynamicPricePercentage ?? 15,
      description: ev.description || "",
      isActive: ev.isActive !== false
    });
  };

  const handleToggle = async (ev) => {
    try {
      await axios.patch(`/api/admin/festivals/${ev.id}/toggle`);
      if (showAlert) showAlert(`${ev.festivalName} is now ${ev.isActive === false ? "Active" : "Paused"}.`);
      await reloadEvents();
      if (onCalendarUpdated) onCalendarUpdated();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not toggle event status.");
    }
  };

  const handleDelete = async (ev) => {
    if (!window.confirm(`Delete "${ev.festivalName}" (${ev.festivalDate}) from the calendar?`)) {
      return;
    }
    try {
      await axios.delete(`/api/admin/festivals/${ev.id}`);
      if (form.id === ev.id) setForm(createEmptyForm());
      if (showAlert) showAlert(`Removed "${ev.festivalName}".`);
      await reloadEvents();
      if (onCalendarUpdated) onCalendarUpdated();
    } catch (err) {
      if (showAlert) showAlert(err.response?.data?.message || "Could not delete event.");
    }
  };

  const todayIso = new Date().toISOString().split("T")[0];
  const next30Date = new Date();
  next30Date.setDate(next30Date.getDate() + 30);
  const next30Iso = next30Date.toISOString().split("T")[0];

  const activeEvents = events.filter((ev) => ev.isActive !== false);
  const upcoming30Count = activeEvents.filter((ev) => {
    const end = ev.endDate || ev.festivalDate;
    return end >= todayIso && ev.festivalDate <= next30Iso;
  }).length;
  const pilgrimageCount = activeEvents.filter((ev) => (ev.festivalType || "").toLowerCase().includes("pilgrimage")).length;
  const strikeCount = activeEvents.filter((ev) => (ev.demandIncreasePercentage || 0) < 0 || (ev.festivalType || "").toLowerCase().includes("strike")).length;

  const filteredEvents = events.filter((ev) => {
    if (typeFilter !== "ALL" && (ev.festivalType || "").toLowerCase() !== typeFilter.toLowerCase()) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${ev.festivalName || ""} ${ev.description || ""} ${ev.routeCode || ""} ${ev.stateName || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const routeLabelFor = (code) => {
    const match = ROUTE_SCOPES.find((r) => r.code === (code || "ALL").toUpperCase());
    return match ? match.label : code;
  };

  return (
    <div style={{ animation: "fadeIn 0.3s ease-in-out", textAlign: "left" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "900", color: "#0f172a" }}>
            Festival &amp; Event Calendar Editor
          </h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "0.84rem", color: "#64748b", fontWeight: "500" }}>
            Add festivals, pilgrimages (Kumbh, Pushkaralu), strikes, or local events — Demand Forecasts, Bus Alerts, and Ticket Prices update automatically.
          </p>
        </div>
        {onOpenForecast && (
          <button
            type="button"
            onClick={onOpenForecast}
            style={{
              padding: "9px 14px", background: "#eff6ff", border: "1px solid #bfdbfe",
              color: "#1d4ed8", borderRadius: "10px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer"
            }}
          >
            View Impact in Demand Forecast ➔
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: "14px", marginBottom: "22px" }}>
        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#1e40af", textTransform: "uppercase" }}>Active Events</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "900", color: "#1e3a8a" }}>{activeEvents.length}</div>
          <div style={{ fontSize: "0.74rem", color: "#1d4ed8" }}>Live in Forecast &amp; Pricing</div>
        </div>
        <div style={{ background: "#faf5ff", border: "1px solid #e9d5ff", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#6b21a8", textTransform: "uppercase" }}>Next 30 Days</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "900", color: "#581c87" }}>{upcoming30Count}</div>
          <div style={{ fontSize: "0.74rem", color: "#7e22ce" }}>Upcoming travel events</div>
        </div>
        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#065f46", textTransform: "uppercase" }}>Pilgrimages</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "900", color: "#064e3b" }}>{pilgrimageCount}</div>
          <div style={{ fontSize: "0.74rem", color: "#047857" }}>Pushkaralu / Kumbh / Temple rushes</div>
        </div>
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "12px", padding: "14px" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#991b1b", textTransform: "uppercase" }}>Strikes / Disruptions</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "900", color: "#7f1d1d" }}>{strikeCount}</div>
          <div style={{ fontSize: "0.74rem", color: "#b91c1c" }}>Expected demand drops marked</div>
        </div>
      </div>

      {/* Main Split: Left Form + Right Table */}
      <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
        {/* Left: Add / Edit Event Card */}
        <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "1.02rem", fontWeight: "900", color: "#0f172a" }}>
              {form.id ? "Edit Event / Festival" : "Add New Event / Festival"}
            </h4>
            {form.id && (
              <button
                type="button"
                onClick={() => setForm(createEmptyForm())}
                style={{ fontSize: "0.74rem", fontWeight: "800", color: "#64748b", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "4px 8px", cursor: "pointer" }}
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px", alignItems: "start" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                Event Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Godavari Pushkaralu, Local Bus Strike"
                value={form.festivalName}
                onChange={(e) => setForm((p) => ({ ...p, festivalName: e.target.value }))}
                style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
              />
            </div>

            <div style={{ gridColumn: "span 2", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div ref={eventTypeRef} style={{ position: "relative" }}>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Event Type
                </label>
                <button
                  type="button"
                  onClick={() => setEventTypeOpen((prev) => !prev)}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: "8px",
                    border: eventTypeOpen ? "1.5px solid #cf2e2e" : "1px solid #cbd5e1",
                    fontSize: "0.82rem",
                    fontWeight: "700",
                    background: "#ffffff",
                    color: "#1e293b",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    boxSizing: "border-box"
                  }}
                >
                  <span>{form.festivalType === "Strike" ? "Strike / Bandh" : form.festivalType}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={{ transform: eventTypeOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {eventTypeOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      left: 0,
                      right: 0,
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: "8px",
                      boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                      zIndex: 50,
                      overflow: "hidden"
                    }}
                  >
                    {[
                      { value: "Festival", label: "Festival" },
                      { value: "Pilgrimage", label: "Pilgrimage" },
                      { value: "Strike", label: "Strike / Bandh" },
                      { value: "Local Event", label: "Local Event" }
                    ].map((opt) => {
                      const isSelected = form.festivalType === opt.value;
                      const isHovered = hoveredEventType === opt.value;
                      return (
                        <div
                          key={opt.value}
                          onMouseEnter={() => setHoveredEventType(opt.value)}
                          onMouseLeave={() => setHoveredEventType(null)}
                          onClick={() => {
                            handleTypeChange(opt.value);
                            setEventTypeOpen(false);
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
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Region / State
                </label>
                <input
                  type="text"
                  placeholder="e.g. AP/TN/KA"
                  value={form.stateName}
                  onChange={(e) => setForm((p) => ({ ...p, stateName: e.target.value }))}
                  style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                />
              </div>
            </div>

            <div style={{ gridColumn: "span 2", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Start Date *
                </label>
                <input
                  type="date"
                  required
                  value={form.festivalDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setForm((p) => ({
                      ...p,
                      festivalDate: nextStart,
                      endDate: !p.endDate || p.endDate < nextStart ? nextStart : p.endDate
                    }));
                  }}
                  style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  End Date
                </label>
                <input
                  type="date"
                  min={form.festivalDate}
                  value={form.endDate}
                  onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                  style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                />
              </div>
            </div>

            <div ref={routeScopeRef} style={{ position: "relative" }}>
              <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                Affected Route Scope
              </label>
              <button
                type="button"
                onClick={() => setRouteScopeOpen((prev) => !prev)}
                style={{
                  width: "100%",
                  padding: "9px 10px",
                  borderRadius: "8px",
                  border: routeScopeOpen ? "1.5px solid #cf2e2e" : "1px solid #cbd5e1",
                  fontSize: "0.82rem",
                  fontWeight: "700",
                  background: "#ffffff",
                  color: "#1e293b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  cursor: "pointer",
                  boxSizing: "border-box",
                  textAlign: "left"
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {(ROUTE_SCOPES.find((r) => r.code === form.routeCode) || ROUTE_SCOPES[0]).label}
                </span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" style={{ flexShrink: 0, marginLeft: "6px", transform: routeScopeOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {routeScopeOpen && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 4px)",
                    left: 0,
                    right: 0,
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                    zIndex: 50,
                    overflow: "hidden"
                  }}
                >
                  {ROUTE_SCOPES.map((r) => {
                    const isSelected = form.routeCode === r.code;
                    const isHovered = hoveredRouteScope === r.code;
                    return (
                      <div
                        key={r.code}
                        onMouseEnter={() => setHoveredRouteScope(r.code)}
                        onMouseLeave={() => setHoveredRouteScope(null)}
                        onClick={() => {
                          setForm((p) => ({ ...p, routeCode: r.code }));
                          setRouteScopeOpen(false);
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
                        {r.label}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ gridColumn: "span 2", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Expected Crowd % (-80 to +200)
                </label>
                <input
                  type="number"
                  min="-80"
                  max="200"
                  required
                  value={form.demandIncreasePercentage}
                  onChange={(e) => setForm((p) => ({ ...p, demandIncreasePercentage: e.target.value }))}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", fontWeight: "800", boxSizing: "border-box" }}
                />
                <span style={{ fontSize: "0.68rem", color: Number(form.demandIncreasePercentage) < 0 ? "#dc2626" : "#059669", fontWeight: "700" }}>
                  {Number(form.demandIncreasePercentage) < 0 ? `${form.demandIncreasePercentage}% crowd drop` : `+${form.demandIncreasePercentage}% extra passengers`}
                </span>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                  Dynamic Fare Impact %
                </label>
                <input
                  type="number"
                  min="-50"
                  max="100"
                  required
                  value={form.dynamicPricePercentage}
                  onChange={(e) => setForm((p) => ({ ...p, dynamicPricePercentage: e.target.value }))}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", fontWeight: "800", boxSizing: "border-box" }}
                />
                <span style={{ fontSize: "0.68rem", color: "#64748b", fontWeight: "700" }}>
                  Used in bus search &amp; pricing
                </span>
              </div>
            </div>

            <div style={{ gridColumn: "span 2" }}>
              <label style={{ display: "block", fontSize: "0.76rem", fontWeight: "800", color: "#334155", marginBottom: "4px" }}>
                Ops Notes / Reason
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Heavy pilgrim traffic expected from Vijayawada corridor"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", resize: "vertical", boxSizing: "border-box" }}
              />
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.8rem", fontWeight: "700", color: "#1e293b", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                style={{ width: "16px", height: "16px" }}
              />
              Active (apply immediately to ML Forecast &amp; Ticket Prices)
            </label>

            <button
              type="submit"
              disabled={saving}
              style={{
                width: "100%", padding: "11px", background: "#cf2e2e", color: "#ffffff",
                border: "none", borderRadius: "10px", fontSize: "0.86rem", fontWeight: "800",
                cursor: "pointer", opacity: saving ? 0.65 : 1
              }}
            >
              {saving ? "Saving & Syncing..." : (form.id ? "Update Event" : "Save Event to Calendar")}
            </button>
          </form>
        </div>

        {/* Right: Upcoming & Scheduled Events Table */}
        <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {["ALL", "Festival", "Pilgrimage", "Strike", "Local Event"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  style={{
                    padding: "6px 11px", borderRadius: "8px", fontSize: "0.76rem", fontWeight: "800", cursor: "pointer",
                    border: typeFilter === t ? "1px solid #cf2e2e" : "1px solid #cbd5e1",
                    background: typeFilter === t ? "#cf2e2e" : "#f8fafc",
                    color: typeFilter === t ? "#ffffff" : "#334155"
                  }}
                >
                  {t === "ALL" ? `All (${events.length})` : t}
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder="Search event, route, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ padding: "7px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.8rem", minWidth: "200px" }}
            />
          </div>

          {loading ? (
            <div style={{ padding: "30px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
              Loading festival calendar...
            </div>
          ) : filteredEvents.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1" }}>
              No matching events found. Add a new festival, pilgrimage, or strike using the form on the left.
            </div>
          ) : (
            <div style={{ overflowX: "auto", background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem", textAlign: "left" }}>
                <thead style={{ background: "#ffffff" }}>
                  <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Event / Type</th>
                    <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Date Range</th>
                    <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Route Scope</th>
                    <th style={{ padding: "10px 8px", textAlign: "right", whiteSpace: "nowrap" }}>Crowd Impact</th>
                    <th style={{ padding: "10px 8px", textAlign: "right", whiteSpace: "nowrap" }}>Fare %</th>
                    <th style={{ padding: "10px 8px", textAlign: "center", whiteSpace: "nowrap" }}>Status</th>
                    <th style={{ padding: "10px 8px", textAlign: "center", whiteSpace: "nowrap" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.slice((eventPage - 1) * eventRowsPerPage, eventPage * eventRowsPerPage).map((ev) => {
                    const isActive = ev.isActive !== false;
                    const demandPct = ev.demandIncreasePercentage ?? 0;
                    const isStrike = demandPct < 0 || (ev.festivalType || "").toLowerCase().includes("strike");
                    const isPilgrim = (ev.festivalType || "").toLowerCase().includes("pilgrimage");
                    const multiDay = ev.endDate && ev.endDate !== ev.festivalDate;

                    return (
                      <tr key={ev.id} style={{ borderBottom: "1px solid #f1f5f9", opacity: isActive ? 1 : 0.58 }}>
                        <td style={{ padding: "10px" }}>
                          <div style={{ fontWeight: "800", color: "#0f172a" }}>{ev.festivalName}</div>
                          <div style={{ display: "flex", gap: "6px", alignItems: "center", marginTop: "3px", flexWrap: "wrap" }}>
                            <span style={{
                              padding: "2px 7px", borderRadius: "999px", fontSize: "0.66rem", fontWeight: "800",
                              background: isStrike ? "#fee2e2" : isPilgrim ? "#d1fae5" : "#ede9fe",
                              color: isStrike ? "#991b1b" : isPilgrim ? "#065f46" : "#6d28d9"
                            }}>
                              {ev.festivalType || "Festival"}
                            </span>
                            {ev.stateName && <span style={{ fontSize: "0.68rem", color: "#64748b" }}>{ev.stateName}</span>}
                          </div>
                          {ev.description && (
                            <div style={{ fontSize: "0.7rem", color: "#64748b", marginTop: "3px" }}>{ev.description}</div>
                          )}
                        </td>
                        <td style={{ padding: "10px", whiteSpace: "nowrap", fontWeight: "700", color: "#1e293b" }}>
                          {ev.festivalDate}
                          {multiDay && <div style={{ fontSize: "0.72rem", color: "#475569" }}>to {ev.endDate}</div>}
                        </td>
                        <td style={{ padding: "10px", fontSize: "0.74rem", fontWeight: "700", color: "#334155" }}>
                          {routeLabelFor(ev.routeCode)}
                        </td>
                        <td style={{ padding: "10px", textAlign: "right", fontWeight: "900", color: isStrike ? "#dc2626" : "#059669" }}>
                          {demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`}
                        </td>
                        <td style={{ padding: "10px", textAlign: "right", fontWeight: "800", color: "#1e40af" }}>
                          {(ev.dynamicPricePercentage ?? 0) > 0 ? `+${ev.dynamicPricePercentage}%` : `${ev.dynamicPricePercentage ?? 0}%`}
                        </td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => handleToggle(ev)}
                            style={{
                              padding: "3px 9px", borderRadius: "999px", fontSize: "0.68rem", fontWeight: "800", cursor: "pointer",
                              border: isActive ? "1px solid #86efac" : "1px solid #cbd5e1",
                              background: isActive ? "#dcfce7" : "#f1f5f9",
                              color: isActive ? "#166534" : "#475569"
                            }}
                          >
                            {isActive ? "Active" : "Paused"}
                          </button>
                        </td>
                        <td style={{ padding: "10px", textAlign: "center", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: "6px" }}>
                            <button
                              type="button"
                              onClick={() => handleEdit(ev)}
                              style={{ padding: "5px 9px", background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "700", cursor: "pointer" }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(ev)}
                              style={{ padding: "5px 9px", background: "#fef2f2", border: "1px solid #fca5a5", color: "#b91c1c", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "700", cursor: "pointer" }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {(() => {
                const totalEntries = filteredEvents.length;
                const totalPages = Math.max(1, Math.ceil(totalEntries / eventRowsPerPage));
                const safePage = Math.min(eventPage, totalPages);
                const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * eventRowsPerPage + 1;
                const endEntry = Math.min(safePage * eventRowsPerPage, totalEntries);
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
                          value={eventRowsPerPage}
                          onChange={(e) => { setEventRowsPerPage(Number(e.target.value)); setEventPage(1); }}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#1e293b", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer" }}
                        >
                          <option value={5}>5</option>
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <button type="button" disabled={safePage <= 1} onClick={() => setEventPage(1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>«</button>
                      <button type="button" disabled={safePage <= 1} onClick={() => setEventPage(safePage - 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>‹</button>
                      {pageNumbers.map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setEventPage(num)}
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
                      <button type="button" disabled={safePage >= totalPages} onClick={() => setEventPage(safePage + 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>›</button>
                      <button type="button" disabled={safePage >= totalPages} onClick={() => setEventPage(totalPages)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>»</button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
