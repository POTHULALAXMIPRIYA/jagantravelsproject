import { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import "./TravelInsights.css";
import { UserContext } from "../context/UserContext";
import { API_BASE_URL } from "../services/api.js";

// ─── City positions as % of the 1024×1024 lavender India map ─────────────────
const CITY_POSITIONS = {
  Chennai:    { x: 48.0, y: 71.0 },
  Bangalore:  { x: 41.0, y: 72.5 },
  Coimbatore: { x: 37.0, y: 76.2 },
  Hyderabad:  { x: 44.0, y: 61.0 },
  Madurai:    { x: 41.5, y: 80.1 },
  Trichy:     { x: 44.0, y: 76.2 },
};

// ─── Heat color by intensity ratio ───────────────────────────────────────────
function getHeatColor(ratio) {
  if (ratio >= 0.75) return { blob: "#ef4444", glow: "rgba(239,68,68,0.35)", bar: "#ef4444", text: "#ef4444", badge: "#fef2f2", badgeText: "#ef4444" };
  if (ratio >= 0.50) return { blob: "#f59e0b", glow: "rgba(245,158,11,0.35)", bar: "#f59e0b", text: "#d97706", badge: "#fef9c3", badgeText: "#d97706" };
  if (ratio >= 0.25) return { blob: "#22c55e", glow: "rgba(34,197,94,0.35)",  bar: "#22c55e", text: "#16a34a", badge: "#dcfce7", badgeText: "#16a34a" };
  return                    { blob: "#60a5fa", glow: "rgba(96,165,250,0.35)", bar: "#60a5fa", text: "#2563eb", badge: "#dbeafe", badgeText: "#2563eb" };
}

// ─── City icons (building SVGs with different colors) ────────────────────────
const CITY_ICON_COLORS = ["#8b5cf6", "#3b82f6", "#f97316", "#06b6d4", "#ec4899", "#10b981"];

function CityBuildingIcon({ color }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={color} xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="7" height="18" rx="1"/>
      <rect x="14" y="8" width="7" height="13" rx="1"/>
      <rect x="7" y="13" width="4" height="8" rx="0.5"/>
    </svg>
  );
}

