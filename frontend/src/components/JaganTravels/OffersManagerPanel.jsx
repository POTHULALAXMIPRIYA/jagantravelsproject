import { useEffect, useState } from "react";
import axios from "axios";

const EMPTY_FORM = {
  id: null,
  offerCode: "",
  title: "",
  description: "",
  ruleType: "RECENT_FREQUENCY",
  minTotalTrips: 0,
  maxTotalTrips: "",
  minRecentTrips: 3,
  lookbackDays: 30,
  discountType: "FLAT",
  discountValue: 150,
  maxDiscountInr: 300,
  minFareInr: 500,
  routeCode: "ALL",
  active: true,
};

const RULE_LABELS = {
  FIRST_TIME: "First-Time Booker",
  RECENT_FREQUENCY: "Recent Booking Frequency",
  MILESTONE: "Lifetime Trip Milestone",
  WIN_BACK: "Comeback (Inactive Days)",
  ALL: "All Travelers",
};

export default function OffersManagerPanel({ showAlert }) {
  const [offers, setOffers] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchOffersPayload = async () => {
    const [offersRes, routesRes] = await Promise.all([
      axios.get("/api/admin/offers"),
      axios.get("/api/admin/fleet/routes").catch(() => ({ data: [] })),
    ]);
    return {
      offers: Array.isArray(offersRes.data) ? offersRes.data : [],
      routes: Array.isArray(routesRes.data) ? routesRes.data : [],
    };
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchOffersPayload();
      setOffers(data.offers);
      setRoutes(data.routes);
    } catch (err) {
      console.error("Failed to load frequency offers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchOffersPayload()
      .then((data) => {
        if (!active) return;
        setOffers(data.offers);
        setRoutes(data.routes);
      })
      .catch((err) => {
        console.error("Failed to load frequency offers:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.offerCode.trim() || !form.title.trim()) {
      showAlert("Please enter both an Offer Code and Title.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        offerCode: form.offerCode.trim().toUpperCase(),
        title: form.title.trim(),
        description: form.description.trim(),
        ruleType: form.ruleType,
        minTotalTrips: Number(form.minTotalTrips) || 0,
        maxTotalTrips: form.ruleType === "FIRST_TIME"
          ? 0
          : (form.maxTotalTrips !== "" && form.maxTotalTrips !== null ? Number(form.maxTotalTrips) : null),
        minRecentTrips: Number(form.minRecentTrips) || 0,
        lookbackDays: Math.max(1, Number(form.lookbackDays) || 30),
        discountType: form.discountType,
        discountValue: Number(form.discountValue) || 0,
        maxDiscountInr: form.discountType === "PERCENT" && form.maxDiscountInr ? Number(form.maxDiscountInr) : null,
        minFareInr: Number(form.minFareInr) || 0,
        routeCode: form.routeCode && form.routeCode !== "ALL" ? form.routeCode : null,
        active: Boolean(form.active),
      };

      if (form.id) {
        await axios.put(`/api/admin/offers/${form.id}`, payload);
        showAlert(`Updated frequency offer "${payload.offerCode}".`);
      } else {
        await axios.post("/api/admin/offers", payload);
        showAlert(`Created frequency offer "${payload.offerCode}".`);
      }
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      showAlert(err.response?.data?.message || "Could not save offer rule.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (o) => {
    setForm({
      id: o.id,
      offerCode: o.offerCode || "",
      title: o.title || "",
      description: o.description || "",
      ruleType: o.ruleType || "MILESTONE",
      minTotalTrips: o.minTotalTrips ?? 0,
      maxTotalTrips: o.maxTotalTrips ?? "",
      minRecentTrips: o.minRecentTrips ?? 0,
      lookbackDays: o.lookbackDays ?? 30,
      discountType: o.discountType || "FLAT",
      discountValue: o.discountValue ?? 100,
      maxDiscountInr: o.maxDiscountInr ?? 300,
      minFareInr: o.minFareInr ?? 0,
      routeCode: o.routeCode || "ALL",
      active: Boolean(o.active),
    });
  };

  const handleToggle = async (o) => {
    try {
      await axios.patch(`/api/admin/offers/${o.id}/toggle`);
      showAlert(`${o.offerCode} ${o.active ? "paused" : "activated"}.`);
      await loadData();
    } catch (err) {
      showAlert(err.response?.data?.message || "Could not toggle offer status.");
    }
  };

  const handleDelete = async (o) => {
    try {
      await axios.delete(`/api/admin/offers/${o.id}`);
      showAlert(`Deleted offer "${o.offerCode}".`);
      if (form.id === o.id) setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      showAlert(err.response?.data?.message || "Could not delete offer.");
    }
  };

  const describeCondition = (o) => {
    if (o.ruleType === "FIRST_TIME") return "0 prior trips (first booking only)";
    if (o.ruleType === "RECENT_FREQUENCY") return `${o.minRecentTrips}+ trips in last ${o.lookbackDays} days`;
    if (o.ruleType === "WIN_BACK") return `${o.minTotalTrips}+ past trips, 0 in last ${o.lookbackDays} days`;
    if (o.ruleType === "ALL") return "All users";
    return `${o.minTotalTrips}+ total lifetime trips`;
  };

  const activeCount = offers.filter((o) => o.active).length;

  return (
    <div style={{ animation: "fadeIn 0.3s ease-in-out", display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "800", color: "#0f172a" }}>
            Booking-Frequency Offers &amp; Loyalty Coupons
          </h3>
          <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.84rem", fontWeight: "500" }}>
            Reward frequent travelers, welcome first-time riders, and win back inactive passengers automatically at checkout.
          </p>
        </div>
        <div style={{ display: "flex", gap: "12px" }}>
          <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", padding: "8px 14px", borderRadius: "10px", fontSize: "0.8rem", fontWeight: "800", color: "#1e3a8a" }}>
            Active Rules: {activeCount} / {offers.length}
          </div>
        </div>
      </div>

      {/* Create / Edit Rule Form */}
      <form onSubmit={handleSave} style={{ background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#0f172a" }}>
            {form.id ? `Edit Offer Rule (${form.offerCode})` : "Add New Frequency Offer"}
          </h4>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              style={{ background: "#fff", border: "1px solid #cbd5e1", padding: "5px 12px", borderRadius: "8px", fontSize: "0.78rem", fontWeight: "700", cursor: "pointer" }}
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Coupon Code</label>
            <input
              type="text"
              placeholder="e.g. FREQ5TRIP"
              value={form.offerCode}
              onChange={(e) => setForm({ ...form, offerCode: e.target.value.toUpperCase() })}
              required
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Title</label>
            <input
              type="text"
              placeholder="e.g. Monthly Frequent Rider"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Frequency Rule Type</label>
            <select
              value={form.ruleType}
              onChange={(e) => setForm({ ...form, ruleType: e.target.value })}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", background: "#fff", boxSizing: "border-box" }}
            >
              <option value="RECENT_FREQUENCY">Recent Booking Frequency (X trips in Y days)</option>
              <option value="MILESTONE">Lifetime Milestone (X+ total trips)</option>
              <option value="FIRST_TIME">First-Time User (0 prior trips)</option>
              <option value="WIN_BACK">Win-Back (Inactive for Y+ days)</option>
              <option value="ALL">All Travelers</option>
            </select>
          </div>

          {(form.ruleType === "MILESTONE" || form.ruleType === "WIN_BACK") && (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Min Lifetime Trips</label>
              <input
                type="number"
                min="0"
                value={form.minTotalTrips}
                onChange={(e) => setForm({ ...form, minTotalTrips: e.target.value })}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
              />
            </div>
          )}

          {form.ruleType === "RECENT_FREQUENCY" && (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Min Recent Trips</label>
              <input
                type="number"
                min="1"
                value={form.minRecentTrips}
                onChange={(e) => setForm({ ...form, minRecentTrips: e.target.value })}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
              />
            </div>
          )}

          {(form.ruleType === "RECENT_FREQUENCY" || form.ruleType === "WIN_BACK") && (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>
                {form.ruleType === "WIN_BACK" ? "Inactive Days Required" : "Lookback Window (Days)"}
              </label>
              <input
                type="number"
                min="1"
                value={form.lookbackDays}
                onChange={(e) => setForm({ ...form, lookbackDays: e.target.value })}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
              />
            </div>
          )}

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Discount Type</label>
            <select
              value={form.discountType}
              onChange={(e) => setForm({ ...form, discountType: e.target.value })}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", background: "#fff", boxSizing: "border-box" }}
            >
              <option value="FLAT">Flat ₹ OFF</option>
              <option value="PERCENT">% OFF</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>
              {form.discountType === "PERCENT" ? "Discount % (max 50)" : "Discount Amount (₹)"}
            </label>
            <input
              type="number"
              min="1"
              max={form.discountType === "PERCENT" ? 50 : undefined}
              value={form.discountValue}
              onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
              required
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
            />
          </div>

          {form.discountType === "PERCENT" && (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Max Discount Cap (₹)</label>
              <input
                type="number"
                min="0"
                value={form.maxDiscountInr}
                onChange={(e) => setForm({ ...form, maxDiscountInr: e.target.value })}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
              />
            </div>
          )}

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Min Ticket Fare (₹)</label>
            <input
              type="number"
              min="0"
              value={form.minFareInr}
              onChange={(e) => setForm({ ...form, minFareInr: e.target.value })}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", boxSizing: "border-box" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Route Scope</label>
            <select
              value={form.routeCode}
              onChange={(e) => setForm({ ...form, routeCode: e.target.value })}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem", background: "#fff", boxSizing: "border-box" }}
            >
              <option value="ALL">All Routes</option>
              {routes.map((r) => (
                <option key={r.routeCode} value={r.routeCode}>
                  {r.originCity} → {r.destinationCity}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: "12px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Short passenger-facing description..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            style={{ flex: 1, minWidth: "240px", padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.84rem" }}
          />
          <button
            type="submit"
            disabled={saving}
            style={{ background: "#cf2e2e", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "800", fontSize: "0.85rem", cursor: "pointer" }}
          >
            {saving ? "Saving..." : (form.id ? "Update Offer" : "+ Save Offer Rule")}
          </button>
        </div>
      </form>

      {/* Offers Table */}
      <div style={{ background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "18px" }}>
        {loading ? (
          <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
            Loading booking-frequency offers...
          </div>
        ) : offers.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
            No frequency offers configured yet.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem", textAlign: "left" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                  <th style={{ padding: "10px" }}>Offer Code</th>
                  <th style={{ padding: "10px" }}>Rule Type &amp; Qualification</th>
                  <th style={{ padding: "10px" }}>Discount</th>
                  <th style={{ padding: "10px" }}>Route</th>
                  <th style={{ padding: "10px" }}>Eligible Users</th>
                  <th style={{ padding: "10px" }}>Status</th>
                  <th style={{ padding: "10px", textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id} style={{ borderBottom: "1px solid #e2e8f0", opacity: o.active ? 1 : 0.6 }}>
                    <td style={{ padding: "10px" }}>
                      <div style={{ fontWeight: "900", color: "#cf2e2e" }}>{o.offerCode}</div>
                      <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "0.8rem" }}>{o.title}</div>
                      <div style={{ color: "#64748b", fontSize: "0.73rem" }}>{o.description}</div>
                    </td>
                    <td style={{ padding: "10px" }}>
                      <span style={{ display: "inline-block", background: "#eff6ff", color: "#1d4ed8", padding: "2px 8px", borderRadius: "999px", fontSize: "0.7rem", fontWeight: "800", marginBottom: "4px" }}>
                        {RULE_LABELS[o.ruleType] || o.ruleType}
                      </span>
                      <div style={{ color: "#334155", fontWeight: "600" }}>{describeCondition(o)}</div>
                      {o.minFareInr > 0 && <div style={{ color: "#64748b", fontSize: "0.72rem" }}>Min fare ₹{o.minFareInr}</div>}
                    </td>
                    <td style={{ padding: "10px", fontWeight: "800", color: "#059669" }}>{o.discountLabel}</td>
                    <td style={{ padding: "10px", color: "#334155", fontWeight: "600" }}>{o.routeLabel || "All Routes"}</td>
                    <td style={{ padding: "10px", fontWeight: "800", color: "#1e293b" }}>
                      {o.eligibleUsersCount ?? 0} / {o.totalPassengersEvaluated ?? 0}
                    </td>
                    <td style={{ padding: "10px" }}>
                      <span style={{
                        padding: "3px 10px",
                        borderRadius: "999px",
                        fontSize: "0.72rem",
                        fontWeight: "800",
                        background: o.active ? "#dcfce7" : "#f1f5f9",
                        color: o.active ? "#166534" : "#475569",
                      }}>
                        {o.active ? "ACTIVE" : "PAUSED"}
                      </span>
                    </td>
                    <td style={{ padding: "10px", textAlign: "center", whiteSpace: "nowrap" }}>
                      <div style={{ display: "inline-flex", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={() => handleEdit(o)}
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: "700", fontSize: "0.75rem" }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(o)}
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1d4ed8", cursor: "pointer", fontWeight: "700", fontSize: "0.75rem" }}
                        >
                          {o.active ? "Pause" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(o)}
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#dc2626", cursor: "pointer", fontWeight: "700", fontSize: "0.75rem" }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