export default function TravelInsights() {
  const navigate = useNavigate();
  const { loggedInUser } = useContext(UserContext);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [bookings, setBookings] = useState([]);
  const [insights, setInsights] = useState({
    totalTrips: 0,
    totalMoneySpent: 0,
    averageFare: 0,
    favoriteRoute: "No Trips",
    mostVisitedCities: [],
    favoriteRouteCount: 0
  });

  useEffect(() => {
    if (loggedInUser?.id) {
      console.log("Logged-in User ID:", loggedInUser.id);
      fetchBookings(loggedInUser.id);
    } else {
      setLoading(false);
      setError("No user logged in.");
    }
  }, [loggedInUser]);

  const fetchBookings = async (userId) => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(`${API_BASE_URL}/api/bookings/user/${userId}`);
      console.log("API Response:", response.data);
      const data = response.data || [];
      setBookings(data);
      calculateInsights(data);
    } catch (err) {
      console.error("Error fetching bookings:", err);
      setError("Unable to load travel insights. Please ensure the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const calculateInsights = (data) => {
    if (!data || data.length === 0) {
      console.log("Calculated Total Trips:", 0);
      console.log("Calculated Total Money Spent:", 0);
      console.log("Calculated Favorite Route:", "No Trips");
      setInsights({
        totalTrips: 0,
        totalMoneySpent: 0,
        averageFare: 0,
        favoriteRoute: "No Trips",
        mostVisitedCities: [],
        favoriteRouteCount: 0
      });
      return;
    }

    const totalTrips = data.length;
    let totalMoneySpent = 0;
    const routeCounts = {};
    const cityCounts = {};

    data.forEach((booking) => {
      totalMoneySpent += (booking.fare || 0);

      const route = `${booking.fromCity} → ${booking.toCity}`;
      routeCounts[route] = (routeCounts[route] || 0) + 1;

      cityCounts[booking.fromCity] = (cityCounts[booking.fromCity] || 0) + 1;
      cityCounts[booking.toCity] = (cityCounts[booking.toCity] || 0) + 1;
    });

    const averageFare = totalTrips > 0 ? (totalMoneySpent / totalTrips) : 0;

    let favoriteRoute = "No Trips";
    let maxRouteCount = 0;
    for (const [route, count] of Object.entries(routeCounts)) {
      if (count > maxRouteCount) {
        maxRouteCount = count;
        favoriteRoute = route;
      }
    }

    const mostVisitedCities = Object.entries(cityCounts)
      .map(([city, trips]) => ({ city, trips }))
      .sort((a, b) => b.trips - a.trips);

    console.log("Calculated Total Trips:", totalTrips);
    console.log("Calculated Total Money Spent:", totalMoneySpent);
    console.log("Calculated Favorite Route:", favoriteRoute);

    setInsights({
      totalTrips,
      totalMoneySpent,
      averageFare,
      favoriteRoute,
      mostVisitedCities,
      favoriteRouteCount: maxRouteCount
    });
  };

  const { totalTrips, totalMoneySpent, averageFare, favoriteRoute, mostVisitedCities, favoriteRouteCount } = insights;
  const maxTrips = mostVisitedCities.length > 0 ? mostVisitedCities[0].trips : 1;
  const totalCityTrips = mostVisitedCities.reduce((s, c) => s + c.trips, 0);
  const mappedCities = mostVisitedCities.filter((c) => CITY_POSITIONS[c.city]);

  return (
    <div className="travel-insights-container">
      <div className="bg-orb orb-1"></div>
      <div className="bg-orb orb-2"></div>

      {/* ── Header ── */}
      <header className="insights-header">
        <button onClick={() => navigate("/dashboard")} className="back-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
          </svg>
          Back to Dashboard
        </button>
        <div className="header-title-section">
          <h1>Travel Insights</h1>
          <p className="subtitle">Discover your personalized journey history and travel analytics</p>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="insights-content">
        {loading ? (
          <div className="insights-loading"><div className="spinner"></div><p>Analyzing your travel patterns...</p></div>
        ) : error ? (
          <div className="insights-error-card">
            <div className="error-icon">⚠️</div>
            <h3>Oops! Something went wrong</h3><p>{error}</p>
            {loggedInUser && <button onClick={() => fetchBookings(loggedInUser.id)} className="retry-btn">Retry Connection</button>}
          </div>
        ) : (
          <div className="insights-dashboard-grid">

            {/* ── Favorite Route ── */}
            <div className="insight-card fav-route-card">
              <div className="card-accent-border"></div>
              <div className="card-header-row">
                <span className="card-label">Favorite Route</span>
                <div className="card-icon fav-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                  </svg>
                </div>
              </div>
              <div className="card-body-section">
                <span className="card-value highlight">{favoriteRoute}</span>
                <span className="card-desc-badge">
                  {favoriteRouteCount > 0 ? `Booked ${favoriteRouteCount} times` : "Start booking to track statistics"}
                </span>
              </div>
            </div>

            {/* ── Predicted Next Trip ── */}
            <div className="insight-card prediction-card">
              <div className="card-accent-border"></div>
              <div className="card-header-row">
                <span className="card-label">Predicted Next Trip</span>
                <div className="card-icon pred-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                    <polyline points="9 22 9 12 15 12 15 22"/>
                  </svg>
                </div>
              </div>
              <div className="card-body-section">
                <span className="card-value highlight">
                  {favoriteRoute !== "No Trips" ? favoriteRoute : "Insights pending"}
                </span>
                <span className="card-desc-badge">Based on your recent travel patterns</span>
              </div>
            </div>

            {/* ── Total Trips ── */}
            <div className="insight-card stats-card total-trips">
              <div className="card-header-row">
                <span className="card-label">Total Trips</span>
                <div className="card-icon stats-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="9" width="20" height="13" rx="2" ry="2"/><path d="M22 9V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v2"/>
                  </svg>
                </div>
              </div>
              <div className="card-body-section">
                <span className="card-value">{totalTrips}</span>
                <span className="card-desc">Completed journeys</span>
              </div>
            </div>

            {/* ── Total Money Spent ── */}
            <div className="insight-card stats-card total-spent">
              <div className="card-header-row">
                <span className="card-label">Total Money Spent</span>
                <div className="card-icon stats-icon currency"><span>₹</span></div>
              </div>
              <div className="card-body-section">
                <span className="card-value">₹{totalMoneySpent}</span>
                <span className="card-desc">Overall ticket purchases</span>
              </div>
            </div>

            {/* ── Average Fare ── */}
            <div className="insight-card stats-card avg-fare">
              <div className="card-header-row">
                <span className="card-label">Average Fare</span>
                <div className="card-icon stats-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                  </svg>
                </div>
              </div>
              <div className="card-body-section">
                <span className="card-value">₹{Math.round(averageFare)}</span>
                <span className="card-desc">Per ticket average spend</span>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════ */}
            {/* TRAVEL HEATMAP CARD                                   */}
            {/* ══════════════════════════════════════════════════════ */}
            <div className="insight-card heatmap-card">

              {/* Card top bar */}
              <div className="heatmap-topbar">
                <div className="heatmap-title-group">
                  <div className="heatmap-title-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="heatmap-title">Travel Heatmap</h3>
                    <p className="heatmap-subtitle">See the locations you travel to most</p>
                  </div>
                </div>
                <button className="time-filter-btn">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                  All Time
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
              </div>

              {/* Map body */}
              <div className="heatmap-body">

                {/* Left legend */}
                <div className="heatmap-legend-left">
                  <p className="legend-title">Trip Frequency</p>
                  {[
                    { label: "High",     color: "#ef4444" },
                    { label: "Medium",   color: "#f59e0b" },
                    { label: "Low",      color: "#22c55e" },
                    { label: "Very Low", color: "#93c5fd" },
                  ].map((l) => (
                    <div key={l.label} className="legend-row">
                      <span className="legend-circle" style={{ background: l.color, boxShadow: `0 0 8px ${l.color}88` }}></span>
                      <span className="legend-label">{l.label}</span>
                    </div>
                  ))}
                </div>

                {/* Map + markers */}
                {mappedCities.length === 0 ? (
                  <div className="heatmap-empty"><span>🗺️</span><p>No city data yet. Book trips to see your heatmap!</p></div>
                ) : (
                  <div className="heatmap-map-wrap">
                    <img src="/india_map.png?v=2" alt="India Heatmap" className="india-map-img" draggable={false}/>

                    {/* Glow blobs + labels */}
                    {mappedCities.map((cityData) => {
                      const pos      = CITY_POSITIONS[cityData.city];
                      const ratio    = cityData.trips / maxTrips;
                      const colors   = getHeatColor(ratio);
                      // Small dot: core 6px (min) → 18px (max)
                      const blobR    = 6 + ratio * 12;

                      return (
                        <div key={cityData.city} className="city-marker" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
                          {/* Outer soft glow ring */}
                          <span className="blob-outer" style={{ width: blobR * 2.8, height: blobR * 2.8, background: colors.glow }}/>
                          {/* Mid ring */}
                          <span className="blob-mid"   style={{ width: blobR * 1.8, height: blobR * 1.8, background: `${colors.blob}55` }}/>
                          {/* Core blob */}
                          <span className="blob-core"  style={{ width: blobR,       height: blobR,       background: colors.blob, boxShadow: `0 0 ${blobR}px ${colors.blob}99` }}/>

                          {/* Floating label card */}
                          <div className="city-label-card">
                            <span className="city-label-name">{cityData.city}</span>
                            <span className="city-label-trips">{cityData.trips} {cityData.trips === 1 ? "trip" : "trips"}</span>
                          </div>
                        </div>
                      );
                    })}

                  </div>
                )}
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════ */}
            {/* MOST VISITED CITIES CARD                              */}
            {/* ══════════════════════════════════════════════════════ */}
            <div className="insight-card cities-rank-card">

              {/* Card top bar */}
              <div className="heatmap-topbar">
                <div className="heatmap-title-group">
                  <div className="heatmap-title-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
                      <line x1="6"  y1="20" x2="6"  y2="14"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="heatmap-title">Most Visited Cities</h3>
                    <p className="heatmap-subtitle">Cities you have travelled to the most</p>
                  </div>
                </div>
              </div>

              {/* Ranking list */}
              {mostVisitedCities.length === 0 ? (
                <div className="cities-empty"><span>🗓️</span><p>Book your first trip to unlock city rankings!</p></div>
              ) : (
                <>
                  <div className="cities-rank-list">
                    {mostVisitedCities.map((cityData, index) => {
                      const ratio    = cityData.trips / maxTrips;
                      const colors   = getHeatColor(ratio);
                      const pct      = totalCityTrips > 0 ? ((cityData.trips / totalCityTrips) * 100).toFixed(1) : "0.0";
                      const iconColor = CITY_ICON_COLORS[index % CITY_ICON_COLORS.length];

                      return (
                        <div key={cityData.city} className="city-rank-row">
                          {/* Rank badge */}
                          <div className="rank-badge" style={{ background: colors.badge, color: colors.badgeText }}>
                            {index + 1}
                          </div>

                          {/* Icon */}
                          <div className="city-icon-wrap" style={{ background: `${iconColor}18` }}>
                            <CityBuildingIcon color={iconColor}/>
                          </div>

                          {/* Name + bar */}
                          <div className="city-details">
                            <div className="city-row-top">
                              <span className="city-rank-name">{cityData.city}</span>
                              <span className="city-pct">{pct}%</span>
                            </div>
                            <div className="city-row-bottom">
                              <span className="city-rank-trips" style={{ color: colors.text }}>
                                {cityData.trips} {cityData.trips === 1 ? "trip" : "trips"}
                              </span>
                              <div className="city-bar-track">
                                <div className="city-bar-fill" style={{ width: `${ratio * 100}%`, background: colors.bar }}/>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                </>
              )}
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

