import { useState, useEffect, useContext, Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { UserContext } from "../../context/UserContext.jsx";
import axios from "axios";
import { API_BASE_URL } from "../../services/api.js";
import {
  ForecastComparisonChart,
  ForecastSecondaryChart,
  LiveActivityTrendsSection
} from "./DemandForecastCharts.jsx";
import FestivalCalendarPanel from "./FestivalCalendarPanel.jsx";
import MissedDemandPanel from "./MissedDemandPanel.jsx";
import RoutePricingRulesPanel from "./RoutePricingRulesPanel.jsx";
import PriceLockAndHistoryPanel from "./PriceLockAndHistoryPanel.jsx";
import OffersManagerPanel from "./OffersManagerPanel.jsx";

const CITIES = ["Bengaluru", "Chennai", "Vijayawada", "Madurai", "Bangalore", "Coimbatore", "Trichy", "Hyderabad", "Salem"];

const POC_ROUTE_OPTIONS = [
  "Bengaluru -> Chennai",
  "Chennai -> Bengaluru",
  "Bengaluru -> Vijayawada",
  "Vijayawada -> Bengaluru",
  "Chennai -> Madurai",
  "Madurai -> Chennai",
  "Chennai -> Hyderabad",
  "Chennai -> Coimbatore"
];

const calculateDuration = (depTime, arrTime) => {
  if (!depTime || !arrTime) return "7h 30m";
  const parseTime = (t) => {
    const parts = t.split(":");
    if (parts.length >= 2) {
      return { hrs: parseInt(parts[0], 10), mins: parseInt(parts[1], 10) };
    }
    return { hrs: 0, mins: 0 };
  };

  const dep = parseTime(depTime);
  const arr = parseTime(arrTime);

  let depTotal = dep.hrs * 60 + dep.mins;
  let arrTotal = arr.hrs * 60 + arr.mins;

  if (arrTotal < depTotal) {
    arrTotal += 24 * 60;
  }

  const diffMins = arrTotal - depTotal;
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;

  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
};

const normalizeDateStr = (dateStr) => {
  if (!dateStr) return "";
  if (typeof dateStr !== "string") {
    try {
      dateStr = String(dateStr);
    } catch (e) {
      return "";
    }
  }
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      const y = parts[0];
      const m = parts[1].padStart(2, "0");
      const d = parts[2].padStart(2, "0");
      return `${y}-${m}-${d}`;
    } else {
      const d = parts[0].padStart(2, "0");
      const m = parts[1].padStart(2, "0");
      const y = parts[2];
      return `${y}-${m}-${d}`;
    }
  }
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
  } catch (e) {}
  return dateStr;
};

const isSameDate = (dateStr1, dateStr2) => {
  if (!dateStr1 || !dateStr2) return false;
  return normalizeDateStr(dateStr1) === normalizeDateStr(dateStr2);
};

const formatDateToDisplay = (dateStr) => {
  if (!dateStr) return "";
  const normalized = normalizeDateStr(dateStr);
  const parts = normalized.split("-");
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
};

const getAllBookings = () => {
  const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
  let allBookings = [];
  const visited = new Set();
  
  (users || []).forEach(u => {
    const keys = [u.mobile, u.email, u.username].filter(Boolean);
    keys.forEach(key => {
      const userBookings = JSON.parse(localStorage.getItem(`jt_bookings_${key}`) || "[]") || [];
      (userBookings || []).forEach(b => {
        if (!b.passengerName || b.passengerName === "N/A" || b.passengerName.trim() === "") {
          b.passengerName = u.name;
        }
        const uniqueKey = `${b.busName}-${b.date}-${b.seat}-${b.passengerName}`;
        if (!visited.has(uniqueKey)) {
          visited.add(uniqueKey);
          allBookings.push(b);
        }
      });
    });
  });

  const globalBookings = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]") || [];
  (globalBookings || []).forEach(b => {
    const key = `${b.busName}-${b.date}-${b.seat}-${b.passengerName}`;
    if (!visited.has(key)) {
      visited.add(key);
      allBookings.push(b);
    }
  });

  // Enrich bookings: fill passengerName from user profile when missing
  allBookings = allBookings.map(b => {
    if (b.passengerName && b.passengerName !== "N/A" && b.passengerName.trim() !== "") return b;
    const mobile = b.registeredMobile || b.mobile || b.userMobile;
    const uid = b.userId ? String(b.userId) : null;
    const matchedUser = users.find(u =>
      (mobile && (u.mobile === mobile || u.phone === mobile || u.email === mobile || u.username === mobile)) ||
      (uid && String(u.id) === uid)
    );
    
    const resolvedName = (matchedUser && matchedUser.name) 
      ? matchedUser.name 
      : (b.registeredName || "N/A");
      
    return { ...b, passengerName: resolvedName };
  });

  return allBookings;
};

const getChatsFromStorage = () => {
  const data = localStorage.getItem("jt_support_chats");
  if (!data) return {};
  try {
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) {
      const dict = {};
      parsed.forEach(session => {
        if (session && session.userMobile) {
          dict[session.userMobile] = session.messages || [];
        }
      });
      return dict;
    }
    return parsed || {};
  } catch (e) {
    return {};
  }
};

const saveChatToStorage = (mobile, messages) => {
  const dict = getChatsFromStorage();
  dict[mobile] = messages;
  
  const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
  const user = users.find(u => u.mobile === mobile || u.phone === mobile || u.username === mobile);
  const userName = user ? user.name : `User (${mobile})`;
  
  const array = Object.keys(dict).map(key => {
    const u = users.find(usr => usr.mobile === key || usr.phone === key || usr.username === key);
    return {
      userMobile: key,
      userName: u ? u.name : `User (${key})`,
      status: "replied",
      lastUpdated: new Date().toISOString(),
      messages: dict[key]
    };
  });
  
  localStorage.setItem("jt_support_chats", JSON.stringify(array));
};

export default function AdminDashboard({ showAlert }) {
  const navigate = useNavigate();
  const { loggedInUser, setLoggedInUser } = useContext(UserContext);
  const [buses, setBuses] = useState([]);

  const fetchBuses = async () => {
    try {
      const response = await axios.get(
        "/api/buses"
      );
      const mapped = (response.data || []).map((bus) => ({
        ...bus,
        id: bus.id || bus.busId,
        name: bus.busName || bus.name,
        from: bus.source || bus.from,
        to: bus.destination || bus.to,
        dep: bus.departureTime || bus.dep,
        arr: bus.arrivalTime || bus.arr,
        price: bus.fare !== undefined ? bus.fare : bus.price,
        totalSeats: bus.totalSeats || bus.seats || 40,
        seats: bus.totalSeats || bus.availableSeats || bus.seats || 40,
        fleetStatus: bus.fleetStatus || "ACTIVE",
        busCode: bus.busCode || `BUS-${bus.id}`,
        homeHub: bus.homeHub || bus.source || bus.from,
        isPrimo: bus.isPrimo !== undefined ? bus.isPrimo : true,
        isAc: bus.isAc !== undefined ? bus.isAc : true,
        isSleeper: bus.isSleeper !== undefined ? bus.isSleeper : true,
        isSeater: bus.isSeater !== undefined ? bus.isSeater : false,
        isHybrid: bus.isHybrid !== undefined ? bus.isHybrid : false,
        hasSingleSeats: bus.hasSingleSeats !== undefined ? bus.hasSingleSeats : true
      }));
      setBuses(mapped);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchBuses();
  }, []);

  useEffect(() => {
    if (!loggedInUser) {
      navigate("/", { replace: true });
      return;
    }
    if (!loggedInUser.role || loggedInUser.role.toLowerCase() !== "admin") {
      navigate("/dashboard", { replace: true });
      return;
    }
  }, [loggedInUser, navigate]);

  const handleLogout = () => {
    localStorage.removeItem("jt_current_user");
    localStorage.removeItem("jt_token");
    setLoggedInUser(null);
    navigate("/", { replace: true });
  };

  const [adminTab, setAdminTab] = useState("dashboard-summary");
  const [busPage, setBusPage] = useState(1);
  const [busRowsPerPage, setBusRowsPerPage] = useState(10);
  const [showAddBusForm, setShowAddBusForm] = useState(false);
  const [showAllActionAlerts, setShowAllActionAlerts] = useState(false);
  const [tablePagination, setTablePagination] = useState({});

  const getTablePageState = (key) => tablePagination[key] || { page: 1, rowsPerPage: 10 };

  const setTablePage = (key, page) => {
    setTablePagination((prev) => ({
      ...prev,
      [key]: { ...getTablePageState(key), page },
    }));
  };

  const setTableRowsPerPage = (key, rowsPerPage) => {
    setTablePagination((prev) => ({
      ...prev,
      [key]: { page: 1, rowsPerPage },
    }));
  };

  const renderTablePagination = (key, totalEntries, customPage, customSetPage, customRowsPerPage, customSetRowsPerPage) => {
    const state = getTablePageState(key);
    const page = customPage ?? state.page;
    const rowsPerPage = customRowsPerPage ?? state.rowsPerPage;
    const onPageChange = customSetPage ?? ((p) => setTablePage(key, p));
    const onRowsChange = customSetRowsPerPage ?? ((r) => setTableRowsPerPage(key, r));

    const totalPages = Math.max(1, Math.ceil(totalEntries / rowsPerPage));
    const safePage = Math.min(page, totalPages);
    const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * rowsPerPage + 1;
    const endEntry = Math.min(safePage * rowsPerPage, totalEntries);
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
              value={rowsPerPage}
              onChange={(e) => onRowsChange(Number(e.target.value))}
              style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#1e293b", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer" }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <button type="button" disabled={safePage <= 1} onClick={() => onPageChange(1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>«</button>
          <button type="button" disabled={safePage <= 1} onClick={() => onPageChange(safePage - 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}>‹</button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onPageChange(num)}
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
          <button type="button" disabled={safePage >= totalPages} onClick={() => onPageChange(safePage + 1)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>›</button>
          <button type="button" disabled={safePage >= totalPages} onClick={() => onPageChange(totalPages)} style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}>»</button>
        </div>
      </div>
    );
  };

  const [dashboardSummary, setDashboardSummary] = useState({
    totalPassengers: 0,
    totalBookingIntents: 0,
    totalRevenue: 0,
    avgOccupancy: 0,
    highestDemandRoute: "None",
    highestRevenueRoute: "None",
    highestOccupancyRoute: "None",
    predictionStatus: "Collecting Historical Data"
  });

  const [fetchErrors, setFetchErrors] = useState({});
  const [dbDisconnected, setDbDisconnected] = useState(false);

  const fetchDashboardSummary = async () => {
    try {
      const res = await axios.get("/api/admin/dashboard/dashboard-summary");
      setDashboardSummary(res.data || {});
      setFetchErrors(prev => ({ ...prev, summary: null }));
      setDbDisconnected(false);
    } catch (err) {
      console.error("Error fetching dashboard summary:", err);
      setFetchErrors(prev => ({ ...prev, summary: "Unable to fetch data. Please try again." }));
      setDbDisconnected(true);
    }
  };

  useEffect(() => {
    fetchDashboardSummary();
  }, []);

  // --- Predictive Analytics & Dynamic Pricing States ---
  const [analyticsKpis, setAnalyticsKpis] = useState({
    totalIntents: 0,
    successfulBookings: 0,
    failedBookings: 0,
    cancelledBookings: 0,
    intentConversion: 0,
    revenue: 0,
    avgFare: 0,
    avgOccupancy: 0,
    recordsCount: 0
  });
  const [dailyAnalyticsList, setDailyAnalyticsList] = useState([]);
  const [pricingDataset, setPricingDataset] = useState([]);
  const [simSource, setSimSource] = useState("Chennai");
  const [simDestination, setSimDestination] = useState("Bangalore");
  const [simTravelDate, setSimTravelDate] = useState(new Date().toISOString().split('T')[0]);
  const [simOccupancy, setSimOccupancy] = useState(30);
  const [simSearchCount, setSimSearchCount] = useState(10);
  const [simBookingCount, setSimBookingCount] = useState(5);
  const [simSeatSelections, setSimSeatSelections] = useState(2);
  const [simPassengerCount, setSimPassengerCount] = useState(1);
  const [simLoyaltyLevel, setSimLoyaltyLevel] = useState("Bronze");
  const [simCouponCode, setSimCouponCode] = useState("");
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  const [mlRouteFilter, setMlRouteFilter] = useState("R1");
  const [mlHorizonDays, setMlHorizonDays] = useState(14);
  const [mlStartDate, setMlStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  });
  const [mlForecastData, setMlForecastData] = useState(null);
  const [mlForecastLoading, setMlForecastLoading] = useState(false);
  const [fleetAlertsData, setFleetAlertsData] = useState(null);
  const [fleetAlertsLoading, setFleetAlertsLoading] = useState(false);
  const [alertStatusFilter, setAlertStatusFilter] = useState("PENDING");
  const [decidingAlertKey, setDecidingAlertKey] = useState(null);

  const fetchMlForecast = async (routeId, days, startDate) => {
    setMlForecastLoading(true);
    try {
      const res = await axios.get("/api/admin/ml/forecast", {
        params: { routeId, days, startDate }
      });
      setMlForecastData(res.data || null);
    } catch (err) {
      console.error("Error fetching ML demand forecast:", err);
    } finally {
      setMlForecastLoading(false);
    }
  };

  const fetchFleetAlerts = async (routeId = "ALL", days = 14, startDate = undefined) => {
    setFleetAlertsLoading(true);
    try {
      const res = await axios.get("/api/admin/fleet/alerts", {
        params: { routeId, days, ...(startDate ? { startDate } : {}) }
      });
      setFleetAlertsData(res.data || null);
    } catch (err) {
      console.error("Error fetching fleet alerts:", err);
    } finally {
      setFleetAlertsLoading(false);
    }
  };

  const handleAlertDecision = async (alertItem, decision) => {
    if (!alertItem) return;
    setDecidingAlertKey(alertItem.alertKey);
    try {
      const res = await axios.post("/api/admin/fleet/alerts/decision", {
        alertKey: alertItem.alertKey,
        decision,
        routeId: alertItem.routeId,
        originCity: alertItem.originCity,
        destinationCity: alertItem.destinationCity,
        date: alertItem.date,
        alertType: alertItem.alertType,
        suggestedBusDelta: alertItem.suggestedBusDelta,
        predictedPassengers: alertItem.predictedPassengers,
        scheduledCapacity: alertItem.scheduledCapacity,
        reasonText: alertItem.reasonText
      });
      showAlert(res.data?.message || `Alert ${decision.toLowerCase()}ed.`);
      await Promise.all([
        fetchFleetAlerts(
          adminTab === "predictive-analytics" ? mlRouteFilter : "ALL",
          adminTab === "predictive-analytics" ? Math.min(30, mlHorizonDays) : 14,
          adminTab === "predictive-analytics" ? mlStartDate : undefined
        ),
        fetchMlForecast(mlRouteFilter, mlHorizonDays, mlStartDate),
        fetchFleetData(occupancyDate)
      ]);
    } catch (err) {
      showAlert(err.response?.data?.message || "Could not process alert decision.");
    } finally {
      setDecidingAlertKey(null);
    }
  };

  useEffect(() => {
    if (adminTab === "predictive-analytics") {
      fetchMlForecast(mlRouteFilter, mlHorizonDays, mlStartDate);
      fetchFleetAlerts(mlRouteFilter, Math.min(30, mlHorizonDays), mlStartDate);
    } else if (adminTab === "dashboard-summary") {
      fetchFleetAlerts("ALL", 14);
    }
  }, [adminTab, mlRouteFilter, mlHorizonDays, mlStartDate]);
  const [filterRange, setFilterRange] = useState("last7days");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterDest, setFilterDest] = useState("");
  const [filterBusType, setFilterBusType] = useState("ALL");
  const [expandedBookingId, setExpandedBookingId] = useState(null);

  const fetchAnalyticsData = async () => {
    let params = `?range=${filterRange}`;
    if (filterRange === "custom") {
      params += `&startDate=${filterStartDate}&endDate=${filterEndDate}`;
    }
    if (filterSource) params += `&sourceCity=${encodeURIComponent(filterSource)}`;
    if (filterDest) params += `&destinationCity=${encodeURIComponent(filterDest)}`;
    if (filterBusType && filterBusType !== "ALL") params += `&busType=${encodeURIComponent(filterBusType)}`;

    const fetchSafe = async (url, setter, name) => {
      try {
        const res = await axios.get(url);
        console.log(`React API Call [${name}] payload:`, params, "response:", res.data);
        // Always set arrays for list endpoints; objects/null cause .filter/.map crashes
        const data = res.data;
        setter(Array.isArray(data) ? data : (data !== null && data !== undefined ? data : []));
        setFetchErrors(prev => ({ ...prev, [name]: null }));
        setDbDisconnected(false);
      } catch (err) {
        console.error(`Error fetching ${name}:`, err);
        setFetchErrors(prev => ({ ...prev, [name]: "Unable to fetch data. Please try again." }));
        setDbDisconnected(true);
      }
    };

    if (adminTab === "predictive-analytics") {
      fetchSafe(`/api/admin/dashboard/kpis${params}`, setAnalyticsKpis, "kpis");
      fetchSafe(`/api/admin/dashboard/daily-analytics${params}`, setDailyAnalyticsList, "daily-analytics");
    } else if (adminTab === "dynamic-pricing") {
      fetchSafe(`/api/dynamic-pricing/dataset`, setPricingDataset, "pricing-dataset");
    }
  };

  useEffect(() => {
    fetchDashboardSummary();
    fetchAnalyticsData();
    fetchBuses();

    const interval = setInterval(() => {
      fetchDashboardSummary();
      fetchAnalyticsData();
      fetchBuses();
    }, 3000);

    return () => clearInterval(interval);
  }, [adminTab, filterRange, filterStartDate, filterEndDate, filterSource, filterDest, filterBusType]);
  const [editingBus, setEditingBus] = useState(null);
  const [newBusForm, setNewBusForm] = useState({
    name: "",
    from: "Bengaluru",
    to: "Chennai",
    dep: "22:00",
    arr: "05:30",
    duration: "7h 30m",
    price: 1100,
    seats: 40,
    fleetStatus: "ACTIVE",
    homeHub: "Bengaluru",
    rating: 4.5,
    isPrimo: false,
    freeCancellation: true,
    isAc: true,
    isSleeper: true,
    isSeater: false,
    isHybrid: false,
    hasSingleSeats: true
  });
  const [cancelingBus, setCancelingBus] = useState(null);
  const [cancelBusDate, setCancelBusDate] = useState("");
  const [cancelBusReason, setCancelBusReason] = useState("");
  const [cancelledTrips, setCancelledTrips] = useState([]);
  const [backendBookings, setBackendBookings] = useState([]);
  const [dbReviews, setDbReviews] = useState([]);

  const getMergedReviews = (bookingsSource = []) => {
    const byBookingId = new Map();
    const localDict = JSON.parse(localStorage.getItem("jt_trip_reviews") || "{}");
    Object.keys(localDict).forEach((bookingId) => {
      const rev = localDict[bookingId];
      if (!rev) return;
      const booking = bookingsSource.find((b) => b.bookingId === bookingId);
      byBookingId.set(bookingId, {
        bookingId,
        ...rev,
        passengerName: rev.passengerName || booking?.passengerName || "Passenger",
        passengerMobile: rev.passengerMobile || booking?.registeredMobile || booking?.mobile || "N/A",
        passengerEmail: rev.passengerEmail || booking?.passengerEmail || "N/A",
        from: rev.from || booking?.from || "",
        to: rev.to || booking?.to || "",
        busName: rev.busName || booking?.busName || "",
        timestamp: rev.timestamp || rev.date || booking?.date || "N/A"
      });
    });
    (dbReviews || []).forEach((rev) => {
      if (!rev || !rev.bookingId) return;
      const booking = bookingsSource.find((b) => b.bookingId === rev.bookingId);
      byBookingId.set(rev.bookingId, {
        bookingId: rev.bookingId,
        rating: rev.rating,
        comment: rev.comment,
        passengerName: rev.passengerName || booking?.passengerName || "Passenger",
        passengerMobile: rev.passengerMobile || booking?.registeredMobile || booking?.mobile || "N/A",
        passengerEmail: rev.passengerEmail || booking?.passengerEmail || "N/A",
        from: rev.fromCity || booking?.from || "",
        to: rev.toCity || booking?.to || "",
        busName: rev.busName || booking?.busName || "",
        timestamp: rev.submittedAt ? String(rev.submittedAt).replace("T", " ").slice(0, 16) : (rev.journeyDate || booking?.date || "N/A")
      });
    });
    return Array.from(byBookingId.values());
  };

  useEffect(() => {
    axios.get("/api/reviews/all")
      .then(res => setDbReviews(Array.isArray(res.data) ? res.data : []))
      .catch(err => console.warn("Could not fetch trip reviews:", err));

    if (adminTab === "cancellations") {
      axios.get("/api/bookings/cancelled-trips")
        .then(res => {
          setCancelledTrips(res.data || []);
        })
        .catch(err => {
          console.error("Error fetching cancelled trips:", err);
        });
    }
    
    axios.get("/api/bookings")
      .then(res => {
        const raw = res.data || [];
        const mapped = raw.map(b => {
          const bus = buses.find(bus => Number(bus.id) === Number(b.busId));
          return {
            ...b,
            from: b.fromCity || b.from,
            to: b.toCity || b.to,
            date: b.journeyDate || b.date,
            seat: b.seatNumber || b.seat,
            passengerAge: b.age || b.passengerAge,
            passengerGender: b.gender || b.passengerGender,
            dep: b.boardingPoint || (bus ? bus.dep : "N/A"),
            busName: b.busName || (bus ? bus.name : "Jagan Bus")
          };
        });
        setBackendBookings(mapped);
        localStorage.setItem("jt_global_bookings", JSON.stringify(mapped));
      })
      .catch(err => {
        console.error("Error fetching all bookings in Admin:", err);
      });
  }, [adminTab, buses]);

  const [occupancyDate, setOccupancyDate] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });
  const [selectedChatUser, setSelectedChatUser] = useState(null);
  const [adminChatMessage, setAdminChatMessage] = useState("");
  const [chatUpdate, setChatUpdate] = useState(0);

  const [drivers, setDrivers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [tripSchedules, setTripSchedules] = useState([]);
  const [pocRoutes, setPocRoutes] = useState([]);
  const [availabilityFilter, setAvailabilityFilter] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return {
      source: "Bengaluru",
      destination: "Chennai",
      date: `${yyyy}-${mm}-${dd}`
    };
  });
  const [routeAvailability, setRouteAvailability] = useState(null);
  const [busFormAvailability, setBusFormAvailability] = useState(null);

  const normalizeDriverRecord = (d) => ({
    ...d,
    license: d.licenseNumber || d.license || "",
    experience: d.experienceYears !== undefined ? d.experienceYears : (d.experience || 0),
    homeHub: d.homeHub || "",
    preferredRoutes: d.preferredRoutes || ""
  });

  const normalizeAssignmentRecord = (a) => ({
    ...a,
    date: a.journeyDate || a.date || "",
    dep: a.departureTime || a.dep || "",
    arr: a.arrivalTime || a.arr || ""
  });

  const fetchFleetData = async (scheduleDateOverride) => {
    try {
      const targetDate = scheduleDateOverride || occupancyDate;
      const [drvRes, asgRes, schedRes, routeRes] = await Promise.all([
        axios.get("/api/admin/fleet/drivers"),
        axios.get("/api/admin/fleet/assignments"),
        axios.get("/api/admin/fleet/schedules", { params: { date: targetDate } }),
        axios.get("/api/admin/fleet/routes")
      ]);
      setDrivers((drvRes.data || []).map(normalizeDriverRecord));
      setAssignments((asgRes.data || []).map(normalizeAssignmentRecord));
      setTripSchedules(schedRes.data || []);
      setPocRoutes(routeRes.data || []);
    } catch (err) {
      console.error("Error fetching PostgreSQL fleet data:", err);
    }
  };

  const fetchRouteAvailability = async (src, dest, dt, dep, arr, setter) => {
    if (!src || !dest) return;
    try {
      const res = await axios.get("/api/admin/fleet/availability", {
        params: { source: src, destination: dest, date: dt, dep: dep || undefined, arr: arr || undefined }
      });
      setter(res.data || null);
    } catch (err) {
      console.error("Error fetching route availability:", err);
    }
  };

  const [confirmModal, setConfirmModal] = useState({ show: false, message: "", onConfirm: null });
  const [editingDriver, setEditingDriver] = useState(null);
  const [driverForm, setDriverForm] = useState({
    name: "",
    phone: "",
    license: "",
    experience: "",
    homeHub: "Bengaluru",
    preferredRoutes: "Bengaluru -> Chennai, Chennai -> Bengaluru",
    status: "Available"
  });

  const [assignForm, setAssignForm] = useState({
    driverId: "",
    busId: "",
    date: availabilityFilter.date
  });

  const [driverSearchQuery, setDriverSearchQuery] = useState("");
  const [driverStatusFilter, setDriverStatusFilter] = useState("All");
  const [driverRouteFilter, setDriverRouteFilter] = useState("All");
  const [showDriverFormModal, setShowDriverFormModal] = useState(false);
  const [viewingDriverDetail, setViewingDriverDetail] = useState(null);

  useEffect(() => {
    fetchFleetData(occupancyDate);
  }, [occupancyDate, adminTab]);

  useEffect(() => {
    if (adminTab === "driver-mgmt") {
      const selectedBus = assignForm.busId ? buses.find(b => Number(b.id) === Number(assignForm.busId)) : null;
      if (selectedBus && assignForm.date) {
        fetchRouteAvailability(
          selectedBus.from, selectedBus.to, assignForm.date,
          selectedBus.dep, selectedBus.arr, setRouteAvailability
        );
      } else {
        fetchRouteAvailability(
          availabilityFilter.source, availabilityFilter.destination, availabilityFilter.date,
          null, null, setRouteAvailability
        );
      }
    } else if (adminTab === "add-bus") {
      fetchRouteAvailability(
        newBusForm.from, newBusForm.to, occupancyDate,
        newBusForm.dep, newBusForm.arr, setBusFormAvailability
      );
    }
  }, [
    adminTab, availabilityFilter, assignForm.busId, assignForm.date,
    newBusForm.from, newBusForm.to, newBusForm.dep, newBusForm.arr,
    occupancyDate, buses, drivers.length, assignments.length
  ]);

  const timesOverlap = (dep1, arr1, dep2, arr2) => {
    if (!dep1 || !arr1 || !dep2 || !arr2) return false;
    const toMinutes = (timeStr) => {
      const [h, m] = timeStr.split(":").map(Number);
      return h * 60 + m;
    };
    const start1 = toMinutes(dep1);
    let end1 = toMinutes(arr1);
    const start2 = toMinutes(dep2);
    let end2 = toMinutes(arr2);

    if (end1 < start1) end1 += 24 * 60;
    if (end2 < start2) end2 += 24 * 60;

    return (start1 < end2 && start2 < end1);
  };

  const handleAddOrEditDriver = async (e) => {
    e.preventDefault();
    if (!driverForm.name.trim() || !driverForm.phone.trim() || !driverForm.license.trim() || !driverForm.experience) {
      showAlert("Please fill in all driver fields.");
      return;
    }

    const payload = {
      name: driverForm.name.trim(),
      phone: driverForm.phone.trim(),
      licenseNumber: driverForm.license.trim(),
      experienceYears: parseInt(driverForm.experience, 10) || 1,
      homeHub: driverForm.homeHub || "Bengaluru",
      preferredRoutes: driverForm.preferredRoutes.trim(),
      status: driverForm.status || "Available"
    };

    try {
      if (editingDriver) {
        await axios.put(`/api/admin/fleet/drivers/${editingDriver.id}`, payload);
        showAlert("Driver updated successfully!");
      } else {
        await axios.post("/api/admin/fleet/drivers", payload);
        showAlert("Driver added successfully!");
      }
      await fetchFleetData(occupancyDate);
      setEditingDriver(null);
      setDriverForm({
        name: "",
        phone: "",
        license: "",
        experience: "",
        homeHub: "Bengaluru",
        preferredRoutes: "",
        status: "Available"
      });
      setShowDriverFormModal(false);
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save driver.");
    }
  };

  const handleEditDriverClick = (drv) => {
    setEditingDriver(drv);
    setDriverForm({
      name: drv.name,
      phone: drv.phone,
      license: drv.license || drv.licenseNumber || "",
      experience: String(drv.experience !== undefined ? drv.experience : (drv.experienceYears || 5)),
      homeHub: drv.homeHub || "Bengaluru",
      preferredRoutes: drv.preferredRoutes || "",
      status: drv.status || "Available"
    });
    setShowDriverFormModal(true);
  };

  const handleDeleteDriver = (id) => {
    setConfirmModal({
      show: true,
      message: "Are you sure you want to delete this driver from the shared database?",
      onConfirm: async () => {
        try {
          await axios.delete(`/api/admin/fleet/drivers/${id}`);
          await fetchFleetData(occupancyDate);
          showAlert("Driver deleted successfully.");
        } catch (err) {
          showAlert(err.response?.data?.message || "Failed to delete driver.");
        } finally {
          setConfirmModal({ show: false, message: "", onConfirm: null });
        }
      }
    });
  };

  const handleAssignDriverSubmit = async (e) => {
    e.preventDefault();
    const { driverId, busId, date } = assignForm;
    if (!driverId || !busId || !date) {
      showAlert("Please select a driver, a bus, and an assignment date.");
      return;
    }

    try {
      await axios.post("/api/admin/fleet/assignments", {
        driverId: Number(driverId),
        busId: Number(busId),
        date
      });
      await fetchFleetData(date);
      showAlert("Driver assigned and schedule synced in PostgreSQL!");
      setAssignForm(prev => ({ ...prev, driverId: "", busId: "" }));
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to assign driver.");
    }
  };

  const handleRemoveAssignment = (asgId) => {
    setConfirmModal({
      show: true,
      message: "Are you sure you want to remove this driver assignment?",
      onConfirm: async () => {
        try {
          await axios.delete(`/api/admin/fleet/assignments/${asgId}`);
          await fetchFleetData(occupancyDate);
          showAlert("Assignment removed successfully.");
        } catch (err) {
          showAlert(err.response?.data?.message || "Failed to remove assignment.");
        } finally {
          setConfirmModal({ show: false, message: "", onConfirm: null });
        }
      }
    });
  };

  const [searchEmail, setSearchEmail] = useState("");
  const [searchPhone, setSearchPhone] = useState("");
  const [searchBookingId, setSearchBookingId] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [showNotificationForm, setShowNotificationForm] = useState(false);
  const [notificationText, setNotificationText] = useState("");

  useEffect(() => {
    if (adminTab !== "passenger-lookup") {
      setSearchEmail("");
      setSearchPhone("");
      setSearchBookingId("");
      setLookupResult(null);
      setShowNotificationForm(false);
      setNotificationText("");
    }
  }, [adminTab]);

  const handlePassengerLookup = (searchValue, searchField) => {
    let queryVal = (searchValue || "").trim().toLowerCase();
    if (!queryVal) {
      if (searchField === "email") queryVal = searchEmail.trim().toLowerCase();
      else if (searchField === "phone") queryVal = searchPhone.trim();
      else if (searchField === "bookingId") queryVal = searchBookingId.trim().toUpperCase();
    }

    if (!queryVal) {
      showAlert("Please enter a search value.");
      return;
    }

    const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
    const allBookings = getAllBookings() || [];
    const cancellations = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]") || [];

    const parseBookingDate = (dateStr) => {
      if (!dateStr) return new Date(0);
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          return new Date(parts[0], parts[1] - 1, parts[2]);
        } else {
          return new Date(parts[2], parts[1] - 1, parts[0]);
        }
      }
      return new Date(dateStr);
    };

    let matchedUser = null;
    let userBookings = [];

    if (searchField === "bookingId") {
      const booking = allBookings.find(b => b.bookingId.toUpperCase() === queryVal);
      if (booking) {
        const phone = booking.registeredMobile || booking.mobile;
        matchedUser = users.find(u => u.mobile === phone || u.phone === phone || u.email === phone) || {
          name: booking.passengerName,
          mobile: phone || "N/A",
          email: booking.passengerEmail || "N/A",
          createdDate: "12-01-2026"
        };
      } else {
        showAlert("No booking found with this ID.");
        setLookupResult(null);
        return;
      }
    } else if (searchField === "email") {
      matchedUser = users.find(u => u.email && u.email.toLowerCase() === queryVal);
      if (!matchedUser) {
        const booking = allBookings.find(b => b.passengerEmail && b.passengerEmail.toLowerCase() === queryVal);
        if (booking) {
          matchedUser = {
            name: booking.passengerName,
            mobile: booking.registeredMobile || "N/A",
            email: booking.passengerEmail,
            createdDate: "12-01-2026"
          };
        }
      }
    } else if (searchField === "phone") {
      matchedUser = users.find(u => u.mobile === queryVal || u.phone === queryVal);
      if (!matchedUser) {
        const booking = allBookings.find(b => (b.registeredMobile && b.registeredMobile === queryVal) || (b.mobile && b.mobile === queryVal));
        if (booking) {
          matchedUser = {
            name: booking.passengerName,
            mobile: queryVal,
            email: booking.passengerEmail || "N/A",
            createdDate: "12-01-2026"
          };
        }
      }
    }

    if (!matchedUser) {
      showAlert("No passenger found matching the search criteria.");
      setLookupResult(null);
      return;
    }

    const userPhone = matchedUser.mobile;
    const userEmail = matchedUser.email;

    userBookings = allBookings.filter(b => 
      (userPhone && userPhone !== "N/A" && (b.registeredMobile === userPhone || b.mobile === userPhone)) ||
      (userEmail && userEmail !== "N/A" && b.passengerEmail && b.passengerEmail.toLowerCase() === userEmail.toLowerCase())
    );

    const today = new Date();
    today.setHours(0,0,0,0);

    const matchedCancellations = cancellations.filter(cx => {
      const cxName = (cx.passengerName || "").trim().toLowerCase();
      const userName = (matchedUser.name || "").trim().toLowerCase();
      return cxName === userName || (cxName && userName && (cxName.includes(userName) || userName.includes(cxName)));
    });

    const uniqueCancelledIds = new Set([
      ...userBookings.filter(b => b.status === "AdminCancelled" || b.status === "Cancelled").map(b => b.bookingId),
      ...matchedCancellations.map(cx => cx.bookingId)
    ]);

    const completedCount = userBookings.filter(b => b.status === "Completed" || (b.status !== "AdminCancelled" && b.status !== "Cancelled" && parseBookingDate(b.date) < today)).length;
    const cancelledCount = uniqueCancelledIds.size;
    const totalBookingsCount = userBookings.filter(b => b.status !== "AdminCancelled" && b.status !== "Cancelled").length + cancelledCount;

    const currentBooking = userBookings.find(b => b.status !== "AdminCancelled" && b.status !== "Cancelled" && parseBookingDate(b.date) >= today);

    const userRefunds = cancellations.filter(cx => {
      const isBookingMatch = userBookings.some(b => b.bookingId === cx.bookingId);
      if (isBookingMatch) return true;
      
      const cxName = (cx.passengerName || "").trim().toLowerCase();
      const userName = (matchedUser.name || "").trim().toLowerCase();
      return cxName === userName || (cxName && userName && (cxName.includes(userName) || userName.includes(cxName)));
    }).map((cx, idx) => ({
      id: idx + 1,
      amount: cx.refundAmount || cx.farePaid,
      status: cx.refundStatus || "Completed"
    }));

    const supportTickets = [
      { id: 101, topic: "Seat Issue" },
      { id: 115, topic: "Refund Query" },
      { id: 127, topic: "Boarding Point Change" }
    ];

    const passengerReviews = getMergedReviews(allBookings).filter(rev => {
      const phoneMatch = userPhone && userPhone !== "N/A" && rev.passengerMobile === userPhone;
      const emailMatch = userEmail && userEmail !== "N/A" && rev.passengerEmail && rev.passengerEmail.toLowerCase() === userEmail.toLowerCase();
      const bookingMatch = userBookings.some(b => b.bookingId === rev.bookingId);
      return phoneMatch || emailMatch || bookingMatch;
    });

    setLookupResult({
      name: matchedUser.name || "Passenger",
      email: matchedUser.email || "N/A",
      phone: matchedUser.mobile || "N/A",
      createdDate: matchedUser.createdDate || "12-01-2026",
      totalBookings: totalBookingsCount,
      completedTrips: completedCount,
      cancelledTrips: cancelledCount,
      currentBooking: currentBooking || null,
      bookingsList: [
        ...userBookings.filter(b => b.status !== "AdminCancelled" && b.status !== "Cancelled").map(b => ({
          bookingId: b.bookingId,
          status: parseBookingDate(b.date) < today ? "Completed" : "Confirmed"
        })),
        ...Array.from(uniqueCancelledIds).map(id => ({
          bookingId: id,
          status: "Cancelled"
        }))
      ],
      payment: currentBooking ? {
        amount: currentBooking.price || 1150,
        method: currentBooking.paymentMode || "UPI",
        transactionId: `TXN${Math.floor(Math.random() * 90000) + 10000}`,
        status: "Success"
      } : (userBookings.length > 0 ? {
        amount: userBookings[0].price || 1150,
        method: userBookings[0].paymentMode || "UPI",
        transactionId: `TXN${Math.floor(Math.random() * 90000) + 10000}`,
        status: "Success"
      } : null),
      refunds: userRefunds,
      supportTickets: supportTickets,
      reviews: passengerReviews
    });
  };

  const allBuses = buses;
  const globalBookings = backendBookings;

  useEffect(() => {
    const intervalId = setInterval(() => {
      setChatUpdate(prev => prev + 1);
    }, 3000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    
    if (adminTab === "support" && !selectedChatUser) {
      const allChats = getChatsFromStorage();
      const validMobiles = Object.keys(allChats).filter(mobile => {
          const chat = allChats[mobile] || [];
          return Array.isArray(chat) && chat.some(msg => msg.adminConnected);
      });
      if (validMobiles.length > 0) {
          setSelectedChatUser(validMobiles[validMobiles.length - 1]);
      }
    }
  }, [adminTab, selectedChatUser, chatUpdate]);

  useEffect(() => {
    const chatBody = document.getElementById("admin-chat-body");
    if (chatBody) {
      chatBody.scrollTop = chatBody.scrollHeight;
    }
  }, [chatUpdate, selectedChatUser, adminTab]);

  const handleSaveBusSubmit = async (e) => {
    e.preventDefault();
    if (!newBusForm.name.trim() || !newBusForm.dep || !newBusForm.arr) {
      showAlert("Please fill in Bus Name, Departure, and Arrival timings.");
      return;
    }

    const totalSeats = parseInt(newBusForm.seats, 10) || 40;
    const busTypeParts = [
      newBusForm.isAc ? "AC" : "Non-AC",
      newBusForm.isSleeper ? "Sleeper (2+1)" : (newBusForm.isSeater ? "Seater (2+2)" : "Hybrid")
    ];

    const payload = {
      busName: newBusForm.name.trim(),
      busType: busTypeParts.join(" "),
      source: newBusForm.from,
      destination: newBusForm.to,
      departureTime: newBusForm.dep,
      arrivalTime: newBusForm.arr,
      fare: parseFloat(newBusForm.price) || 1000,
      totalSeats,
      availableSeats: totalSeats,
      fleetStatus: newBusForm.fleetStatus || "ACTIVE",
      homeHub: newBusForm.homeHub || newBusForm.from
    };

    try {
      if (editingBus) {
        await axios.put(`/api/buses/${editingBus.id}`, payload);
        showAlert("Bus details and per-date schedules updated in PostgreSQL!");
      } else {
        await axios.post("/api/buses", payload);
        showAlert("New Bus and 14-day per-date schedules saved to PostgreSQL!");
      }
      await fetchBuses();
      await fetchFleetData(occupancyDate);
      setEditingBus(null);
      setNewBusForm({
        name: "",
        from: "Bengaluru",
        to: "Chennai",
        dep: "22:00",
        arr: "05:30",
        duration: "7h 30m",
        price: 1100,
        seats: 40,
        fleetStatus: "ACTIVE",
        homeHub: "Bengaluru",
        rating: 4.5,
        isPrimo: false,
        freeCancellation: true,
        isAc: true,
        isSleeper: true,
        isSeater: false,
        isHybrid: false,
        hasSingleSeats: true
      });
      setAdminTab("buses");
    } catch (err) {
      showAlert(err.response?.data?.message || "Failed to save bus to database.");
    }
  };

  const handleDeleteBus = (busId) => {
    setConfirmModal({
      show: true,
      message: "Are you sure you want to delete this bus and its per-date schedules from PostgreSQL?",
      onConfirm: async () => {
        try {
          await axios.delete(`/api/buses/${busId}`);
          await fetchBuses();
          await fetchFleetData(occupancyDate);
          showAlert("Bus schedule deleted successfully!");
          setAdminTab("buses");
        } catch (err) {
          showAlert(err.response?.data?.message || "Failed to delete bus.");
        } finally {
          setConfirmModal({ show: false, message: "", onConfirm: null });
        }
      }
    });
  };

  const handleEditBusClick = (bus) => {
    setEditingBus(bus);
    setNewBusForm({
      name: bus.name,
      from: bus.from,
      to: bus.to,
      dep: bus.dep,
      arr: bus.arr,
      duration: bus.duration || calculateDuration(bus.dep, bus.arr),
      price: bus.price,
      seats: bus.totalSeats || bus.seats || 40,
      fleetStatus: bus.fleetStatus || "ACTIVE",
      homeHub: bus.homeHub || bus.from,
      rating: bus.rating || 4.5,
      isPrimo: bus.isPrimo || false,
      freeCancellation: bus.freeCancellation !== false,
      isAc: bus.isAc !== false,
      isSleeper: bus.isSleeper || false,
      isSeater: bus.isSeater || false,
      isHybrid: bus.isHybrid || false,
      hasSingleSeats: bus.hasSingleSeats !== false
    });
    setAdminTab("add-bus");
  };

  const handleConfirmCancelTrip = (e) => {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
    if (!cancelBusDate || !cancelBusReason) {
      showAlert("Please provide both date and reason.");
      return;
    }

    const busToCancel = cancelingBus;
    const dateToCancel = cancelBusDate;
    const reasonToCancel = cancelBusReason;

    setCancelingBus(null);
    setCancelBusDate("");
    setCancelBusReason("");

    // Instantly update local bookings state to TRIP_CANCELLED for immediate 0 occupancy feedback
    setBackendBookings(prev => prev.map(bk => {
      if (Number(bk.busId) === Number(busToCancel.id) && isSameDate(bk.journeyDate || bk.date, dateToCancel)) {
        return { ...bk, status: "TRIP_CANCELLED" };
      }
      return bk;
    }));

    axios.post(`/api/bookings/cancel-trip?busId=${busToCancel.id}&journeyDate=${dateToCancel}&reason=${encodeURIComponent(reasonToCancel)}`)
      .then((res) => {
        console.log("Backend cancel-trip response:", res.data);
        // Reload fresh data from database
        axios.get("/api/bookings")
          .then(bkRes => {
            setBackendBookings(bkRes.data || []);
          });
      })
      .catch((err) => console.error("Error calling backend cancel-trip:", err));

    let affectedBookingsCount = 0;
    try {
      const operatorCancelledTrips = JSON.parse(localStorage.getItem("jt_operator_cancelled_trips") || "[]") || [];
      // Avoid duplicates
      const alreadyExists = operatorCancelledTrips.some(
        (t) => t.busId === busToCancel.id && isSameDate(t.date, dateToCancel)
      );
      if (!alreadyExists) {
        operatorCancelledTrips.push({
          busId: busToCancel.id,
          busName: busToCancel.name,
          date: dateToCancel,
          reason: reasonToCancel,
          cancelledAt: new Date().toISOString()
        });
        localStorage.setItem("jt_operator_cancelled_trips", JSON.stringify(operatorCancelledTrips));
      }

      let existingGlobal = [];
      try {
        const storedGlobal = localStorage.getItem("jt_global_bookings");
        if (storedGlobal && storedGlobal !== "undefined") {
          existingGlobal = JSON.parse(storedGlobal) || [];
        }
      } catch (err) {
        console.error("Error parsing global bookings:", err);
      }
      
      const affectedBookings = existingGlobal.filter(b => b.busName === busToCancel.name && isSameDate(b.date, dateToCancel));
      affectedBookingsCount = affectedBookings.length;

      const updateStatus = (bookings) => {
        let changed = false;
        const updated = (bookings || []).map(b => {
          if ((Number(b.busId) === Number(busToCancel.id) || b.busName === busToCancel.name) && isSameDate(b.journeyDate || b.date, dateToCancel) && b.status !== "AdminCancelled") {
            changed = true;
            return { ...b, status: "AdminCancelled", adminCancelReason: reasonToCancel };
          }
          return b;
        });
        return { changed, updated };
      };

      const globalRes = updateStatus(existingGlobal);
      if (globalRes.changed) {
        localStorage.setItem("jt_global_bookings", JSON.stringify(globalRes.updated));
      }

      let users = [];
      try {
        const storedUsers = localStorage.getItem("jt_users");
        if (storedUsers && storedUsers !== "undefined") {
          users = JSON.parse(storedUsers) || [];
        }
      } catch (err) {
        console.error("Error parsing users list:", err);
      }

      users.forEach((u) => {
        const keys = [u.mobile, u.email, u.username].filter(Boolean);
        keys.forEach((key) => {
          const userBookingsKey = `jt_bookings_${key}`;
          let uBookings = [];
          try {
            const storedUBookings = localStorage.getItem(userBookingsKey);
            if (storedUBookings && storedUBookings !== "undefined") {
              uBookings = JSON.parse(storedUBookings) || [];
            }
          } catch (err) {
            console.error(`Error parsing bookings for key ${key}:`, err);
          }

          if (uBookings && uBookings.length > 0) {
            const userRes = updateStatus(uBookings);
            if (userRes.changed) {
              localStorage.setItem(userBookingsKey, JSON.stringify(userRes.updated));
              
              const notifKey = `jt_passenger_notifications_${key}`;
              let userNotifs = [];
              try {
                const storedNotifs = localStorage.getItem(notifKey);
                if (storedNotifs && storedNotifs !== "undefined") {
                  userNotifs = JSON.parse(storedNotifs) || [];
                }
              } catch (err) {
                console.error(`Error parsing notifications for key ${key}:`, err);
              }
              
              const changedBookings = userRes.updated.filter(b => (Number(b.busId) === Number(busToCancel.id) || b.busName === busToCancel.name) && isSameDate(b.journeyDate || b.date, dateToCancel) && b.status === "AdminCancelled");
              changedBookings.forEach(cb => {
                userNotifs.unshift({
                  id: `notif-${Date.now()}-${Math.random()}`,
                  title: `Trip Cancelled by Operator`,
                  body: `Your booking ${cb.bookingId} for bus ${busToCancel.name} on ${dateToCancel} has been cancelled. Reason: ${reasonToCancel}. Click here to Refund or Reschedule.`,
                  timestamp: new Date().toLocaleString(),
                  unread: true,
                  bookingId: cb.bookingId
                });
              });
              localStorage.setItem(notifKey, JSON.stringify(userNotifs));
            }
          }
        });
      });

      const cancelledAssignments = (assignments || []).filter(a => Number(a.busId) === Number(busToCancel.id) && isSameDate(a.date, dateToCancel));
      if (cancelledAssignments.length > 0) {
        Promise.all(
          cancelledAssignments.map(a => axios.delete(`/api/admin/fleet/assignments/${a.id}`).catch(() => {}))
        ).then(() => fetchFleetData(occupancyDate));
      }
    } catch (err) {
      console.error("Local storage trip cancellation failed:", err);
    }

    showAlert(`Successfully cancelled trip. Notified passengers for ${affectedBookingsCount} bookings.`);
  };

  const handleAdminSend = (e) => {
    e.preventDefault();
    if (!adminChatMessage.trim() || !selectedChatUser) return;

    const allChats = getChatsFromStorage();
    const userChat = allChats[selectedChatUser] || [];

    const newMsg = {
        id: Date.now(),
        sender: "admin",
        text: adminChatMessage.trim(),
        time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
    };

    const updatedChat = [...userChat, newMsg];
    saveChatToStorage(selectedChatUser, updatedChat);

    const existingNotifications = JSON.parse(localStorage.getItem(`jt_passenger_notifications_${selectedChatUser}`) || "[]");
    const newNotification = {
        id: `notif-${Date.now()}`,
        title: "Admin replied",
        body: adminChatMessage.trim(),
        timestamp: new Date().toLocaleString(),
        unread: true
    };
    localStorage.setItem(`jt_passenger_notifications_${selectedChatUser}`, JSON.stringify([newNotification, ...existingNotifications]));

    setAdminChatMessage("");
    setChatUpdate(c => c + 1);
  };


  const handleCancelBooking = (bookingId) => {
    setConfirmModal({
      show: true,
      message: `Are you sure you want to cancel booking ${bookingId}?`,
      onConfirm: () => {
        const existingGlobal = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]");
        const targetBooking = existingGlobal.find((b) => b.bookingId === bookingId);
        const nextGlobal = existingGlobal.filter((b) => b.bookingId !== bookingId);
        localStorage.setItem("jt_global_bookings", JSON.stringify(nextGlobal));

        const users = JSON.parse(localStorage.getItem("jt_users") || "[]");
        users.forEach((u) => {
          const userBookingsKey = `jt_bookings_${u.mobile}`;
          const uBookings = JSON.parse(localStorage.getItem(userBookingsKey) || "[]");
          const uBookingsNext = uBookings.filter((b) => b.bookingId !== bookingId);
          localStorage.setItem(userBookingsKey, JSON.stringify(uBookingsNext));
        });

        if (targetBooking) {
          const pricePaid = targetBooking.price || 1200;
          const cancellations = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]");
          cancellations.push({
            cancellationId: `cx-${Date.now()}`,
            bookingId: targetBooking.bookingId,
            passengerName: targetBooking.passengerName || "Passenger",
            busName: targetBooking.busName,
            route: `${targetBooking.from} → ${targetBooking.to}`,
            date: targetBooking.date,
            seatNo: targetBooking.seat || "A1",
            farePaid: pricePaid,
            cancellationFee: 150,
            refundAmount: pricePaid - 150,
            reason: "Cancelled by Admin",
            refundStatus: "Refund Initiated Successfully",
            timestamp: new Date().toLocaleString()
          });
          localStorage.setItem("jt_global_cancellations", JSON.stringify(cancellations));
        }

        showAlert("Booking canceled successfully!");
        setAdminTab("bookings");
        setConfirmModal({ show: false, message: "", onConfirm: null });
      }
    });
  };

  return (
    <>
      {/* White Header with Centered Red Admin Dashboard Title & Top Right Logout Button */}
      <header className="jt-admin-header-custom" style={{ 
        display: "flex", 
        justifyContent: "space-between", 
        alignItems: "center", 
        padding: "16px 30px", 
        width: "100%", 
        boxSizing: "border-box", 
        background: "#ffffff", 
        borderBottom: "1.5px solid #e2e8f0",
        position: "sticky",
        top: 0,
        zIndex: 50
      }}>
        {/* Left Admin Panel Heading */}
        <div>
          <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: "1.5rem", color: "#1e293b", margin: 0 }}>Admin Panel</h2>
          <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.78rem", fontWeight: "600", lineHeight: "1.3" }}>Manage fleet, bookings, chats, and reviews</p>
        </div>
        
        {/* Right side Logout button */}
        <div style={{ width: "120px", display: "flex", justifyContent: "flex-end" }}>
          <button onClick={handleLogout} className="jt-logout-btn" style={{
            background: "#cf2e2e",
            border: "none",
            color: "#ffffff",
            padding: "8px 18px",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "700",
            fontSize: "0.85rem",
            boxShadow: "0 4px 10px rgba(207, 46, 46, 0.2)",
            transition: "all 0.2s"
          }}>
            Logout
          </button>
        </div>
      </header>
      <div className="jt-admin-panel" style={{ background: "#ffffff", padding: "24px", flex: 1, width: "100%", boxSizing: "border-box", overflowX: "clip" }}>
      <div style={{ display: "flex", gap: "24px", minHeight: "650px", textAlign: "left" }}>
        {/* Left Sidebar for Tabs */}
        <div className="jt-admin-sidebar" style={{ width: "205px", flexShrink: 0, display: "flex", flexDirection: "column", gap: "20px", borderRight: "2px solid #f1f5f9", paddingRight: "16px", position: "sticky", top: "96px", alignSelf: "flex-start", maxHeight: "calc(100vh - 120px)", overflowY: "auto" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "dashboard-summary" ? "active" : ""}`}
              onClick={() => { setAdminTab("dashboard-summary"); setEditingBus(null); }}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "dashboard-summary" ? "#cf2e2e" : "#fff", color: adminTab === "dashboard-summary" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Dashboard</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "buses" ? "active" : ""}`}
              onClick={() => { setAdminTab("buses"); setEditingBus(null); }}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "buses" ? "#cf2e2e" : "#fff", color: adminTab === "buses" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><rect x="3" y="4" width="18" height="12" rx="2"/><circle cx="7" cy="19" r="2"/><circle cx="17" cy="19" r="2"/><path d="M6 16v1h12v-1"/><path d="M12 4v4"/><path d="M7 8h10"/></svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Manage Buses</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "add-bus" ? "active" : ""}`}
              onClick={() => {
                setAdminTab("add-bus");
                if (!editingBus) {
                  setNewBusForm({
                    name: "",
                    from: "Chennai",
                    to: "Bangalore",
                    dep: "22:00",
                    arr: "05:30",
                    duration: "7h 30m",
                    price: 1000,
                    seats: 36,
                    rating: 4.5,
                    isPrimo: false,
                    freeCancellation: true,
                    isAc: true,
                    isSleeper: true,
                    isSeater: false,
                    isHybrid: false,
                    hasSingleSeats: true
                  });
                }
              }}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "add-bus" ? "#cf2e2e" : "#fff", color: adminTab === "add-bus" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              {editingBus ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Edit Bus</span>
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Add New Bus</span>
                </>
              )}
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "bookings" ? "active" : ""}`}
              onClick={() => setAdminTab("bookings")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "bookings" ? "#cf2e2e" : "#fff", color: adminTab === "bookings" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/></svg>
              <span title="Manage Bookings" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Manage Bookings</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "support" ? "active" : ""}`}
              onClick={() => setAdminTab("support")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "support" ? "#cf2e2e" : "#fff", color: adminTab === "support" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Support Chats</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "faq-feedback" ? "active" : ""}`}
              onClick={() => setAdminTab("faq-feedback")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "faq-feedback" ? "#cf2e2e" : "#fff", color: adminTab === "faq-feedback" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>FAQ Feedback</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "cancellations" ? "active" : ""}`}
              onClick={() => setAdminTab("cancellations")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "cancellations" ? "#cf2e2e" : "#fff", color: adminTab === "cancellations" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10"/>
                <line x1="15" y1="9" x2="9" y2="15"/>
                <line x1="9" y1="9" x2="15" y2="15"/>
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Cancellations</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "reviews" ? "active" : ""}`}
              onClick={() => setAdminTab("reviews")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "reviews" ? "#cf2e2e" : "#fff", color: adminTab === "reviews" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Trip Reviews</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "lookup" ? "active" : ""}`}
              onClick={() => setAdminTab("lookup")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "lookup" ? "#cf2e2e" : "#fff", color: adminTab === "lookup" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <circle cx="11" cy="11" r="8"/>
                <line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <span title="Passenger Lookup" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Passenger Lookup</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "performance" ? "active" : ""}`}
              onClick={() => setAdminTab("performance")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "performance" ? "#cf2e2e" : "#fff", color: adminTab === "performance" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <line x1="18" y1="20" x2="18" y2="10"/>
                <line x1="12" y1="20" x2="12" y2="4"/>
                <line x1="6" y1="20" x2="6" y2="14"/>
              </svg>
              <span title="Bus Performance" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Bus Performance</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "dynamic-pricing" ? "active" : ""}`}
              onClick={() => setAdminTab("dynamic-pricing")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "dynamic-pricing" ? "#cf2e2e" : "#fff", color: adminTab === "dynamic-pricing" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <line x1="12" y1="1" x2="12" y2="23"/>
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
              </svg>
              <span title="Dynamic Pricing" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Dynamic Pricing</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "predictive-analytics" ? "active" : ""}`}
              onClick={() => setAdminTab("predictive-analytics")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "predictive-analytics" ? "#cf2e2e" : "#fff", color: adminTab === "predictive-analytics" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <line x1="18" y1="20" x2="18" y2="10"/>
                <line x1="12" y1="20" x2="12" y2="4"/>
                <line x1="6" y1="20" x2="6" y2="14"/>
                <path d="M12 4l3 3m-3-3l-3 3"/>
              </svg>
              <span title="Predictive Analytics" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Predictive Analytics</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "driver-mgmt" ? "active" : ""}`}
              onClick={() => setAdminTab("driver-mgmt")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "driver-mgmt" ? "#cf2e2e" : "#fff", color: adminTab === "driver-mgmt" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span title={`Driver Management (${drivers.length})`} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Driver Management ({drivers.length})</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "festivals" ? "active" : ""}`}
              onClick={() => setAdminTab("festivals")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "festivals" ? "#cf2e2e" : "#fff", color: adminTab === "festivals" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Festival &amp; Events</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "missed-demand" ? "active" : ""}`}
              onClick={() => setAdminTab("missed-demand")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "missed-demand" ? "#cf2e2e" : "#fff", color: adminTab === "missed-demand" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <circle cx="11" cy="11" r="8"/>
                <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                <line x1="11" y1="8" x2="11" y2="14"/>
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Missed Demand</span>
            </button>
            <button
              type="button"
              className={`jt-admin-nav-btn ${adminTab === "offers" ? "active" : ""}`}
              onClick={() => setAdminTab("offers")}
              style={{ width: "100%", padding: "12px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "700", cursor: "pointer", background: adminTab === "offers" ? "#cf2e2e" : "#fff", color: adminTab === "offers" ? "#fff" : "#334155", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem", transition: "all 0.2s", boxSizing: "border-box" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ display: "block", flexShrink: 0 }}>
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                <line x1="7" y1="7" x2="7.01" y2="7"/>
              </svg>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Frequency Offers</span>
            </button>
          </div>
        </div>

        {/* Right Side Content Panel */}
        <div style={{ flexGrow: 1, minWidth: 0, paddingLeft: "10px" }}>

      {adminTab === "dashboard-summary" && (
        <div style={{ animation: "fadeIn 0.3s ease-in-out" }}>
          <div style={{ marginBottom: "25px" }}>
            <h2 style={{ margin: 0, fontSize: "1.6rem", fontWeight: "900", color: "#0f172a", display: "flex", alignItems: "center" }}>Dashboard</h2>
            <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.85rem", fontWeight: "600" }}>
              Real-time load factors, priority fleet alerts, and dynamic pricing metrics.
            </p>
          </div>

          {/* Today's Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "20px", marginBottom: "25px" }}>
            <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #4338ca 0%, #312e81 100%)", color: "#fff", padding: "22px 24px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#e0e7ff", textTransform: "uppercase", letterSpacing: "0.6px" }}>Total Passengers</span>
              <h3 style={{ fontSize: "2rem", margin: "8px 0 4px 0", fontWeight: "900" }}>{dashboardSummary.totalPassengers}</h3>
              <span style={{ fontSize: "0.72rem", color: "#c7d2fe" }}>Aggregated demand count</span>
            </div>
            <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #059669 0%, #065f46 100%)", color: "#fff", padding: "22px 24px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#d1fae5", textTransform: "uppercase", letterSpacing: "0.6px" }}>Today's Bookings</span>
              <h3 style={{ fontSize: "2rem", margin: "8px 0 4px 0", fontWeight: "900" }}>{dashboardSummary.totalBookings || 0}</h3>
              <span style={{ fontSize: "0.72rem", color: "#a7f3d0" }}>Successful tickets booked</span>
            </div>
            <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #ea580c 0%, #9a3412 100%)", color: "#fff", padding: "22px 24px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#ffedd5", textTransform: "uppercase", letterSpacing: "0.6px" }}>Today's Revenue</span>
              <h3 style={{ fontSize: "2rem", margin: "8px 0 4px 0", fontWeight: "900" }}>₹{dashboardSummary.totalRevenue.toLocaleString()}</h3>
              <span style={{ fontSize: "0.72rem", color: "#fed7aa" }}>Ticket sales value</span>
            </div>
            <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #334155 0%, #0f172a 100%)", color: "#fff", padding: "22px 24px" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#e2e8f0", textTransform: "uppercase", letterSpacing: "0.6px" }}>Total Booking Intents</span>
              <h3 style={{ fontSize: "2rem", margin: "8px 0 4px 0", fontWeight: "900" }}>{dashboardSummary.totalBookingIntents}</h3>
              <span style={{ fontSize: "0.72rem", color: "#cbd5e1" }}>Searches & seat selections</span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "25px", marginBottom: "25px" }}>
            {/* Today's Route Leaders */}
            <div className="jt-insight-card" style={{ padding: "24px" }}>
              <h4 style={{ margin: "0 0 16px 0", fontSize: "1.05rem", fontWeight: "800", color: "#0f172a" }}>Route Insights & Indicators</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 14px", borderRadius: "10px" }}>
                  <span style={{ fontSize: "0.84rem", color: "#64748b", fontWeight: "700" }}>Highest Demand Route</span>
                  <span style={{ fontSize: "0.88rem", fontWeight: "800", color: "#1e293b" }}>{dashboardSummary.highestDemandRoute}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 14px", borderRadius: "10px" }}>
                  <span style={{ fontSize: "0.84rem", color: "#64748b", fontWeight: "700" }}>Highest Revenue Route</span>
                  <span style={{ fontSize: "0.88rem", fontWeight: "800", color: "#059669" }}>{dashboardSummary.highestRevenueRoute}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 14px", borderRadius: "10px" }}>
                  <span style={{ fontSize: "0.84rem", color: "#64748b", fontWeight: "700" }}>Highest Occupancy Route</span>
                  <span style={{ fontSize: "0.88rem", fontWeight: "800", color: "#d97706" }}>{dashboardSummary.highestOccupancyRoute}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 14px", borderRadius: "10px" }}>
                  <span style={{ fontSize: "0.84rem", color: "#64748b", fontWeight: "700" }}>Occupancy Percentage</span>
                  <span style={{ fontSize: "0.88rem", fontWeight: "800", color: "#4f46e5" }}>{dashboardSummary.avgOccupancy}%</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 14px", borderRadius: "10px" }}>
                  <span style={{ fontSize: "0.84rem", color: "#64748b", fontWeight: "700" }}>Prediction Readiness</span>
                  <span style={{ fontSize: "0.74rem", fontWeight: "800", padding: "5px 12px", borderRadius: "999px", background: "#d1fae5", color: "#065f46" }}>
                    {dashboardSummary.predictionStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Fleet Alerts (Feature 2: Extra-Bus & Reduce-Bus with Approve / Reject) */}
            <div className="jt-insight-card" style={{ padding: "24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "14px", flexWrap: "wrap" }}>
                <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" style={{ marginRight: "8px" }}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                  Extra-Bus &amp; Reduce-Bus Alerts
                </h4>
                <button
                  type="button"
                  onClick={() => setAdminTab("predictive-analytics")}
                  style={{ padding: "6px 14px", background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", borderRadius: "999px", fontSize: "0.74rem", fontWeight: "800", cursor: "pointer" }}
                >
                  Open Full Alerts ({fleetAlertsData?.pendingCount || 0} Pending) ➔
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "270px", overflowY: "auto" }}>
                {(() => {
                  const pendingList = (fleetAlertsData?.alerts || []).filter(a => a.status === "PENDING");
                  if (pendingList.length > 0) {
                    return pendingList.slice(0, 6).map((a) => {
                      const isAdd = a.alertType === "ADD_BUS";
                      const bg = isAdd ? "#fef2f2" : "#fffbeb";
                      const border = isAdd ? "#fca5a5" : "#fcd34d";
                      const text = isAdd ? "#991b1b" : "#92400e";
                      const busy = decidingAlertKey === a.alertKey;
                      return (
                        <div key={a.alertKey} style={{ background: bg, border: `1px solid ${border}`, borderLeft: `4px solid ${isAdd ? "#dc2626" : "#d97706"}`, padding: "12px 14px", borderRadius: "12px", color: text }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.72rem", fontWeight: "900", textTransform: "uppercase", gap: "8px" }}>
                            <span>{a.suggestionTitle}</span>
                            <span>{a.date} ({a.dayOfWeek})</span>
                          </div>
                          <div style={{ fontSize: "0.84rem", fontWeight: "800", margin: "4px 0" }}>{a.routeLabel}</div>
                          <div style={{ fontSize: "0.75rem", opacity: 0.9 }}>{a.reasonText}</div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ fontSize: "0.7rem", fontWeight: "700", opacity: 0.85 }}>
                              {isAdd ? `Reserve free: ${a.reserveBusesFreeCount} · Driver: ${a.recommendedDriver}` : "Safe low-load trip reduction"}
                            </span>
                            <div style={{ display: "flex", gap: "6px" }}>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAlertDecision(a, "APPROVE")}
                                style={{ padding: "5px 10px", background: "#059669", color: "#fff", border: "none", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                              >
                                {busy ? "Saving..." : "✓ Approve"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAlertDecision(a, "REJECT")}
                                style={{ padding: "5px 10px", background: "#fff", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.72rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                              >
                                ✕ Reject
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    });
                  }
                  return (
                    <div style={{ textAlign: "center", padding: "24px", color: "#64748b", fontSize: "0.82rem", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1" }}>
                      <div style={{ fontSize: "1.5rem", marginBottom: "8px" }}>✅</div>
                      <div style={{ fontWeight: "700" }}>All operations normal</div>
                      <div style={{ marginTop: "4px", opacity: 0.75 }}>No pending extra-bus or reduce-bus alerts right now.</div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {adminTab === "buses" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px", flexWrap: "wrap", gap: "10px" }}>
            <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Configure Bus Schedules &amp; Timings ({allBuses.length})</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "#f8fafc", padding: "6px 12px", borderRadius: "10px", border: "1.5px solid #e2e8f0" }}>
              <span style={{ fontSize: "0.82rem", fontWeight: "700", color: "#475569" }}>View Occupancy Date:</span>
              <input 
                type="date" 
                value={occupancyDate} 
                onChange={(e) => setOccupancyDate(e.target.value)} 
                style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600", outline: "none", color: "#1e293b", background: "#ffffff", colorScheme: "light" }} 
              />
            </div>
          </div>
          {allBuses.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
              No buses found. Add some buses to configure routes!
            </div>
          ) : (
            <div style={{ background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)", width: "100%" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.72rem" }}>
                <thead>
                  <tr style={{ background: "#ffffff", borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Bus Details</th>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Route</th>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Timings</th>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Fare</th>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Type / Features</th>
                    <th style={{ padding: "8px 8px", whiteSpace: "nowrap" }}>Occupancy</th>
                    <th style={{ padding: "8px 8px", textAlign: "center", whiteSpace: "nowrap" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {buses.slice((busPage - 1) * busRowsPerPage, busPage * busRowsPerPage).map((bus) => (
                    <tr key={bus.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                      <td style={{ padding: "7px 8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}>
                          <span style={{ fontWeight: "700", color: "#1e293b" }}>{bus.busName || bus.name}</span>
                          <span style={{
                            background: bus.fleetStatus === "RESERVE" ? "#fef3c7" : "#ecfdf5",
                            color: bus.fleetStatus === "RESERVE" ? "#92400e" : "#065f46",
                            fontSize: "0.62rem", padding: "2px 6px", borderRadius: "4px", fontWeight: "800"
                          }}>
                            {bus.fleetStatus || "ACTIVE"}
                          </span>
                          {bus.isPrimo && <span style={{ background: "#fef3c7", color: "#d97706", fontSize: "0.62rem", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", textTransform: "uppercase" }}>Primo</span>}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748b", whiteSpace: "nowrap", marginTop: "2px" }}>{bus.busCode || `ID: ${bus.id}`} · Hub: {bus.homeHub || bus.source || bus.from}</div>
                        {(() => {
                          const activeAsg = assignments.find(a => Number(a.busId) === Number(bus.id) && a.date === occupancyDate);
                          if (activeAsg) {
                            const drv = drivers.find(d => Number(d.id) === Number(activeAsg.driverId));
                            const drvName = drv ? drv.name : activeAsg.driverName;
                            return (
                              <div style={{ marginTop: "6px", background: "#f8fafc", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.72rem" }}>
                                <div style={{ fontWeight: "700", color: "#0f172a" }}>Driver ({occupancyDate}): {drvName}</div>
                                {drv && (
                                  <div style={{ color: "#475569" }}>
                                    Prefers: {drv.preferredRoutes || drv.homeHub || "Any"} · <span style={{ color: drv.status === "On Duty" ? "#1e40af" : "#059669", fontWeight: "700" }}>{drv.status}</span>
                                  </div>
                                )}
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </td>
                      <td style={{ padding: "7px 8px", whiteSpace: "nowrap", fontWeight: "600", color: "#334155" }}>
                        {bus.source || bus.from} ➔ {bus.destination || bus.to}
                      </td>
                      <td style={{ padding: "7px 8px", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: "600", color: "#1e293b" }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ display: "block" }}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                          {bus.departureTime || bus.dep} - {bus.arrivalTime || bus.arr}
                        </div>
                        <div style={{ fontSize: "0.75rem", color: "#64748b" }}>Duration: {bus.duration || calculateDuration(bus.departureTime || bus.dep, bus.arrivalTime || bus.arr)}</div>
                      </td>
                      <td style={{ padding: "12px", fontWeight: "700", color: "#059669" }}>
                        ₹{bus.fare !== undefined ? bus.fare : bus.price}
                      </td>
                      <td style={{ padding: "7px 8px" }}>
                        <div style={{ fontSize: "0.76rem", display: "flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            {bus.isAc ? (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2v20M17 5L7 19M19 17L5 7M2 12h20"/></svg>
                                A/C
                              </>
                            ) : (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                                Non-A/C
                              </>
                            )}
                          </span>
                          ·
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            {bus.isSleeper ? (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M2 4v16M2 11h20M2 17h20M22 4v16M6 4h4v7H6z"/></svg>
                                Sleeper
                              </>
                            ) : bus.isSeater ? (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                                Seater
                              </>
                            ) : (
                              <>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M4 4l5 5M15 15l6 6"/></svg>
                                Hybrid
                              </>
                            )}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#94a3b8", marginTop: "2px", whiteSpace: "nowrap" }}>
                          Seats: {bus.availableSeats !== undefined ? bus.availableSeats : bus.seats} · {bus.freeCancellation ? "Free Cancel" : "No Cancel"}
                        </div>
                      </td>
                      <td style={{ padding: "7px 8px", minWidth: "105px" }}>
                        {(() => {
                           const dateSchedule = tripSchedules.find(ts => Number(ts.busId) === Number(bus.id));
                           const bookedFromBookings = backendBookings.filter(
                             (bk) =>
                              Number(bk.busId) === Number(bus.id) &&
                              isSameDate(bk.journeyDate || bk.date, occupancyDate) &&
                              bk.status !== "Cancelled" &&
                              bk.status !== "AdminCancelled" &&
                              bk.status !== "TRIP_CANCELLED" &&
                              bk.status !== "REFUNDED"
                           ).length;
                           const totalSeats = dateSchedule ? dateSchedule.totalSeats : (bus.totalSeats || bus.seats || 40);
                           const bookedCount = dateSchedule ? Math.max(dateSchedule.bookedSeats || 0, bookedFromBookings) : bookedFromBookings;
                           const occupancyPct = Math.min(100, Math.round((bookedCount / totalSeats) * 100));
                           
                           let barColor = "#059669"; // Green
                           if (occupancyPct > 80) barColor = "#dc2626"; // Red
                           else if (occupancyPct > 40) barColor = "#d97706"; // Orange

                           return (
                             <div style={{ width: "100%" }}>
                               <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: "700", marginBottom: "4px" }}>
                                 <span style={{ color: "#334155" }}>{bookedCount}/{totalSeats} Seats</span>
                                 <span style={{ color: "#334155" }}>{occupancyPct}%</span>
                               </div>
                               <div style={{ height: "6px", width: "100%", background: "#e2e8f0", borderRadius: "3px", overflow: "hidden" }}>
                                 <div style={{ height: "100%", width: `${occupancyPct}%`, background: barColor, borderRadius: "3px" }} />
                               </div>
                               <span style={{ display: "block", fontSize: "0.65rem", color: "#64748b", fontWeight: "600", marginTop: "2px" }}>For {formatDateToDisplay(occupancyDate)}</span>
                             </div>
                           );
                         })()}
                      </td>
                      <td style={{ padding: "7px 8px", textAlign: "center" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "4px" }}>
                          <button
                            type="button"
                            onClick={() => handleEditBusClick(bus)}
                            style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#1e293b", padding: "4px 7px", borderRadius: "6px", cursor: "pointer", fontWeight: "600", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: "3px", whiteSpace: "nowrap" }}
                          >
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelingBus(bus)}
                            style={{ background: "#fef08a", border: "1px solid #fde047", color: "#92400e", padding: "4px 7px", borderRadius: "6px", cursor: "pointer", fontWeight: "600", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: "3px", whiteSpace: "nowrap" }}
                          >
                            Cancel Trip
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBus(bus.id)}
                            style={{ background: "#fee2e2", border: "1px solid #fca5a5", color: "#991b1b", padding: "4px 7px", borderRadius: "6px", cursor: "pointer", fontWeight: "600", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: "3px", whiteSpace: "nowrap" }}
                          >
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(() => {
                const totalEntries = buses.length;
                const totalPages = Math.max(1, Math.ceil(totalEntries / busRowsPerPage));
                const safePage = Math.min(busPage, totalPages);
                const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * busRowsPerPage + 1;
                const endEntry = Math.min(safePage * busRowsPerPage, totalEntries);
                const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
                return (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", borderTop: "1px solid #e2e8f0", background: "#ffffff", flexWrap: "wrap", gap: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                      <span>
                        Showing <strong style={{ color: "#1e293b" }}>{startEntry}</strong> to <strong style={{ color: "#1e293b" }}>{endEntry}</strong> of <strong style={{ color: "#1e293b" }}>{totalEntries}</strong> entries
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span>Rows per page:</span>
                        <select
                          value={busRowsPerPage}
                          onChange={(e) => { setBusRowsPerPage(Number(e.target.value)); setBusPage(1); }}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#1e293b", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer" }}
                        >
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setBusPage(1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        «
                      </button>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setBusPage(safePage - 1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        ‹
                      </button>
                      {pageNumbers.map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setBusPage(num)}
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
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setBusPage(safePage + 1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setBusPage(totalPages)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        »
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {adminTab === "add-bus" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px", flexWrap: "wrap", gap: "10px" }}>
            <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>
              {editingBus ? `Edit Bus Schedule: ${editingBus.name}` : showAddBusForm ? "Register a New Bus & Timings" : `Added Buses (${allBuses.length})`}
            </h3>
            <button
              type="button"
              onClick={() => {
                if (editingBus) {
                  setEditingBus(null);
                  setShowAddBusForm(false);
                } else {
                  setShowAddBusForm(!showAddBusForm);
                }
              }}
              style={{
                background: showAddBusForm || editingBus ? "#f1f5f9" : "#cf2e2e",
                color: showAddBusForm || editingBus ? "#334155" : "#ffffff",
                border: showAddBusForm || editingBus ? "1px solid #cbd5e1" : "none",
                padding: "9px 18px",
                borderRadius: "8px",
                fontWeight: "700",
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              {showAddBusForm || editingBus ? "← Back to Added Buses" : "+ Add New Bus"}
            </button>
          </div>

          {!(showAddBusForm || editingBus) ? (
            <div style={{ background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)", width: "100%" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.78rem" }}>
                <thead>
                  <tr style={{ background: "#ffffff", borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ padding: "10px 12px" }}>Bus Name</th>
                    <th style={{ padding: "10px 12px" }}>Route</th>
                    <th style={{ padding: "10px 12px" }}>Timings</th>
                    <th style={{ padding: "10px 12px" }}>Fare</th>
                    <th style={{ padding: "10px 12px" }}>Status</th>
                    <th style={{ padding: "10px 12px", textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {allBuses.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>
                        No buses added yet. Click "+ Add New Bus" to register one.
                      </td>
                    </tr>
                  ) : (
                    allBuses.slice((getTablePageState("add-bus").page - 1) * getTablePageState("add-bus").rowsPerPage, getTablePageState("add-bus").page * getTablePageState("add-bus").rowsPerPage).map((bus) => (
                      <tr key={bus.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={{ padding: "9px 12px", fontWeight: "700", color: "#1e293b" }}>
                          {bus.busName || bus.name}
                          <span style={{ display: "block", fontSize: "0.7rem", fontWeight: "500", color: "#64748b" }}>{bus.busCode || `ID: ${bus.id}`}</span>
                        </td>
                        <td style={{ padding: "9px 12px", color: "#334155", fontWeight: "600" }}>
                          {bus.source || bus.from} ➔ {bus.destination || bus.to}
                        </td>
                        <td style={{ padding: "9px 12px", color: "#475569" }}>
                          {bus.departureTime || bus.dep} - {bus.arrivalTime || bus.arr}
                        </td>
                        <td style={{ padding: "9px 12px", fontWeight: "700", color: "#059669" }}>
                          ₹{bus.baseFare || bus.fare || bus.price}
                        </td>
                        <td style={{ padding: "9px 12px" }}>
                          <span style={{
                            background: bus.fleetStatus === "RESERVE" ? "#fef3c7" : "#ecfdf5",
                            color: bus.fleetStatus === "RESERVE" ? "#92400e" : "#065f46",
                            fontSize: "0.65rem", padding: "2px 6px", borderRadius: "4px", fontWeight: "800"
                          }}>
                            {bus.fleetStatus || "ACTIVE"}
                          </span>
                        </td>
                        <td style={{ padding: "9px 12px", textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => handleEditBusClick(bus)}
                            style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#1e293b", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontWeight: "600", fontSize: "0.72rem" }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {renderTablePagination("add-bus", allBuses.length)}
            </div>
          ) : (
        <form onSubmit={handleSaveBusSubmit} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Bus Fleet Name *</label>
            <input
              type="text"
              value={newBusForm.name}
              onChange={(e) => setNewBusForm({ ...newBusForm, name: e.target.value })}
              placeholder="e.g. Jagan Multi-Axle AC Sleeper (2+1)"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Fare Ticket Price (₹) *</label>
            <input
              type="number"
              value={newBusForm.price}
              onChange={(e) => setNewBusForm({ ...newBusForm, price: parseInt(e.target.value, 10) || 0 })}
              placeholder="e.g. 1150"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Origin City (From) *</label>
            <select
              value={newBusForm.from}
              onChange={(e) => setNewBusForm({ ...newBusForm, from: e.target.value })}
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
            >
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Destination City (To) *</label>
            <select
              value={newBusForm.to}
              onChange={(e) => setNewBusForm({ ...newBusForm, to: e.target.value })}
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
            >
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Departure Time (24h) *</label>
            <input
              type="text"
              value={newBusForm.dep}
              onChange={(e) => setNewBusForm({ ...newBusForm, dep: e.target.value })}
              placeholder="e.g. 22:00"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Arrival Time (24h) *</label>
            <input
              type="text"
              value={newBusForm.arr}
              onChange={(e) => setNewBusForm({ ...newBusForm, arr: e.target.value })}
              placeholder="e.g. 05:30"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Duration *</label>
            <input
              type="text"
              value={newBusForm.duration}
              onChange={(e) => setNewBusForm({ ...newBusForm, duration: e.target.value })}
              placeholder="e.g. 7h 30m"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Seating Capacity *</label>
            <input
              type="number"
              value={newBusForm.seats}
              onChange={(e) => setNewBusForm({ ...newBusForm, seats: parseInt(e.target.value, 10) || 40 })}
              placeholder="e.g. 40"
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              required
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Fleet Assignment Role</label>
            <select
              value={newBusForm.fleetStatus}
              onChange={(e) => setNewBusForm({ ...newBusForm, fleetStatus: e.target.value })}
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
            >
              <option value="ACTIVE">ACTIVE (Creates 14-day daily schedules)</option>
              <option value="RESERVE">RESERVE (Standby pool for extra-bus alerts)</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Home Hub City</label>
            <select
              value={newBusForm.homeHub}
              onChange={(e) => setNewBusForm({ ...newBusForm, homeHub: e.target.value })}
              style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
            >
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {busFormAvailability && (
            <div style={{ gridColumn: "span 2", padding: "14px 16px", background: "#eff6ff", borderRadius: "10px", border: "1.5px solid #bfdbfe", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", fontSize: "0.85rem" }}>
              <div>
                <strong style={{ color: "#1e3a8a" }}>Crew & Bus Readiness ({newBusForm.from} ➔ {newBusForm.to} on {occupancyDate}):</strong>
                <div style={{ color: "#1e40af", marginTop: "4px" }}>
                  Scheduled Buses: <strong>{busFormAvailability.busesScheduledOnDateCount}</strong> · Free Reserve Buses: <strong>{busFormAvailability.reserveBusesFreeCount}</strong>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ color: "#065f46", fontWeight: "800" }}>
                  Free Drivers Matching Preferred Route: {busFormAvailability.driversFreePreferredCount} / {busFormAvailability.driversFreeCount} Free
                </div>
                <div style={{ color: "#475569", fontSize: "0.78rem" }}>
                  Occupied on Duty: {busFormAvailability.driversOccupiedCount} · On Leave: {busFormAvailability.driversOnLeaveCount}
                </div>
              </div>
            </div>
          )}

          <div style={{ gridColumn: "span 2", display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontWeight: "700", fontSize: "0.85rem", color: "#475569" }}>Seating Configuration Layout *</label>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setNewBusForm({ ...newBusForm, isSleeper: true, isSeater: false, isHybrid: false })}
                style={{ flex: 1, padding: "12px", borderRadius: "8px", border: "1px solid #ccc", background: newBusForm.isSleeper ? "#111827" : "#fff", color: newBusForm.isSleeper ? "#fff" : "#333", cursor: "pointer", fontWeight: "700", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M2 4v16M2 11h20M2 17h20M22 4v16M6 4h4v7H6z"/></svg>
                Sleeper (2+1)
              </button>
              <button
                type="button"
                onClick={() => setNewBusForm({ ...newBusForm, isSleeper: false, isSeater: true, isHybrid: false })}
                style={{ flex: 1, padding: "12px", borderRadius: "8px", border: "1px solid #ccc", background: newBusForm.isSeater ? "#111827" : "#fff", color: newBusForm.isSeater ? "#fff" : "#333", cursor: "pointer", fontWeight: "700", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="7" y="5" width="10" height="10" rx="1"/><path d="M7 15h10v3H7zM5 11v4M19 11v4"/></svg>
                Seater (2+2)
              </button>
              <button
                type="button"
                onClick={() => setNewBusForm({ ...newBusForm, isSleeper: false, isSeater: false, isHybrid: true })}
                style={{ flex: 1, padding: "12px", borderRadius: "8px", border: "1px solid #ccc", background: newBusForm.isHybrid ? "#111827" : "#fff", color: newBusForm.isHybrid ? "#fff" : "#333", cursor: "pointer", fontWeight: "700", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M4 4l5 5M15 15l6 6"/></svg>
                Hybrid Layout
              </button>
            </div>
          </div>

          <div style={{ gridColumn: "span 2", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", padding: "16px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={newBusForm.isAc}
                onChange={(e) => setNewBusForm({ ...newBusForm, isAc: e.target.checked })}
                style={{ width: "auto", height: "auto", margin: 0, padding: 0, minHeight: "unset", cursor: "pointer" }}
              />
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2v20M17 5L7 19M19 17L5 7M2 12h20"/></svg>
                Air Conditioned (A/C)
              </span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={newBusForm.isPrimo}
                onChange={(e) => setNewBusForm({ ...newBusForm, isPrimo: e.target.checked })}
                style={{ width: "auto", height: "auto", margin: 0, padding: 0, minHeight: "unset", cursor: "pointer" }}
              />
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                Jagan Primo Bus (Premium)
              </span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={newBusForm.freeCancellation}
                onChange={(e) => setNewBusForm({ ...newBusForm, freeCancellation: e.target.checked })}
                style={{ width: "auto", height: "auto", margin: 0, padding: 0, minHeight: "unset", cursor: "pointer" }}
              />
              <span>Free Cancellation</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={newBusForm.hasSingleSeats}
                onChange={(e) => setNewBusForm({ ...newBusForm, hasSingleSeats: e.target.checked })}
                style={{ width: "auto", height: "auto", margin: 0, padding: 0, minHeight: "unset", cursor: "pointer" }}
              />
              <span>Has Single Seats Aisle</span>
            </label>
          </div>

          <div style={{ gridColumn: "span 2", display: "flex", gap: "10px", justifyContent: "flex-end", borderTop: "1px solid #e2e8f0", paddingTop: "15px", marginTop: "10px" }}>
            <button
              type="button"
              onClick={() => { setAdminTab("buses"); setEditingBus(null); }}
              style={{ padding: "10px 20px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: "700" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{ padding: "10px 24px", borderRadius: "8px", border: "none", background: "#cf2e2e", color: "#fff", cursor: "pointer", fontWeight: "700" }}
            >
              {editingBus ? "Update Schedule" : "Register Bus"}
            </button>
          </div>
        </form>
          )}
        </div>
      )}

      {adminTab === "bookings" && (
        <div>
          <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Global Passenger Bookings</h3>
          {globalBookings.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
              No passenger bookings found on any route yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                <thead>
                  <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                    <th style={{ padding: "12px" }}>Booking ID</th>
                    <th style={{ padding: "12px" }}>Passenger Name</th>
                    <th style={{ padding: "12px" }}>Route & Date</th>
                    <th style={{ padding: "12px" }}>Bus Details</th>
                    <th style={{ padding: "12px" }}>Seat</th>
                    <th style={{ padding: "12px", textAlign: "center" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {globalBookings.map((b) => (
                    <Fragment key={b.bookingId}>
                      <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={{ padding: "12px", fontWeight: "700", color: "#cf2e2e" }}>
                          {b.bookingId}
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontWeight: "700" }}>{ (b.passengerName && b.passengerName !== "N/A" && b.passengerName.trim() !== "") ? b.passengerName : "NOT AVAILABLE IN DATABASE" }</div>
                          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                            {b.passengerAge !== undefined && b.passengerAge !== null ? `${b.passengerAge} yrs` : "NOT AVAILABLE IN DATABASE"}
                            {" · "}
                            {b.passengerGender || "NOT AVAILABLE IN DATABASE"}
                          </div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div>{b.from} ➔ {b.to}</div>
                          <div style={{ fontSize: "0.75rem", color: "#475569", fontWeight: "700", display: "flex", alignItems: "center", gap: "4px", marginTop: "4px" }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            {b.date} ({b.dep})
                          </div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontWeight: "600" }}>{b.busName}</div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <span style={{ background: b.passengerGender === "female" ? "#fce7f3" : "#dbeafe", color: b.passengerGender === "female" ? "#9d174d" : "#1e40af", fontSize: "0.8rem", padding: "4px 8px", borderRadius: "6px", fontWeight: "700", whiteSpace: "nowrap", display: "inline-block" }}>
                            Seat {b.seat}
                          </span>
                        </td>
                        <td style={{ padding: "12px", textAlign: "center" }}>
                          <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                            <button
                              type="button"
                              onClick={() => setExpandedBookingId(expandedBookingId === b.bookingId ? null : b.bookingId)}
                              style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#475569", padding: "6px 12px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                            >
                              {expandedBookingId === b.bookingId ? "Hide Audit" : "Audit Details"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.bookingId)}
                              style={{ background: "#fee2e2", border: "1px solid #fca5a5", color: "#991b1b", padding: "6px 12px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                            >
                              Cancel Ticket
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedBookingId === b.bookingId && (
                        <tr style={{ background: "#f8fafc" }}>
                          <td colSpan={6} style={{ padding: "16px", borderBottom: "1px solid #cbd5e1" }}>
                            <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "16px", boxShadow: "inset 0 2px 4px rgba(0,0,0,0.02)" }}>
                              <h4 style={{ margin: "0 0 12px 0", color: "#0f172a", fontSize: "0.9rem", fontWeight: "700", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
                                🔍 Full database record audit for Booking: {b.bookingId}
                              </h4>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "10px 20px", color: "#334155", textAlign: "left" }}>
                                <div><strong>Booking ID:</strong> {b.bookingId || b.id || "Not Available"}</div>
                                <div><strong>User ID:</strong> {b.userId !== undefined && b.userId !== null ? b.userId : "Not Available"}</div>
                                <div><strong>Passenger Name:</strong> {b.passengerName || "Not Available"}</div>
                                <div><strong>Gender:</strong> {b.gender || "Not Available"}</div>
                                <div><strong>Age:</strong> {b.age !== undefined && b.age !== null ? b.age : "Not Available"}</div>
                                <div><strong>Email:</strong> {b.email || "Not Available"}</div>
                                <div><strong>Phone Number:</strong> {b.phoneNumber || b.phone || "Not Available"}</div>
                                <div><strong>Seat Number:</strong> {b.seatNumber || b.seat || "Not Available"}</div>
                                <div><strong>Boarding Point:</strong> {b.boardingPoint || "Not Available"}</div>
                                <div><strong>Dropping Point:</strong> {b.droppingPoint || "Not Available"}</div>
                                <div><strong>From City:</strong> {b.fromCity || b.from || "Not Available"}</div>
                                <div><strong>To City:</strong> {b.toCity || b.to || "Not Available"}</div>
                                <div><strong>Fare:</strong> {b.fare !== undefined && b.fare !== null ? `₹${b.fare}` : "Not Available"}</div>
                                <div><strong>Journey Date:</strong> {b.journeyDate || b.date || "Not Available"}</div>
                                <div><strong>Bus ID:</strong> {b.busId !== undefined && b.busId !== null ? b.busId : "Not Available"}</div>
                                <div><strong>Offer Name:</strong> {b.offerName || "No Offer Applied"}</div>
                                <div><strong>Offer Amount:</strong> {b.offerAmount !== undefined && b.offerAmount !== null ? `₹${b.offerAmount}` : "No Offer Applied"}</div>
                                <div><strong>Total Savings:</strong> {b.totalSavings !== undefined && b.totalSavings !== null ? `₹${b.totalSavings}` : "No Offer Applied"}</div>
                                <div><strong>Status:</strong> {b.status || "Not Available"}</div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {(() => {
                const totalEntries = buses.length;
                const totalPages = Math.max(1, Math.ceil(totalEntries / busRowsPerPage));
                const safePage = Math.min(busPage, totalPages);
                const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * busRowsPerPage + 1;
                const endEntry = Math.min(safePage * busRowsPerPage, totalEntries);
                const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
                return (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", borderTop: "1px solid #e2e8f0", background: "#ffffff", flexWrap: "wrap", gap: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                      <span>
                        Showing <strong style={{ color: "#1e293b" }}>{startEntry}</strong> to <strong style={{ color: "#1e293b" }}>{endEntry}</strong> of <strong style={{ color: "#1e293b" }}>{totalEntries}</strong> entries
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span>Rows per page:</span>
                        <select
                          value={busRowsPerPage}
                          onChange={(e) => { setBusRowsPerPage(Number(e.target.value)); setBusPage(1); }}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#1e293b", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer" }}
                        >
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setBusPage(1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        «
                      </button>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setBusPage(safePage - 1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage <= 1 ? "#cbd5e1" : "#475569", cursor: safePage <= 1 ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        ‹
                      </button>
                      {pageNumbers.map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setBusPage(num)}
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
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setBusPage(safePage + 1)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setBusPage(totalPages)}
                        style={{ minWidth: "30px", height: "30px", padding: "0 6px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", color: safePage >= totalPages ? "#cbd5e1" : "#475569", cursor: safePage >= totalPages ? "not-allowed" : "pointer", fontWeight: "600" }}
                      >
                        »
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}
      
      {adminTab === "faq-feedback" && (() => {
        const feedbacks = JSON.parse(localStorage.getItem("jt_faq_feedback") || "[]");
        return (
          <div>
            <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Passenger FAQ Feedback ({JSON.parse(localStorage.getItem("jt_faq_feedback") || "[]").length})</h3>
            {feedbacks.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
                No passenger feedback found for help articles yet.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                      <th style={{ padding: "12px" }}>Passenger Details</th>
                      <th style={{ padding: "12px" }}>FAQ Category</th>
                      <th style={{ padding: "12px" }}>Question / Answer</th>
                      <th style={{ padding: "12px", textAlign: "center" }}>Feedback</th>
                      <th style={{ padding: "12px" }}>Submitted At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feedbacks.map((fb) => (
                      <tr key={fb.feedbackId} style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontWeight: "700", color: "#1e293b" }}>{fb.passengerName}</div>
                          <div style={{ fontSize: "0.78rem", color: "#475569" }}>Mob: {fb.passengerMobile}</div>
                          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{fb.passengerEmail}</div>
                        </td>
                        <td style={{ padding: "12px", textTransform: "capitalize", fontWeight: "600", color: "#475569" }}>
                          {fb.faqCategory}
                        </td>
                        <td style={{ padding: "12px", maxWidth: "300px" }}>
                          <div style={{ fontWeight: "600", color: "#1e293b", marginBottom: "4px" }}>Q: {fb.question}</div>
                          <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                            A: {fb.answer}
                          </div>
                        </td>
                        <td style={{ padding: "12px", textAlign: "center" }}>
                          {fb.feedback === "liked" ? (
                            <span style={{ background: "#e6f4ea", color: "#137333", fontSize: "0.78rem", padding: "4px 10px", borderRadius: "20px", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              👍🏻 Yes
                            </span>
                          ) : (
                            <span style={{ background: "#fce8e6", color: "#c5221f", fontSize: "0.78rem", padding: "4px 10px", borderRadius: "20px", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              👎🏻 No
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                          {fb.timestamp}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderTablePagination("driver-schedules", assignments.length)}
              </div>
            )}
          </div>
        );
      })()}

      {adminTab === "cancellations" && (() => {
        const cancellations = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]") || [];
        return (
          <div>
            {/* Cancelled Trips Summary Table */}
            <div style={{ marginBottom: "35px" }}>
              <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Cancelled Bus Trips & Refund Summary</h3>
              {(!cancelledTrips || cancelledTrips.length === 0) ? (
                <div style={{ textAlign: "center", padding: "30px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
                  No cancelled trips recorded.
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                    <thead>
                      <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                        <th style={{ padding: "12px" }}>Bus Name</th>
                        <th style={{ padding: "12px" }}>Journey Date</th>
                        <th style={{ padding: "12px" }}>Cancellation Reason</th>
                        <th style={{ padding: "12px" }}>Total Money Refunded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cancelledTrips.map((trip) => (
                        <tr key={trip.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ padding: "12px", fontWeight: "700", color: "#cf2e2e" }}>
                            {trip.busName}
                          </td>
                          <td style={{ padding: "12px", fontWeight: "600" }}>
                            {trip.journeyDate}
                          </td>
                          <td style={{ padding: "12px", color: "#475569" }}>
                            {trip.reason}
                          </td>
                          <td style={{ padding: "12px", fontWeight: "800", color: "#10b981" }}>
                            ₹{trip.totalRefundedAmount.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Cancelled Tickets & Refunds</h3>
            {(!cancellations || cancellations.length === 0) ? (
              <div style={{ textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
                No cancelled bookings logged yet.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                      <th style={{ padding: "12px" }}>Booking ID</th>
                      <th style={{ padding: "12px" }}>Passenger Details</th>
                      <th style={{ padding: "12px" }}>Route & Date</th>
                      <th style={{ padding: "12px" }}>Cancellation Reason</th>
                      <th style={{ padding: "12px" }}>Fare Details</th>
                      <th style={{ padding: "12px", textAlign: "center" }}>Refund Status</th>
                      <th style={{ padding: "12px" }}>Cancelled At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...(cancellations || [])].reverse().map((cx) => (
                      <tr key={cx.cancellationId} style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={{ padding: "12px", fontWeight: "700", color: "#cf2e2e" }}>
                          {cx.bookingId}
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontWeight: "700", color: "#1e293b" }}>{cx.passengerName}</div>
                          <div style={{ fontSize: "0.78rem", color: "#64748b" }}>Seat: {cx.seatNo}</div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div>{cx.route}</div>
                          <div style={{ fontSize: "0.78rem", color: "#475569", fontWeight: "600", marginTop: "4px" }}>Journey Date: {cx.date}</div>
                        </td>
                        <td style={{ padding: "12px", color: "#475569", fontWeight: "500" }}>
                          {cx.reason}
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Paid: ₹{cx.farePaid}</div>
                          <div style={{ fontSize: "0.8rem", color: "#ef4444" }}>Fee: ₹{cx.cancellationFee}</div>
                          <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#10b981", marginTop: "2px" }}>Refund: ₹{cx.refundAmount}</div>
                        </td>
                        <td style={{ padding: "12px", textAlign: "center" }}>
                          {(() => {
                            const isInitiated = cx.refundStatus === "Refund Initiated Successfully" || 
                              cx.reason === "Operator Cancelled - Passenger chose refund" || 
                              cx.reason === "Passenger Cancelled" || 
                              cx.reason === "Cancelled by Admin";
                            
                            return isInitiated ? (
                              <span style={{ background: "#ecfdf5", color: "#047857", fontSize: "0.75rem", padding: "4px 8px", borderRadius: "6px", fontWeight: "800", textTransform: "uppercase", display: "inline-block", whiteSpace: "nowrap" }}>
                                Refund Initiated Successfully
                              </span>
                            ) : (
                              <span style={{ background: "#fef3c7", color: "#d97706", fontSize: "0.75rem", padding: "4px 8px", borderRadius: "6px", fontWeight: "800", textTransform: "uppercase" }}>
                                Processing
                              </span>
                            );
                          })()}
                        </td>
                        <td style={{ padding: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                          {cx.timestamp}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderTablePagination("driver-schedules", assignments.length)}
              </div>
            )}
          </div>
        );
      })()}

      {adminTab === "reviews" && (() => {
        const reviews = getMergedReviews(globalBookings).reverse();

        return (
          <div>
            <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Passenger Journey Reviews</h3>
            {reviews.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
                No passenger reviews submitted yet.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9", borderBottom: "2px solid #cbd5e1" }}>
                      <th style={{ padding: "12px" }}>Booking ID</th>
                      <th style={{ padding: "12px" }}>Passenger Details</th>
                      <th style={{ padding: "12px" }}>Route & Bus</th>
                      <th style={{ padding: "12px" }}>Rating</th>
                      <th style={{ padding: "12px" }}>Comment / Feedback</th>
                      <th style={{ padding: "12px" }}>Submitted At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reviews.map((rev) => (
                      <tr key={rev.bookingId} style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={{ padding: "12px", fontWeight: "700", color: "#cf2e2e" }}>
                          {rev.bookingId}
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ fontWeight: "700", color: "#1e293b" }}>{rev.passengerName}</div>
                          <div style={{ fontSize: "0.78rem", color: "#64748b" }}>Mob: {rev.passengerMobile}</div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div>{rev.from} ➔ {rev.to}</div>
                          <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: "600", marginTop: "2px" }}>{rev.busName}</div>
                        </td>
                        <td style={{ padding: "7px 8px" }}>
                          <div style={{ display: "flex", gap: "2px", color: "#fbbf24", fontSize: "1.1rem" }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <span key={star} style={{ color: star <= rev.rating ? "#fbbf24" : "#cbd5e1" }}>★</span>
                            ))}
                          </div>
                          <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: "700" }}>{rev.rating} / 5 Stars</span>
                        </td>
                        <td style={{ padding: "12px", maxWidth: "250px", wordBreak: "break-word" }}>
                          {rev.comment ? (
                            <span style={{ fontStyle: "italic", color: "#334155" }}>"{rev.comment}"</span>
                          ) : (
                            <span style={{ color: "#94a3b8", fontSize: "0.8rem" }}>No comments provided</span>
                          )}
                        </td>
                        <td style={{ padding: "12px", fontSize: "0.8rem", color: "#64748b" }}>
                          {rev.timestamp || rev.date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderTablePagination("driver-schedules", assignments.length)}
              </div>
            )}
          </div>
        );
      })()}

      {adminTab === "lookup" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px", textAlign: "left" }}>
          <div>
            <h3 style={{ margin: "0 0 5px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155", fontFamily: "'Montserrat', sans-serif" }}>Passenger Profile Lookup</h3>
            <p style={{ margin: 0, color: "#64748b", fontSize: "0.85rem", fontWeight: "600" }}>Search and view complete passenger details, trips, payments, and refunds.</p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: "16px", alignItems: "end", background: "#f8fafc", padding: "24px", borderRadius: "16px", border: "1.5px solid #e2e8f0" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: "800", color: "#475569" }}>Search by Email</label>
              <input
                type="email"
                placeholder="e.g. priya@gmail.com"
                value={searchEmail}
                onChange={(e) => {
                  setSearchEmail(e.target.value);
                  setSearchPhone("");
                  setSearchBookingId("");
                }}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", borderRadius: "8px", border: "1.5px solid #cbd5e1", fontSize: "0.88rem" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: "800", color: "#475569" }}>Search by Phone Number</label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={searchPhone}
                onChange={(e) => {
                  setSearchPhone(e.target.value);
                  setSearchEmail("");
                  setSearchBookingId("");
                }}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", borderRadius: "8px", border: "1.5px solid #cbd5e1", fontSize: "0.88rem" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "0.82rem", fontWeight: "800", color: "#475569" }}>Search by Booking ID</label>
              <input
                type="text"
                placeholder="e.g. JT10045"
                value={searchBookingId}
                onChange={(e) => {
                  setSearchBookingId(e.target.value);
                  setSearchEmail("");
                  setSearchPhone("");
                }}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", borderRadius: "8px", border: "1.5px solid #cbd5e1", fontSize: "0.88rem" }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                const type = searchEmail.trim() ? "email" : searchPhone.trim() ? "phone" : "bookingId";
                handlePassengerLookup(null, type);
              }}
              style={{ padding: "10px 24px", height: "42px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer", fontSize: "0.88rem", whiteSpace: "nowrap" }}
            >
              Search
            </button>
          </div>

          {lookupResult ? (
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 2fr", gap: "24px", marginTop: "12px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "24px", boxShadow: "0 4px 20px rgba(0,0,0,0.02)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
                    <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "#fee2e2", color: "#cf2e2e", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", fontWeight: "900", border: "1.5px solid #fca5a5" }}>
                      {lookupResult.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>{lookupResult.name}</h4>
                      <span style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: "600" }}>Passenger Account</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "14px", borderTop: "1px solid #f1f5f9", paddingTop: "16px" }}>
                    <div>
                      <span style={{ display: "block", fontSize: "0.72rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase" }}>Email Address</span>
                      <span style={{ fontSize: "0.9rem", fontWeight: "700", color: "#334155" }}>{lookupResult.email}</span>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: "0.72rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase" }}>Phone Number</span>
                      <span style={{ fontSize: "0.9rem", fontWeight: "700", color: "#334155" }}>{lookupResult.phone}</span>
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: "0.72rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase" }}>Account Created</span>
                      <span style={{ fontSize: "0.9rem", fontWeight: "700", color: "#334155" }}>{lookupResult.createdDate}</span>
                    </div>
                  </div>
                </div>

                <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", textAlign: "center" }}>
                  <div style={{ background: "#f8fafc", padding: "12px 6px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                    <span style={{ display: "block", fontSize: "1.45rem", fontWeight: "900", color: "#1e293b" }}>{lookupResult.totalBookings}</span>
                    <span style={{ fontSize: "0.68rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Total Bookings</span>
                  </div>
                  <div style={{ background: "#ecfdf5", padding: "12px 6px", borderRadius: "12px", border: "1px solid #a7f3d0" }}>
                    <span style={{ display: "block", fontSize: "1.45rem", fontWeight: "900", color: "#059669" }}>{lookupResult.completedTrips}</span>
                    <span style={{ fontSize: "0.68rem", fontWeight: "700", color: "#047857", textTransform: "uppercase" }}>Completed</span>
                  </div>
                  <div style={{ background: "#fef2f2", padding: "12px 6px", borderRadius: "12px", border: "1px solid #fca5a5" }}>
                    <span style={{ display: "block", fontSize: "1.45rem", fontWeight: "900", color: "#ef4444" }}>{lookupResult.cancelledTrips}</span>
                    <span style={{ fontSize: "0.68rem", fontWeight: "700", color: "#b91c1c", textTransform: "uppercase" }}>Cancelled</span>
                  </div>
                </div>

                {/* Quick Actions */}
                <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
                  <h4 style={{ margin: "0 0 4px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Quick Actions</h4>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <button
                      type="button"
                      onClick={() => {
                        const allChats = getChatsFromStorage();
                        if (!allChats[lookupResult.phone]) {
                          saveChatToStorage(lookupResult.phone, [{
                            id: `welcome-${Date.now()}`,
                            text: "Hello! How can we assist you today?",
                            sender: "admin",
                            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                            adminConnected: true
                          }]);
                        }
                        setSelectedChatUser(lookupResult.phone);
                        setAdminTab("support");
                      }}
                      style={{ padding: "10px 8px", background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "10px", color: "#334155", fontWeight: "700", fontSize: "0.8rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", transition: "all 0.2s" }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0 }}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      Support Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab("bookings")}
                      style={{ padding: "10px 8px", background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "10px", color: "#334155", fontWeight: "700", fontSize: "0.8rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", transition: "all 0.2s" }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0 }}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      Latest Booking
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab("cancellations")}
                      style={{ padding: "10px 8px", background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "10px", color: "#334155", fontWeight: "700", fontSize: "0.8rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", transition: "all 0.2s" }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0 }}><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                      Refund Details
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNotificationForm(prev => !prev)}
                      style={{ padding: "10px 8px", background: showNotificationForm ? "#fee2e2" : "#f8fafc", border: showNotificationForm ? "1.5px solid #fca5a5" : "1.5px solid #cbd5e1", borderRadius: "10px", color: showNotificationForm ? "#b91c1c" : "#334155", fontWeight: "700", fontSize: "0.8rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", transition: "all 0.2s" }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ flexShrink: 0 }}><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                      Send Notification
                    </button>
                  </div>

                  {showNotificationForm && (
                    <div style={{ marginTop: "10px", borderTop: "1px solid #f1f5f9", paddingTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <label style={{ fontSize: "0.78rem", fontWeight: "800", color: "#475569" }}>Send Custom Notification</label>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <input
                          type="text"
                          placeholder="Type notification text..."
                          value={notificationText}
                          onChange={(e) => setNotificationText(e.target.value)}
                          style={{ flex: 1, padding: "8px 12px", borderRadius: "8px", border: "1.5px solid #cbd5e1", fontSize: "0.82rem" }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!notificationText.trim()) {
                              showAlert("Please enter notification text.");
                              return;
                            }
                            const notifKey = `jt_passenger_notifications_${lookupResult.phone}`;
                            const existing = JSON.parse(localStorage.getItem(notifKey) || "[]");
                            const newNotif = {
                              id: `notif-${Date.now()}`,
                              title: "🔔 Message from Admin",
                              body: notificationText.trim(),
                              timestamp: new Date().toLocaleString(),
                              unread: true
                            };
                            localStorage.setItem(notifKey, JSON.stringify([newNotif, ...existing]));
                            setNotificationText("");
                            setShowNotificationForm(false);
                            showAlert(`Notification sent successfully to ${lookupResult.name}!`);
                          }}
                          style={{ padding: "8px 14px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontWeight: "700", fontSize: "0.8rem", cursor: "pointer" }}
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Reviews Given */}
                <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px" }}>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Reviews Given</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "250px", overflowY: "auto" }}>
                    {(!lookupResult.reviews || lookupResult.reviews.length === 0) ? (
                      <div style={{ color: "#94a3b8", fontSize: "0.8rem", textAlign: "center", padding: "15px", background: "#f8fafc", borderRadius: "10px" }}>
                        No reviews submitted by this passenger.
                      </div>
                    ) : (
                      lookupResult.reviews.map((rev, idx) => (
                        <div key={idx} style={{ padding: "12px", background: "#f8fafc", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "4px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontWeight: "800", fontSize: "0.78rem", color: "#cf2e2e" }}>{rev.bookingId}</span>
                            <span style={{ fontSize: "0.72rem", color: "#64748b" }}>{rev.timestamp || rev.date}</span>
                          </div>
                          <div style={{ display: "flex", gap: "2px", color: "#fbbf24", fontSize: "0.9rem" }}>
                            {Array.from({ length: 5 }).map((_, i) => (
                              <span key={i} style={{ color: i < rev.rating ? "#fbbf24" : "#cbd5e1" }}>★</span>
                            ))}
                          </div>
                          {rev.comment ? (
                            <p style={{ margin: "4px 0 0 0", fontStyle: "italic", fontSize: "0.82rem", color: "#334155" }}>
                              "{rev.comment}"
                            </p>
                          ) : (
                            <p style={{ margin: "4px 0 0 0", fontSize: "0.78rem", color: "#94a3b8" }}>
                              No comments provided.
                            </p>
                          )}
                          <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: "600", marginTop: "2px" }}>
                            {rev.from} ➔ {rev.to} ({rev.busName})
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "24px", boxShadow: "0 4px 20px rgba(0,0,0,0.02)" }}>
                  <h4 style={{ margin: "0 0 16px 0", fontSize: "1.05rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Current Journey</h4>
                  {lookupResult.currentBooking ? (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", background: "#f8fafc", padding: "16px 20px", borderRadius: "14px", border: "1px solid #e2e8f0" }}>
                      <div>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: "700" }}>Booking ID</span>
                        <span style={{ fontSize: "0.92rem", fontWeight: "800", color: "#cf2e2e" }}>{lookupResult.currentBooking.bookingId}</span>
                      </div>
                      <div>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: "700" }}>Bus Service</span>
                        <span style={{ fontSize: "0.92rem", fontWeight: "800", color: "#334155" }}>{lookupResult.currentBooking.busName}</span>
                      </div>
                      <div>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: "700" }}>Route</span>
                        <span style={{ fontSize: "0.92rem", fontWeight: "800", color: "#334155" }}>{lookupResult.currentBooking.from} → {lookupResult.currentBooking.to}</span>
                      </div>
                      <div>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: "700" }}>Journey Date & Seat</span>
                        <span style={{ fontSize: "0.92rem", fontWeight: "800", color: "#334155" }}>{lookupResult.currentBooking.date} · Seat {lookupResult.currentBooking.seat}</span>
                      </div>
                      <div style={{ gridColumn: "span 2" }}>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: "700" }}>Status</span>
                        <span style={{ background: "#ecfdf5", color: "#047857", fontSize: "0.75rem", padding: "4px 8px", borderRadius: "4px", fontWeight: "800", textTransform: "uppercase" }}>
                          {lookupResult.currentBooking.status || "Confirmed"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: "20px", textAlign: "center", background: "#f8fafc", borderRadius: "12px", color: "#64748b", fontSize: "0.85rem" }}>
                      No active upcoming journeys found.
                    </div>
                  )}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "20px" }}>
                  <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px" }}>
                    <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Booking History</h4>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "180px", overflowY: "auto" }}>
                      {lookupResult.bookingsList.length === 0 ? (
                        <div style={{ color: "#94a3b8", fontSize: "0.8rem", textAlign: "center", padding: "10px" }}>No past bookings.</div>
                      ) : (
                        lookupResult.bookingsList.map((bk, idx) => (
                          <div key={idx} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", fontSize: "0.85rem", border: "1px solid #e2e8f0" }}>
                            <span style={{ fontWeight: "700", color: "#334155" }}>{bk.bookingId}</span>
                            <span style={{ 
                              fontWeight: "800", 
                              fontSize: "0.75rem",
                              color: bk.status === "Cancelled" ? "#ef4444" : bk.status === "Completed" ? "#059669" : "#3b82f6" 
                            }}>
                              {bk.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Payment Information</h4>
                      {lookupResult.payment ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.8rem", textAlign: "left" }}>
                          <div>
                            <span style={{ color: "#94a3b8" }}>Amount Paid: </span>
                            <span style={{ fontWeight: "750", color: "#334155" }}>₹{lookupResult.payment.amount}</span>
                          </div>
                          <div>
                            <span style={{ color: "#94a3b8" }}>Payment Method: </span>
                            <span style={{ fontWeight: "750", color: "#334155" }}>{lookupResult.payment.method}</span>
                          </div>
                          <div>
                            <span style={{ color: "#94a3b8" }}>Transaction ID: </span>
                            <span style={{ fontWeight: "750", color: "#334155" }}>{lookupResult.payment.transactionId}</span>
                          </div>
                        </div>
                      ) : (
                        <div style={{ color: "#94a3b8", fontSize: "0.8rem", textAlign: "center", padding: "10px" }}>No payment history.</div>
                      )}
                    </div>
                    {lookupResult.payment && (
                      <div style={{ background: "#ecfdf5", color: "#047857", fontWeight: "800", fontSize: "0.75rem", padding: "6px 8px", borderRadius: "6px", textAlign: "center", marginTop: "8px", border: "1px solid #a7f3d0" }}>
                        Payment Status: Success
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                  <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px" }}>
                    <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Refund Information</h4>
                    <span style={{ display: "block", fontSize: "0.78rem", color: "#64748b", fontWeight: "600", marginBottom: "10px" }}>Refund Requests: {lookupResult.refunds.length}</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "140px", overflowY: "auto" }}>
                      {lookupResult.refunds.length === 0 ? (
                        <div style={{ color: "#94a3b8", fontSize: "0.8rem", textAlign: "center", padding: "10px" }}>No refunds registered.</div>
                      ) : (
                        lookupResult.refunds.map((ref) => (
                          <div key={ref.id} style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", fontSize: "0.82rem", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                              <span style={{ fontWeight: "700", color: "#334155" }}>Refund #{ref.id}</span>
                              <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b" }}>Amount: ₹{ref.amount}</span>
                            </div>
                            <span style={{ 
                              background: ref.status.toLowerCase().includes("process") ? "#fffbeb" : "#ecfdf5", 
                              color: ref.status.toLowerCase().includes("process") ? "#b45309" : "#047857",
                              fontSize: "0.68rem",
                              fontWeight: "800",
                              padding: "2px 6px",
                              borderRadius: "4px"
                            }}>
                              {ref.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px" }}>
                    <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Support History</h4>
                    <span style={{ display: "block", fontSize: "0.78rem", color: "#64748b", fontWeight: "600", marginBottom: "10px" }}>Support Tickets</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "140px", overflowY: "auto" }}>
                      {lookupResult.supportTickets.map((t) => (
                        <div key={t.id} style={{ display: "flex", gap: "6px", alignItems: "center", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", fontSize: "0.82rem", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontWeight: "700", color: "#cf2e2e" }}>#{t.id}</span>
                          <span style={{ color: "#334155", fontWeight: "600" }}>{t.topic}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: "center", padding: "80px 20px", background: "#f8fafc", borderRadius: "20px", border: "1.5px dashed #cbd5e1" }}>
              <div style={{ color: "#cbd5e1", display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                  <circle cx="9" cy="7" r="4"/>
                  <path d="M23 21l-5.2-5.2"/>
                  <circle cx="16.5" cy="11.5" r="4.5"/>
                </svg>
              </div>
              <h4 style={{ margin: "0 0 8px 0", color: "#475569", fontWeight: "700" }}>No profile details loaded</h4>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#94a3b8" }}>Search by email, phone number, or booking ID above to load a passenger profile.</p>
            </div>
          )}
        </div>
      )}

      {adminTab === "performance" && (() => {
        const allBookings = getAllBookings() || [];
        const cancellationsList = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]") || [];

        // Fallback helper to find bus name based on route and price paid
        const getFallbackBusName = (item) => {
          if (item.busName && item.busName !== "Unknown Bus") return item.busName;
          
          const route = (item.route || `${item.from || ""} → ${item.to || ""}`).toLowerCase();
          const fare = Number(item.price || item.farePaid) || 0;
          
          if (route.includes("chennai") && route.includes("bangalore")) {
            if (fare >= 1000) return "Jagan Multi-Axle AC Sleeper (2+1)";
            if (fare >= 700) return "Jagan Scania AC Seater (2+2)";
            return "Jagan Non-AC Sleeper (2+1)";
          }
          if (route.includes("bangalore") && route.includes("chennai")) {
            return "Jagan Volvo Sleeper A/C";
          }
          if (route.includes("coimbatore")) {
            if (route.includes("chennai") && fare >= 1200) return "Jagan AC Sleeper";
            return "Jagan Luxury Sleeper";
          }
          if (route.includes("madurai")) {
            return "Jagan Sleeper Classic";
          }
          
          return "Jagan Multi-Axle AC Sleeper (2+1)"; // Default fallback
        };

        // 1. Bus stats
        const busStats = {};
        const allBuses = buses;
        allBuses.forEach(bus => {
          busStats[bus.name] = { name: bus.name, active: 0, cancelled: 0, revenue: 0 };
        });

        allBookings.forEach(b => {
          const name = getFallbackBusName(b);
          if (!busStats[name]) {
            busStats[name] = { name, active: 0, cancelled: 0, revenue: 0 };
          }
          if (b.status === "AdminCancelled" || b.status === "Cancelled") {
            busStats[name].cancelled += 1;
          } else {
            busStats[name].active += 1;
            busStats[name].revenue += (Number(b.price) || 0);
          }
        });

        cancellationsList.forEach(c => {
          const name = getFallbackBusName(c);
          if (!busStats[name]) {
            busStats[name] = { name, active: 0, cancelled: 0, revenue: 0 };
          }
          busStats[name].cancelled += 1;
        });

        const filteredBusStats = Object.values(busStats).filter(s => s.name !== "Unknown Bus");
        const { page: perfPage, rowsPerPage: perfRowsPerPage } = getTablePageState("bus-performance");
        const paginatedBusStats = filteredBusStats.slice((perfPage - 1) * perfRowsPerPage, perfPage * perfRowsPerPage);

        let mostBookedBus = "N/A";
        let maxBookings = 0;
        let mostCancelledBus = "N/A";
        let maxCancellations = 0;

        filteredBusStats.forEach(s => {
          if (s.active > maxBookings) {
            maxBookings = s.active;
            mostBookedBus = s.name;
          }
          if (s.cancelled > maxCancellations) {
            maxCancellations = s.cancelled;
            mostCancelledBus = s.name;
          }
        });

        // 2. Route stats
        const routeStats = {};
        allBookings.forEach(b => {
          if (b.status !== "AdminCancelled" && b.status !== "Cancelled") {
            const route = `${b.from} → ${b.to}`;
            if (!routeStats[route]) {
              routeStats[route] = { route, bookings: 0, revenue: 0 };
            }
            routeStats[route].bookings += 1;
            routeStats[route].revenue += (Number(b.fare || b.price || b.totalAmount) || 0);
          }
        });

        let highestRevenueRoute = "N/A";
        let maxRouteRevenue = 0;
        Object.values(routeStats).forEach(r => {
          if (r.revenue > maxRouteRevenue) {
            maxRouteRevenue = r.revenue;
            highestRevenueRoute = r.route;
          }
        });

        // 3. Traveler stats
        const travelerStats = {};
        allBookings.forEach(b => {
          if (b.status !== "AdminCancelled" && b.status !== "Cancelled") {
            const mobile = b.registeredMobile || b.mobile || "N/A";
            const name = b.passengerName || "Passenger";
            const key = `${mobile}-${name}`;
            if (!travelerStats[key]) {
              travelerStats[key] = { name, mobile, bookings: 0, spent: 0 };
            }
            travelerStats[key].bookings += 1;
            travelerStats[key].spent += (Number(b.fare || b.price || b.totalAmount) || 0);
          }
        });

        const sortedTravelers = Object.values(travelerStats).sort((a, b) => b.bookings - a.bookings);
        const topTraveler = sortedTravelers[0] || null;

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px", textAlign: "left" }}>
            <div>
              <h3 style={{ margin: "0 0 4px 0", fontSize: "1.3rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Bus Performance & Analytics</h3>
              <p style={{ margin: 0, color: "#64748b", fontSize: "0.85rem", fontWeight: "600" }}>Track fleet performance, popular routes, and top customers</p>
            </div>

            {/* Performance Cards Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "20px" }}>
              
              {/* Card 1: Most Booked Bus */}
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)", color: "#fff", padding: "22px 24px" }}>
                <span style={{ display: "block", color: "#dbeafe", fontSize: "0.75rem", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Most Booked Bus</span>
                <span style={{ display: "block", color: "#ffffff", fontSize: "1.15rem", fontWeight: "900", wordBreak: "break-word" }}>{mostBookedBus}</span>
                <span style={{ display: "block", color: "#bfdbfe", fontSize: "0.8rem", fontWeight: "700", marginTop: "6px" }}>{maxBookings} Active Bookings</span>
              </div>

              {/* Card 2: Most Cancelled Bus */}
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)", color: "#fff", padding: "22px 24px" }}>
                <span style={{ display: "block", color: "#fee2e2", fontSize: "0.75rem", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Most Cancelled Bus</span>
                <span style={{ display: "block", color: "#ffffff", fontSize: "1.15rem", fontWeight: "900", wordBreak: "break-word" }}>{mostCancelledBus}</span>
                <span style={{ display: "block", color: "#fecaca", fontSize: "0.8rem", fontWeight: "700", marginTop: "6px" }}>{maxCancellations} Cancellations</span>
              </div>

              {/* Card 3: Highest Revenue Route */}
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #059669 0%, #065f46 100%)", color: "#fff", padding: "22px 24px" }}>
                <span style={{ display: "block", color: "#d1fae5", fontSize: "0.75rem", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Highest Revenue Route</span>
                <span style={{ display: "block", color: "#ffffff", fontSize: "1.15rem", fontWeight: "900", wordBreak: "break-word" }}>{highestRevenueRoute}</span>
                <span style={{ display: "block", color: "#a7f3d0", fontSize: "0.8rem", fontWeight: "700", marginTop: "6px" }}>₹{maxRouteRevenue.toLocaleString()} Revenue</span>
              </div>

              {/* Card 4: Top Traveler */}
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)", color: "#fff", padding: "22px 24px" }}>
                <span style={{ display: "block", color: "#ede9fe", fontSize: "0.75rem", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: "8px" }}>Top Traveler</span>
                <span style={{ display: "block", color: "#ffffff", fontSize: "1.15rem", fontWeight: "900", wordBreak: "break-word" }}>{topTraveler ? topTraveler.name : "N/A"}</span>
                <span style={{ display: "block", color: "#ddd6fe", fontSize: "0.8rem", fontWeight: "700", marginTop: "6px" }}>
                  {topTraveler ? `${topTraveler.bookings} Bookings (₹${topTraveler.spent.toLocaleString()})` : "0 Bookings"}
                </span>
              </div>

            </div>

            {/* Route Revenue & Top 5 Customers Horizontal Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
              
              {/* Route Performance */}
              <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
                <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Route Revenue</h4>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", textAlign: "left" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0" }}>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Route</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Bookings</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "right" }}>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.values(routeStats).map((route, idx) => (
                        <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "10px", fontWeight: "600", color: "#1e293b" }}>{route.route}</td>
                          <td style={{ padding: "10px", textAlign: "center", fontWeight: "700", color: "#2563eb" }}>{route.bookings}</td>
                          <td style={{ padding: "10px", textAlign: "right", color: "#475569", fontWeight: "700" }}>₹{route.revenue.toLocaleString()}</td>
                        </tr>
                      ))}
                      {Object.keys(routeStats).length === 0 && (
                        <tr>
                          <td colSpan="3" style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>No active route data available.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top Travelers */}
              <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
                <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Top 5 Customers</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {sortedTravelers.slice(0, 5).map((traveler, idx) => (
                    <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 16px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                      <div>
                        <span style={{ display: "block", fontSize: "0.85rem", fontWeight: "700", color: "#1e293b" }}>{traveler.name}</span>
                        <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", fontWeight: "500" }}>Mobile: {traveler.mobile}</span>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <span style={{ display: "block", fontSize: "0.85rem", fontWeight: "800", color: "#7c3aed" }}>{traveler.bookings} bookings</span>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#475569", fontWeight: "600" }}>Spent: ₹{traveler.spent.toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                  {sortedTravelers.length === 0 && (
                    <span style={{ padding: "10px", textAlign: "center", color: "#64748b", fontSize: "0.82rem" }}>No customer data available.</span>
                  )}
                </div>
              </div>

            </div>

            {/* Bus Fleet Performance Table */}
            <div className="jt-insight-card" style={{ padding: "20px" }}>
              <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Fleet Performance Breakdown</h4>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", textAlign: "left" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0" }}>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Bus Name</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Active</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Cancelled</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "right" }}>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedBusStats.map((bus, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px", fontWeight: "600", color: "#1e293b" }}>{bus.name}</td>
                        <td style={{ padding: "10px", textAlign: "center", color: "#059669", fontWeight: "700" }}>{bus.active}</td>
                        <td style={{ padding: "10px", textAlign: "center", color: "#dc2626", fontWeight: "700" }}>{bus.cancelled}</td>
                        <td style={{ padding: "10px", textAlign: "right", color: "#475569", fontWeight: "700" }}>₹{bus.revenue.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderTablePagination("bus-performance", filteredBusStats.length)}
              </div>
            </div>

          </div>
        );
      })()}

      {adminTab === "driver-mgmt" && (() => {
        const totalDriversCount = drivers.length;
        const availableDriversCount = drivers.filter(d => d.status === "Available").length;
        const onDutyDriversCount = drivers.filter(d => d.status === "On Duty").length;
        const leaveDriversCount = drivers.filter(d => d.status === "Leave").length;

        const filteredDriversList = drivers.filter(d => {
          const prefText = (d.preferredRoutes || "").toLowerCase();
          const hubText = (d.homeHub || "").toLowerCase();
          const matchesSearch =
            (d.name || "").toLowerCase().includes(driverSearchQuery.toLowerCase()) ||
            (d.license || "").toLowerCase().includes(driverSearchQuery.toLowerCase()) ||
            (d.driverCode || "").toLowerCase().includes(driverSearchQuery.toLowerCase()) ||
            prefText.includes(driverSearchQuery.toLowerCase()) ||
            hubText.includes(driverSearchQuery.toLowerCase()) ||
            assignments.some(a => Number(a.driverId) === Number(d.id) && (a.busName || "").toLowerCase().includes(driverSearchQuery.toLowerCase()));

          const matchesStatus = driverStatusFilter === "All" || d.status === driverStatusFilter;
          const matchesRoute = driverRouteFilter === "All" ||
            prefText.replace("→", "->").includes(driverRouteFilter.toLowerCase()) ||
            prefText.replace("→", "->").includes(driverRouteFilter.split("->").reverse().map(s => s.trim()).join(" -> ").toLowerCase());
          return matchesSearch && matchesStatus && matchesRoute;
        });

        const rankedAssignableDrivers = routeAvailability && routeAvailability.freeDriversRanked
          ? routeAvailability.freeDriversRanked
          : drivers.filter(d => d.status !== "Leave");

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px", textAlign: "left" }}>
            <div>
              <h3 style={{ margin: "0 0 4px 0", fontSize: "1.3rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Shared Driver & Fleet Operations (PostgreSQL)</h3>
              <p style={{ margin: 0, color: "#64748b", fontSize: "0.85rem", fontWeight: "600" }}>Track which driver is on which route, occupied vs. free counts, and assign new buses by route preference</p>
            </div>

            <div style={{ background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: "0.98rem", fontWeight: "800", color: "#0f172a" }}>Route & Date Availability Checker (Preferred Route First)</h4>
                  <span style={{ fontSize: "0.78rem", color: "#64748b" }}>See occupied vs. free drivers and reserve buses before creating or dispatching extra trips</span>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <select
                    value={availabilityFilter.source}
                    onChange={(e) => setAvailabilityFilter(prev => ({ ...prev, source: e.target.value }))}
                    style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600" }}
                  >
                    {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <span style={{ fontWeight: "800", color: "#64748b" }}>➔</span>
                  <select
                    value={availabilityFilter.destination}
                    onChange={(e) => setAvailabilityFilter(prev => ({ ...prev, destination: e.target.value }))}
                    style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600" }}
                  >
                    {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="date"
                    value={availabilityFilter.date}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAvailabilityFilter(prev => ({ ...prev, date: val }));
                      setAssignForm(prev => ({ ...prev, date: val }));
                    }}
                    style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600" }}
                  />
                </div>
              </div>

              {routeAvailability && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "14px" }}>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #334155" }}>
                    <div style={{ fontSize: "0.7rem", fontWeight: "800", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px" }}>Route Scheduled Buses</div>
                    <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#1e293b", margin: "4px 0 2px 0" }}>{routeAvailability.busesScheduledOnDateCount} buses</div>
                    <div style={{ fontSize: "0.72rem", color: "#475569" }}>{routeAvailability.availableSeatsTotal} / {routeAvailability.scheduledSeatsTotal} seats open</div>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #059669" }}>
                    <div style={{ fontSize: "0.7rem", fontWeight: "800", color: "#059669", textTransform: "uppercase", letterSpacing: "0.5px" }}>Free • Preferred Route</div>
                    <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#064e3b", margin: "4px 0 2px 0" }}>{routeAvailability.driversFreePreferredCount}</div>
                    <div style={{ fontSize: "0.72rem", color: "#047857" }}>Out of {routeAvailability.driversFreeCount} total free drivers</div>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #2563eb" }}>
                    <div style={{ fontSize: "0.7rem", fontWeight: "800", color: "#2563eb", textTransform: "uppercase", letterSpacing: "0.5px" }}>Occupied Drivers ({routeAvailability.date})</div>
                    <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#1e3a8a", margin: "4px 0 2px 0" }}>{routeAvailability.driversOccupiedCount}</div>
                    <div style={{ fontSize: "0.72rem", color: "#1d4ed8" }}>Assigned to active duties</div>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #d97706" }}>
                    <div style={{ fontSize: "0.7rem", fontWeight: "800", color: "#d97706", textTransform: "uppercase", letterSpacing: "0.5px" }}>Reserve Buses Free</div>
                    <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#78350f", margin: "4px 0 2px 0" }}>{routeAvailability.reserveBusesFreeCount}</div>
                    <div style={{ fontSize: "0.72rem", color: "#b45309" }}>Ready for extra trips</div>
                  </div>
                </div>
              )}

              {routeAvailability && routeAvailability.occupiedDrivers && routeAvailability.occupiedDrivers.length > 0 && (
                <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px dashed #cbd5e1", fontSize: "0.78rem", color: "#334155" }}>
                  <strong style={{ color: "#1e3a8a" }}>Currently Occupied on {routeAvailability.date}:</strong>{" "}
                  {routeAvailability.occupiedDrivers.map((od, i) => (
                    <span key={od.id}>
                      {i > 0 ? " · " : ""}
                      <strong>{od.name}</strong> ({od.assignedRoute}, {od.departureTime}-{od.arrivalTime})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "18px" }}>
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #334155 0%, #0f172a 100%)", color: "#fff", padding: "18px 20px" }}>
                <span style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#cbd5e1", textTransform: "uppercase", letterSpacing: "0.5px" }}>Total Drivers</span>
                <span style={{ display: "block", fontSize: "1.8rem", fontWeight: "900", color: "#ffffff", marginTop: "6px" }}>{totalDriversCount}</span>
              </div>
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #059669 0%, #065f46 100%)", color: "#fff", padding: "18px 20px" }}>
                <span style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#d1fae5", textTransform: "uppercase", letterSpacing: "0.5px" }}>Available Drivers</span>
                <span style={{ display: "block", fontSize: "1.8rem", fontWeight: "900", color: "#ffffff", marginTop: "6px" }}>{availableDriversCount}</span>
              </div>
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)", color: "#fff", padding: "18px 20px" }}>
                <span style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#dbeafe", textTransform: "uppercase", letterSpacing: "0.5px" }}>Drivers On Duty</span>
                <span style={{ display: "block", fontSize: "1.8rem", fontWeight: "900", color: "#ffffff", marginTop: "6px" }}>{onDutyDriversCount}</span>
              </div>
              <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)", color: "#fff", padding: "18px 20px" }}>
                <span style={{ display: "block", fontSize: "0.74rem", fontWeight: "800", color: "#fee2e2", textTransform: "uppercase", letterSpacing: "0.5px" }}>On Leave</span>
                <span style={{ display: "block", fontSize: "1.8rem", fontWeight: "900", color: "#ffffff", marginTop: "6px" }}>{leaveDriversCount}</span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column-reverse", gap: "24px" }}>
              <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                  <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Drivers List</h4>
                  <button 
                    type="button" 
                    onClick={() => {
                      setEditingDriver(null);
                      setDriverForm({
                        name: "",
                        phone: "",
                        license: "",
                        experience: "",
                        homeHub: "Bengaluru",
                        preferredRoutes: "Bengaluru -> Chennai, Chennai -> Bengaluru",
                        status: "Available"
                      });
                      setShowDriverFormModal(true);
                    }}
                    style={{ padding: "8px 14px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "700", cursor: "pointer" }}
                  >
                    + Add Driver
                  </button>
                </div>

                <div style={{ display: "flex", gap: "10px", marginBottom: "14px", flexWrap: "wrap" }}>
                  <input 
                    type="text" 
                    placeholder="Search by name, code, hub, preferred route..." 
                    value={driverSearchQuery}
                    onChange={(e) => setDriverSearchQuery(e.target.value)}
                    style={{ flex: 1, minWidth: "180px", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem" }}
                  />
                  <select
                    value={driverRouteFilter}
                    onChange={(e) => setDriverRouteFilter(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600", color: "#475569" }}
                  >
                    <option value="All">All Preferred Routes</option>
                    {POC_ROUTE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <select
                    value={driverStatusFilter}
                    onChange={(e) => setDriverStatusFilter(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600", color: "#475569" }}
                  >
                    <option value="All">All Statuses</option>
                    <option value="Available">Available</option>
                    <option value="On Duty">On Duty</option>
                    <option value="Leave">Leave</option>
                  </select>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", textAlign: "left" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0" }}>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Driver ID / Name</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Route Preference / Hub</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Contact / License</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Exp (Yrs)</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Status</th>
                        <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDriversList.slice((getTablePageState("drivers").page - 1) * getTablePageState("drivers").rowsPerPage, getTablePageState("drivers").page * getTablePageState("drivers").rowsPerPage).map((drv) => {
                        let badgeBg = "#ecfdf5";
                        let badgeColor = "#059669";
                        if (drv.status === "On Duty") {
                          badgeBg = "#eff6ff";
                          badgeColor = "#1e40af";
                        } else if (drv.status === "Leave") {
                          badgeBg = "#fef2f2";
                          badgeColor = "#991b1b";
                        }

                        return (
                          <tr key={drv.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "10px" }}>
                              <div style={{ fontWeight: "700", color: "#1e293b" }}>{drv.name}</div>
                              <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{drv.driverCode || drv.id}</div>
                            </td>
                            <td style={{ padding: "10px" }}>
                              <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "0.78rem" }}>{drv.preferredRoutes || "Any Route"}</div>
                              <div style={{ fontSize: "0.7rem", color: "#64748b" }}>Hub: {drv.homeHub || "Not set"}</div>
                            </td>
                            <td style={{ padding: "10px" }}>
                              <div style={{ fontWeight: "600", color: "#334155" }}>{drv.phone}</div>
                              <div style={{ fontSize: "0.72rem", color: "#64748b" }}>Lic: {drv.license}</div>
                            </td>
                            <td style={{ padding: "10px", textAlign: "center", fontWeight: "700", color: "#475569" }}>
                              {drv.experience}
                            </td>
                            <td style={{ padding: "10px", textAlign: "center" }}>
                              <span style={{ background: badgeBg, color: badgeColor, fontSize: "0.7rem", padding: "3px 8px", borderRadius: "50px", fontWeight: "800" }}>{drv.status}</span>
                            </td>
                            <td style={{ padding: "10px", textAlign: "center" }}>
                              <div style={{ display: "flex", gap: "6px", justifyContent: "center" }}>
                                <button 
                                  type="button" 
                                  onClick={() => setViewingDriverDetail(drv)}
                                  style={{ padding: "4px 8px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "0.75rem", cursor: "pointer", fontWeight: "700" }}
                                >
                                  View
                                </button>
                                <button 
                                  type="button" 
                                  onClick={() => handleEditDriverClick(drv)}
                                  style={{ padding: "4px 8px", background: "#fef3c7", border: "1px solid #fde047", color: "#d97706", borderRadius: "6px", fontSize: "0.75rem", cursor: "pointer", fontWeight: "700" }}
                                >
                                  Edit
                                </button>
                                <button 
                                  type="button" 
                                  onClick={() => handleDeleteDriver(drv.id)}
                                  style={{ padding: "4px 8px", background: "#fee2e2", border: "1px solid #fca5a5", color: "#b91c1c", borderRadius: "6px", fontSize: "0.75rem", cursor: "pointer", fontWeight: "700" }}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredDriversList.length === 0 && (
                        <tr>
                          <td colSpan="6" style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>No drivers found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
                <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Assign Driver to Bus</h4>
                
                <form onSubmit={handleAssignDriverSubmit} style={{ display: "grid", gridTemplateColumns: "1fr 170px 1fr auto", gap: "12px", alignItems: "end" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>Select Bus Schedule</label>
                    <select
                      value={assignForm.busId}
                      onChange={(e) => setAssignForm(prev => ({ ...prev, busId: e.target.value }))}
                      required
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                    >
                      <option value="">-- Choose Bus --</option>
                      {allBuses.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.busCode ? `[${b.busCode}] ` : ""}{b.name} - {b.from}➔{b.to} ({b.dep}){b.fleetStatus === "RESERVE" ? " [RESERVE]" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>Assignment Date</label>
                    <input 
                      type="date" 
                      value={assignForm.date}
                      onChange={(e) => setAssignForm(prev => ({ ...prev, date: e.target.value }))}
                      required
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "700", color: "#475569", marginBottom: "6px" }}>
                      Select Driver (Free & Preferred First)
                    </label>
                    <select
                      value={assignForm.driverId}
                      onChange={(e) => setAssignForm(prev => ({ ...prev, driverId: e.target.value }))}
                      required
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", boxSizing: "border-box" }}
                    >
                      <option value="">-- Choose Free Driver ({rankedAssignableDrivers.length} available) --</option>
                      {rankedAssignableDrivers.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.matchesPreferredRoute ? "★ Preferred • " : (d.matchesHomeHub ? "● Hub Match • " : "")}
                          {d.name} ({d.driverCode || d.id}, {d.experienceYears || d.experience || 0}y{d.preferredRoutes ? ` · ${d.preferredRoutes.split(",")[0]}` : ""})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button 
                    type="submit" 
                    style={{ width: "100%", padding: "12px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer", transition: "background 0.2s" }}
                  >
                    Assign Schedule
                  </button>
                </form>
              </div>
            </div>

            <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "20px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
              <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Driver Schedules</h4>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem", textAlign: "left" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "1.5px solid #e2e8f0" }}>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Driver</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Bus Name</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569" }}>Route / Schedule</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Duty Date</th>
                      <th style={{ padding: "10px", fontWeight: "700", color: "#475569", textAlign: "center" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.slice((getTablePageState("driver-schedules").page - 1) * getTablePageState("driver-schedules").rowsPerPage, getTablePageState("driver-schedules").page * getTablePageState("driver-schedules").rowsPerPage).map((asg) => (
                      <tr key={asg.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px", fontWeight: "700", color: "#1e293b" }}>{asg.driverName} <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: "500" }}>({asg.driverId})</span></td>
                        <td style={{ padding: "10px", fontWeight: "600", color: "#334155" }}>{asg.busName}</td>
                        <td style={{ padding: "10px" }}>
                          <div style={{ fontWeight: "700", color: "#0f172a" }}>{asg.route}</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>Timings: {asg.dep} - {asg.arr}</div>
                        </td>
                        <td style={{ padding: "10px", textAlign: "center", fontWeight: "700", color: "#1e40af" }}>{asg.date}</td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => handleRemoveAssignment(asg.id)}
                            style={{ padding: "6px 12px", background: "#fef2f2", border: "1px solid #fca5a5", color: "#b91c1c", borderRadius: "6px", fontSize: "0.75rem", cursor: "pointer", fontWeight: "700" }}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                    {assignments.length === 0 && (
                      <tr>
                        <td colSpan="5" style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>No active driver schedules assigned.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {renderTablePagination("driver-schedules", assignments.length)}
              </div>
            </div>

            {showDriverFormModal && (
              <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
                <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "440px", maxWidth: "92vw", maxHeight: "90vh", overflowY: "auto", border: "1.5px solid #e2e8f0" }}>
                  <h3 style={{ margin: "0 0 20px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>{editingDriver ? "Edit Driver Details" : "Add New Driver"}</h3>
                  <form onSubmit={handleAddOrEditDriver} style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Driver Name</label>
                      <input 
                        type="text" 
                        required 
                        value={driverForm.name}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="e.g. Ramesh Kumar"
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Phone Number</label>
                      <input 
                        type="text" 
                        required 
                        value={driverForm.phone}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder="e.g. 9876543210"
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>License Number</label>
                      <input 
                        type="text" 
                        required 
                        value={driverForm.license}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, license: e.target.value }))}
                        placeholder="e.g. DL-1234567890"
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Years of Experience</label>
                      <input 
                        type="number" 
                        required 
                        value={driverForm.experience}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, experience: e.target.value }))}
                        placeholder="e.g. 10"
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Home Hub City</label>
                      <select
                        value={driverForm.homeHub}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, homeHub: e.target.value }))}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      >
                        {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Preferred Routes (comma-separated or tap below)</label>
                      <input
                        type="text"
                        value={driverForm.preferredRoutes}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, preferredRoutes: e.target.value }))}
                        placeholder="e.g. Bengaluru -> Chennai, Chennai -> Bengaluru"
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "5px", marginTop: "6px" }}>
                        {POC_ROUTE_OPTIONS.slice(0, 6).map(r => {
                          const active = (driverForm.preferredRoutes || "").toLowerCase().includes(r.toLowerCase());
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => {
                                const cur = (driverForm.preferredRoutes || "").split(",").map(s => s.trim()).filter(Boolean);
                                const exists = cur.some(x => x.toLowerCase() === r.toLowerCase());
                                const next = exists ? cur.filter(x => x.toLowerCase() !== r.toLowerCase()) : [...cur, r];
                                setDriverForm(prev => ({ ...prev, preferredRoutes: next.join(", ") }));
                              }}
                              style={{
                                padding: "3px 8px", borderRadius: "999px", fontSize: "0.7rem", fontWeight: "700", cursor: "pointer",
                                border: active ? "1px solid #059669" : "1px solid #cbd5e1",
                                background: active ? "#ecfdf5" : "#f8fafc",
                                color: active ? "#065f46" : "#475569"
                              }}
                            >
                              {active ? "✓ " : "+ "}{r}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.8rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Status</label>
                      <select
                        value={driverForm.status}
                        onChange={(e) => setDriverForm(prev => ({ ...prev, status: e.target.value }))}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      >
                        <option value="Available">Available</option>
                        <option value="On Duty">On Duty</option>
                        <option value="Leave">Leave</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                      <button 
                        type="button" 
                        onClick={() => setShowDriverFormModal(false)}
                        style={{ flex: 1, padding: "10px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", fontWeight: "700", color: "#475569" }}
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit" 
                        style={{ flex: 1, padding: "10px", background: "#cf2e2e", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "700", color: "#ffffff" }}
                      >
                        Save Driver
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {viewingDriverDetail && (
              <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
                <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "400px", border: "1.5px solid #e2e8f0", textAlign: "left" }}>
                  <h3 style={{ margin: "0 0 15px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Driver Information Profile</h3>
                  
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "0.85rem", color: "#475569", marginBottom: "20px" }}>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Name: </strong> {viewingDriverDetail.name}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Driver ID: </strong> {viewingDriverDetail.driverCode || viewingDriverDetail.id}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Home Hub: </strong> {viewingDriverDetail.homeHub || "Not specified"}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Preferred Routes: </strong> {viewingDriverDetail.preferredRoutes || "Any route"}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Phone: </strong> {viewingDriverDetail.phone}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>License: </strong> {viewingDriverDetail.license}
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Experience: </strong> {viewingDriverDetail.experience} Years
                    </div>
                    <div>
                      <strong style={{ color: "#1e293b" }}>Current Status: </strong> {viewingDriverDetail.status}
                    </div>
                  </div>

                  <button 
                    type="button" 
                    onClick={() => setViewingDriverDetail(null)}
                    style={{ width: "100%", padding: "10px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", fontWeight: "700", color: "#475569" }}
                  >
                    Close Profile
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {adminTab === "support" && (() => {
        const allChats = getChatsFromStorage();
        const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
        const chatUsers = Object.keys(allChats).filter(mobile => {
            const chat = allChats[mobile] || [];
            return Array.isArray(chat) && chat.length > 0;
        }).map(mobile => {
            const user = users.find(u => u.mobile === mobile || u.phone === mobile || u.username === mobile);
            const chat = allChats[mobile];
            const lastMessage = chat[chat.length - 1];
            return {
                mobile,
                name: user ? user.name : `User (${mobile})`,
                lastMessage: lastMessage ? lastMessage.text : "No messages yet.",
                timestamp: lastMessage ? lastMessage.time : "",
                isPassengerLast: lastMessage ? lastMessage.sender !== 'admin' : false,
            };
        }).reverse();

        const selectedMessages = selectedChatUser && allChats[selectedChatUser] ? allChats[selectedChatUser] : [];
        const selectedUserDetails = selectedChatUser ? users.find(u => u.mobile === selectedChatUser) : null;

        return (
            <div>
                <h3 style={{ margin: "0 0 15px 0", fontSize: "1.2rem", fontWeight: "800", color: "#334155" }}>Support Chats</h3>
                <div className="jt-admin-chat-container">
                    {/* Sidebar with chat list */}
                    <div className="jt-admin-chat-sidebar">
                        <div className="jt-admin-chat-sidebar-header">Conversations ({chatUsers.length})</div>
                        <div className="jt-admin-chat-list">
                            {chatUsers.map(user => (
                                <div 
                                    key={user.mobile} 
                                    className={`jt-admin-chat-item ${selectedChatUser === user.mobile ? 'active' : ''}`}
                                    onClick={() => setSelectedChatUser(user.mobile)}
                                >
                                    <div className="jt-admin-chat-item-header">
                                        <span className="jt-admin-chat-item-name">{user.name}</span>
                                        {user.isPassengerLast && <span className="jt-admin-chat-item-badge waiting">Waiting</span>}
                                    </div>
                                    <p className="jt-admin-chat-item-msg">{user.lastMessage}</p>
                                    <span className="jt-admin-chat-item-time">{user.timestamp}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    {/* Main chat pane */}
                    <div className="jt-admin-chat-pane">
                        {selectedChatUser ? (
                            <>
                                <div className="jt-admin-chat-pane-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <div className="jt-admin-chat-pane-user-info">
                                        <span className="jt-admin-chat-pane-user-name">{selectedUserDetails ? selectedUserDetails.name : `User (${selectedChatUser})`}</span>
                                        <span className="jt-admin-chat-pane-user-meta">{selectedChatUser}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSearchPhone(selectedChatUser);
                                        setSearchEmail("");
                                        setSearchBookingId("");
                                        handlePassengerLookup(selectedChatUser, "phone");
                                        setAdminTab("lookup");
                                      }}
                                      style={{
                                        padding: "8px 16px",
                                        background: "#cf2e2e",
                                        color: "#ffffff",
                                        border: "none",
                                        borderRadius: "8px",
                                        fontSize: "0.85rem",
                                        fontWeight: "700",
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        transition: "background 0.2s"
                                      }}
                                      onMouseOver={(e) => e.currentTarget.style.background = "#b91c1c"}
                                      onMouseOut={(e) => e.currentTarget.style.background = "#cf2e2e"}
                                    >
                                      Open Profile
                                    </button>
                                </div>
                                <div className="jt-admin-chat-messages" id="admin-chat-body">
                                    {selectedMessages.map(msg => (
                                        <div key={msg.id} className={`jt-chat-msg-row ${msg.sender === 'admin' ? 'passenger' : msg.sender === 'system' ? 'system' : 'bot'}`}>
                                            <div className="jt-chat-msg-bubble">
                                                {msg.text}
                                                {msg.sender !== "system" && <span className="jt-chat-msg-time">{msg.time}</span>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <form className="jt-admin-chat-footer" onSubmit={handleAdminSend}>
                                    <input 
                                        type="text" 
                                        className="jt-admin-chat-send-input" 
                                        placeholder="Type your reply..." 
                                        value={adminChatMessage}
                                        onChange={e => setAdminChatMessage(e.target.value)}
                                    />
                                    <button type="submit" className="jt-admin-chat-send-btn">Send</button>
                                </form>
                            </>
                        ) : (
                            <div className="jt-admin-chat-pane-empty" style={{ flexDirection: "column" }}>
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: "16px", color: "#cbd5e1" }}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                                <span>Select a conversation to view messages.</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
      })()}

      {adminTab === "festivals" && (
        <FestivalCalendarPanel
          showAlert={showAlert}
          onCalendarUpdated={() => {
            fetchMlForecast(mlRouteFilter, mlHorizonDays, mlStartDate);
            fetchFleetAlerts(mlRouteFilter, Math.min(30, mlHorizonDays), mlStartDate);
          }}
          onOpenForecast={() => setAdminTab("predictive-analytics")}
        />
      )}

      {adminTab === "missed-demand" && (
        <MissedDemandPanel
          showAlert={showAlert}
          onFleetChanged={() => {
            fetchFleetData(occupancyDate);
            fetchFleetAlerts(mlRouteFilter, Math.min(30, mlHorizonDays), mlStartDate);
            fetchMlForecast(mlRouteFilter, mlHorizonDays, mlStartDate);
          }}
        />
      )}

      {adminTab === "offers" && (
        <OffersManagerPanel showAlert={showAlert} />
      )}

      {adminTab === "dynamic-pricing" && (
        <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "16px", border: "1.5px solid #cbd5e1", marginBottom: "24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px", animation: "fadeIn 0.3s ease-in-out" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Time Period</label>
            <select value={filterRange} onChange={(e) => setFilterRange(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600", outline: "none", background: "#fff" }}>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7days">Last 7 Days</option>
              <option value="last30days">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {filterRange === "custom" && (
            <>
              <div>
                <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Start Date</label>
                <input type="date" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} style={{ width: "100%", padding: "7px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", boxSizing: "border-box" }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>End Date</label>
                <input type="date" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} style={{ width: "100%", padding: "7px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", boxSizing: "border-box" }} />
              </div>
            </>
          )}

          <div>
            <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Source City</label>
            <select value={filterSource} onChange={(e) => setFilterSource(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
              <option value="">All Sources</option>
              {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Destination City</label>
            <select value={filterDest} onChange={(e) => setFilterDest(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
              <option value="">All Destinations</option>
              {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Bus Type</label>
            <select value={filterBusType} onChange={(e) => setFilterBusType(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
              <option value="ALL">All Types</option>
              <option value="Luxury Volvo">Luxury Volvo AC</option>
              <option value="Sleeper">Sleeper</option>
              <option value="Seater">Seater</option>
            </select>
          </div>
        </div>
      )}

      {adminTab === "dynamic-pricing" && (() => {
        const filteredPricing = pricingDataset.filter(row => {
          if (filterSource && !row.source.toLowerCase().includes(filterSource.toLowerCase())) return false;
          if (filterDest && !row.destination.toLowerCase().includes(filterDest.toLowerCase())) return false;
          if (filterBusType && filterBusType !== "ALL" && !row.bus_type.toLowerCase().includes(filterBusType.toLowerCase())) return false;
          if (filterStartDate) {
            let rowDate = row.travel_date;
            if (row.travel_date.includes('-')) {
              const parts = row.travel_date.split('-');
              if (parts[0].length !== 4) {
                rowDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
              }
            }
            if (rowDate < filterStartDate) return false;
          }
          if (filterEndDate) {
            let rowDate = row.travel_date;
            if (row.travel_date.includes('-')) {
              const parts = row.travel_date.split('-');
              if (parts[0].length !== 4) {
                rowDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
              }
            }
            if (rowDate > filterEndDate) return false;
          }
          return true;
        });

        const totalCount = filteredPricing.length;
        const avgBaseFare = totalCount > 0 ? Math.round(filteredPricing.reduce((sum, r) => sum + r.base_fare, 0) / totalCount) : 0;
        const avgFinalFare = totalCount > 0 ? Math.round(filteredPricing.reduce((sum, r) => sum + r.final_fare, 0) / totalCount) : 0;
        const avgIncreasePct = totalCount > 0 ? (filteredPricing.reduce((sum, r) => sum + r.increase_percentage, 0) / totalCount) : 0;
        const avgDemandScore = totalCount > 0 ? Math.round(filteredPricing.reduce((sum, r) => sum + r.demand_score, 0) / totalCount) : 0;
        const avgOccupancy = totalCount > 0 ? Math.round(filteredPricing.reduce((sum, r) => sum + r.occupancy_pct, 0) / totalCount) : 0;

        return (
          <div style={{ animation: "fadeIn 0.3s ease-in-out" }}>
            <div style={{ marginBottom: "20px" }}>
              <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}>Dynamic Pricing Manager</h3>
              <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.82rem", fontWeight: "500" }}>
                Real-time fare multipliers based on route search patterns, booking pace, weekend surges, and local festivals.
              </p>
            </div>

            <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px", marginBottom: "24px" }}>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #334155" }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Current Base Fare</span>
                    <span style={{ fontSize: "1.45rem", fontWeight: "900", color: "#0f172a" }}>₹{avgBaseFare.toLocaleString()}</span>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #cf2e2e" }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Current Dynamic Fare</span>
                    <span style={{ fontSize: "1.45rem", fontWeight: "900", color: "#cf2e2e" }}>₹{avgFinalFare.toLocaleString()}</span>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #059669" }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Dynamic Increase %</span>
                    <span style={{ fontSize: "1.45rem", fontWeight: "900", color: "#059669" }}>+{avgIncreasePct.toFixed(1)}%</span>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #d97706" }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Demand Score</span>
                    <span style={{ fontSize: "1.45rem", fontWeight: "900", color: "#d97706" }}>{avgDemandScore} / 100</span>
                  </div>
                  <div className="jt-pricing-kpi" style={{ borderTop: `3px solid ${avgIncreasePct > 20 ? "#cf2e2e" : "#059669"}` }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Pricing Status</span>
                    <span style={{ fontSize: "1rem", fontWeight: "800", color: avgIncreasePct > 20 ? "#cf2e2e" : "#059669" }}>
                      {avgIncreasePct > 20 ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#cf2e2e" }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path></svg>
                          Peak Pricing
                        </span>
                      ) : (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#059669" }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                          Normal Pricing
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Filters */}
                <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "16px", border: "1.5px solid #e2e8f0", marginBottom: "24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Time Period</label>
                    <select value={filterRange} onChange={(e) => setFilterRange(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600", outline: "none", background: "#fff" }}>
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="last7days">Last 7 Days</option>
                      <option value="last30days">Last 30 Days</option>
                      <option value="custom">Custom Range</option>
                    </select>
                  </div>

                  {filterRange === "custom" && (
                    <>
                      <div>
                        <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Start Date</label>
                        <input type="date" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} style={{ width: "100%", padding: "7px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", boxSizing: "border-box" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>End Date</label>
                        <input type="date" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} style={{ width: "100%", padding: "7px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", boxSizing: "border-box" }} />
                      </div>
                    </>
                  )}

                  <div>
                    <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Source City</label>
                    <select value={filterSource} onChange={(e) => setFilterSource(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
                      <option value="">All Sources</option>
                      {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Destination City</label>
                    <select value={filterDest} onChange={(e) => setFilterDest(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
                      <option value="">All Destinations</option>
                      {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.72rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>Bus Type</label>
                    <select value={filterBusType} onChange={(e) => setFilterBusType(e.target.value)} style={{ width: "100%", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", outline: "none", background: "#fff" }}>
                      <option value="ALL">All Types</option>
                      <option value="Luxury Volvo">Luxury Volvo AC</option>
                      <option value="Sleeper">Sleeper</option>
                      <option value="Seater">Seater</option>
                    </select>
                  </div>
                </div>

                {/* Feature 5: Route-Wise Price Limits & Auto Rules */}
                <RoutePricingRulesPanel showAlert={showAlert} />

                {/* Feature 6: Manual Price Lock & Change History */}
                <PriceLockAndHistoryPanel buses={buses} showAlert={showAlert} />

                {/* Dynamic Pricing Simulator (Admin UI) */}
                <div style={{ marginBottom: "24px" }}>
                  <div style={{ background: "#ffffff", padding: "20px", borderRadius: "16px", border: "1.5px solid #cbd5e1" }}>
                    <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" style={{ marginRight: "8px" }}><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>
                      Interactive Pricing Simulator
                    </h4>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "12px" }}>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Source City</label>
                        <select value={simSource} onChange={(e) => setSimSource(e.target.value)} style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }}>
                          <option value="Chennai">Chennai</option>
                          <option value="Bangalore">Bangalore</option>
                          <option value="Hyderabad">Hyderabad</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Destination City</label>
                        <select value={simDestination} onChange={(e) => setSimDestination(e.target.value)} style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }}>
                          <option value="Bangalore">Bangalore</option>
                          <option value="Chennai">Chennai</option>
                          <option value="Hyderabad">Hyderabad</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Travel Date</label>
                        <input type="date" value={simTravelDate} onChange={(e) => setSimTravelDate(e.target.value)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Occupancy Percentage</label>
                        <input type="number" min="0" max="100" value={simOccupancy} onChange={(e) => setSimOccupancy(parseInt(e.target.value) || 0)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Search Counts</label>
                        <input type="number" min="0" value={simSearchCount} onChange={(e) => setSimSearchCount(parseInt(e.target.value) || 0)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Booking Counts</label>
                        <input type="number" min="0" value={simBookingCount} onChange={(e) => setSimBookingCount(parseInt(e.target.value) || 0)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Seat Selections</label>
                        <input type="number" min="0" value={simSeatSelections} onChange={(e) => setSimSeatSelections(parseInt(e.target.value) || 0)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Passenger Count</label>
                        <input type="number" min="1" value={simPassengerCount} onChange={(e) => setSimPassengerCount(parseInt(e.target.value) || 1)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Loyalty Level</label>
                        <select value={simLoyaltyLevel} onChange={(e) => setSimLoyaltyLevel(e.target.value)} style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }}>
                          <option value="Bronze">Bronze (Default)</option>
                          <option value="Silver">Silver (5% OFF)</option>
                          <option value="Gold">Gold (10% OFF)</option>
                          <option value="Platinum">Platinum (15% OFF)</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.7rem", fontWeight: "800", color: "#475569", marginBottom: "4px" }}>Coupon Code</label>
                        <input type="text" placeholder="e.g. JAGAN50" value={simCouponCode} onChange={(e) => setSimCouponCode(e.target.value)} style={{ width: "100%", padding: "5px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "0.8rem" }} />
                      </div>
                    </div>

                    <button 
                      onClick={async () => {
                        setSimLoading(true);
                        try {
                          const payload = {
                            userId: 1,
                            passengerCount: simPassengerCount,
                            searchCounts: simSearchCount,
                            bookingCounts: simBookingCount,
                            seatSelections: simSeatSelections,
                            occupancyPercentage: parseFloat(simOccupancy),
                            loyaltyLevel: simLoyaltyLevel,
                            couponCode: simCouponCode,
                            adminSimulationStatus: true
                          };
                          const res = await axios.post(`/api/dynamic-pricing/simulate?source=${simSource}&destination=${simDestination}&travelDate=${simTravelDate}`, payload);
                          setSimResult(res.data);
                        } catch (err) {
                          console.error(err);
                          alert("Failed to compute simulated price.");
                        } finally {
                          setSimLoading(false);
                        }
                      }}
                      style={{ width: "100%", background: "#059669", color: "#fff", border: "none", padding: "10px", borderRadius: "8px", fontWeight: "800", fontSize: "0.85rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
                    >
                      {simLoading ? "Running Simulation..." : "⚡ Run Live Pricing Simulation"}
                    </button>

                    {simResult && (
                      <div style={{ marginTop: "16px", padding: "12px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", fontWeight: "800", color: "#166534" }}>
                          <span>Base Fare: ₹{simResult.baseFare}</span>
                          <span>Predicted Score: {simResult.demandScore.toFixed(0)}/100</span>
                        </div>
                        <div style={{ fontSize: "1.3rem", fontWeight: "900", color: "#15803d", margin: "6px 0" }}>
                          Simulated Fare: ₹{simResult.finalFare}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#166534", opacity: 0.85 }}>
                          <strong>Logic Breakdown:</strong> {simResult.basis}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ background: "#ffffff", padding: "20px", borderRadius: "16px", border: "1.5px solid #e2e8f0" }}>
                  <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon><line x1="9" y1="3" x2="9" y2="18"></line><line x1="15" y1="6" x2="15" y2="21"></line></svg>Route Pricing Table</h4>
                  <div style={{ overflowX: "auto", background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.78rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #e2e8f0", background: "#ffffff" }}>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Route</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Journey Date</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Base Fare</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Final Fare</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Fare Increase %</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Demand Score</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Occupancy %</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Search Count</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Festival</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Weekend</th>
                          <th style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>Dynamic Pricing Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPricing.slice((getTablePageState("route-pricing").page - 1) * getTablePageState("route-pricing").rowsPerPage, getTablePageState("route-pricing").page * getTablePageState("route-pricing").rowsPerPage).map((r, i) => (
                          <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "10px", fontWeight: "700" }}>{r.source} ➔ {r.destination}</td>
                            <td style={{ padding: "10px" }}>{r.travel_date}</td>
                            <td style={{ padding: "10px" }}>₹{r.base_fare}</td>
                            <td style={{ padding: "10px", fontWeight: "700", color: "#cf2e2e" }}>₹{r.final_fare}</td>
                            <td style={{ padding: "10px", color: "#059669", fontWeight: "700" }}>+{r.increase_percentage}%</td>
                            <td style={{ padding: "10px" }}>{r.demand_score}</td>
                            <td style={{ padding: "10px" }}>{r.occupancy_pct}%</td>
                            <td style={{ padding: "10px" }}>{r.search_count_last_hour} searches</td>
                            <td style={{ padding: "10px" }}>{r.festival || "None"}</td>
                            <td style={{ padding: "10px" }}>{r.day}</td>
                            <td style={{ padding: "10px", fontSize: "0.75rem", color: "#64748b" }}>
                              {r.dynamic_pricing_reason || "Normal Pricing"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
          </div>
        );
      })()}

      {adminTab === "all-action-alerts" && (() => {
        const allAlerts = fleetAlertsData?.alerts || [];
        const visibleAlerts = alertStatusFilter === "ALL"
          ? allAlerts
          : allAlerts.filter((a) => a.status === alertStatusFilter);

        return (
          <div style={{ animation: "fadeIn 0.3s ease-in-out" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "800", color: "#0f172a" }}>All Extra-Bus &amp; Reduce-Bus Action Alerts</h3>
                <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.82rem", fontWeight: "500" }}>
                  Approve dispatches a free reserve bus + assigns a preferred-route driver (or removes an empty low-load trip) directly in PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdminTab("predictive-analytics")}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a", fontSize: "0.82rem", fontWeight: "700", cursor: "pointer" }}
              >
                ← Back to Predictive Analytics
              </button>
            </div>

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "18px" }}>
              {[
                { id: "PENDING", label: `Pending (${fleetAlertsData?.pendingCount ?? 0})` },
                { id: "APPROVED", label: `Approved (${fleetAlertsData?.approvedCount ?? 0})` },
                { id: "REJECTED", label: `Rejected (${fleetAlertsData?.rejectedCount ?? 0})` },
                { id: "ALL", label: `All (${allAlerts.length})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAlertStatusFilter(tab.id)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "8px",
                    fontSize: "0.76rem",
                    fontWeight: "800",
                    cursor: "pointer",
                    border: alertStatusFilter === tab.id ? "1px solid #cf2e2e" : "1px solid #cbd5e1",
                    background: alertStatusFilter === tab.id ? "#cf2e2e" : "#f8fafc",
                    color: alertStatusFilter === tab.id ? "#ffffff" : "#334155"
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {visibleAlerts.length === 0 ? (
              <div style={{ padding: "30px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1" }}>
                No {alertStatusFilter === "ALL" ? "" : alertStatusFilter.toLowerCase()} bus alerts for this filter.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "14px" }}>
                {visibleAlerts.map((a) => {
                  const isAdd = a.alertType === "ADD_BUS";
                  const isPending = a.status === "PENDING";
                  const isApproved = a.status === "APPROVED";
                  const busy = decidingAlertKey === a.alertKey;
                  const cardBg = isApproved ? "#f0fdf4" : (a.status === "REJECTED" ? "#f8fafc" : (isAdd ? "#fef2f2" : "#fffbeb"));
                  const cardBorder = isApproved ? "#86efac" : (a.status === "REJECTED" ? "#cbd5e1" : (isAdd ? "#fca5a5" : "#fcd34d"));
                  const accentColor = isApproved ? "#166534" : (a.status === "REJECTED" ? "#475569" : (isAdd ? "#991b1b" : "#92400e"));

                  return (
                    <div key={a.alertKey} style={{ background: cardBg, border: `1.5px solid ${cardBorder}`, borderRadius: "14px", padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}>
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                          <span style={{ fontSize: "0.72rem", fontWeight: "900", textTransform: "uppercase", color: accentColor }}>
                            {a.suggestionTitle}
                          </span>
                          <span style={{ fontSize: "0.68rem", fontWeight: "800", padding: "2px 8px", borderRadius: "999px", background: "#ffffff", color: accentColor, border: `1px solid ${cardBorder}` }}>
                            {a.status}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.95rem", fontWeight: "900", color: "#0f172a", marginBottom: "4px" }}>
                          {a.routeLabel} · {a.date} ({a.dayOfWeek})
                        </div>
                        <div style={{ fontSize: "0.76rem", color: "#475569", marginBottom: "8px" }}>
                          <strong>Why:</strong> {a.reasonText}
                        </div>
                        <div style={{ fontSize: "0.74rem", color: "#334155", background: "rgba(255,255,255,0.7)", padding: "8px 10px", borderRadius: "8px" }}>
                          <strong>Expected Load:</strong> {a.predictedPassengers} passengers vs. {a.capacitySeats} seats ({a.predictedOccupancyPct}% full)
                        </div>
                      </div>
                      {isPending && (
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAlertDecision(a, "APPROVE")}
                            style={{ flex: 1, padding: "9px 12px", background: isAdd ? "#cf2e2e" : "#059669", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                          >
                            {busy ? "Applying..." : (isAdd ? "✓ Approve & Dispatch Bus" : "✓ Approve & Reduce Bus")}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAlertDecision(a, "REJECT")}
                            style={{ padding: "9px 14px", background: "#ffffff", color: "#475569", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                          >
                            ✕ Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {adminTab === "predictive-analytics" && (() => {
        // Defensive guards — ensure arrays even if API returned null/object
        const safeDaily = Array.isArray(dailyAnalyticsList) ? dailyAnalyticsList : [];

        const filteredDaily = safeDaily.filter(row => {
          if (!row || !row.route) return false;
          if (filterSource && !row.route.toLowerCase().includes(filterSource.toLowerCase())) return false;
          if (filterDest && !row.route.toLowerCase().includes(filterDest.toLowerCase())) return false;
          if (filterStartDate && row.date < filterStartDate) return false;
          if (filterEndDate && row.date > filterEndDate) return false;
          return true;
        });

        // Current Demand Analysis & Funnel Telemetry (from analyticsKpis)
        const totalIntents = analyticsKpis.totalIntents || 0;
        const busViewsVal = analyticsKpis.busViews || 0;
        const seatSelectionsVal = analyticsKpis.seatSelections || 0;
        const successfulBookingsVal = analyticsKpis.successfulBookings || 0;
        const failedBookingsVal = analyticsKpis.failedBookings || 0;
        const passengerCountVal = analyticsKpis.totalPassengers || 0;
        const revenueVal = analyticsKpis.revenue || 0.0;
        const avgOccupancyVal = analyticsKpis.avgOccupancy || 0;
        const conversionRateVal = analyticsKpis.intentConversion || 0.0;

        // Group daily website trends by date for LiveActivityTrendsSection
        const dateGroup = filteredDaily.reduce((acc, row) => {
          const d = row.date;
          if (!acc[d]) {
            acc[d] = { date: d, passengers: 0, intents: 0, bookings: 0, revenue: 0, occupancySum: 0, occupancyCount: 0 };
          }
          acc[d].passengers += (row.totalPassengers || 0);
          acc[d].intents += (row.totalBookingIntents || 0);
          acc[d].bookings += (row.successfulBookings || 0);
          acc[d].revenue += (row.revenue || 0);
          acc[d].occupancySum += (row.occupancyPercentage || 0);
          acc[d].occupancyCount += 1;
          return acc;
        }, {});
        const dailyAggregatedList = Object.values(dateGroup).sort((a, b) => a.date.localeCompare(b.date));

        const todaySearches = analyticsKpis.totalIntents || 0;
        const seatSelection = analyticsKpis.seatSelections || 0;
        const successfulBookings = analyticsKpis.successfulBookings || 0;
        const cancelledTickets = analyticsKpis.cancelledBookings || 0;
        const paymentTimeout = analyticsKpis.failedBookings || 0;
        const abandonedJourneys = analyticsKpis.abandonedBookings || 0;

        const searchConversionRate = todaySearches > 0 ? Math.round((successfulBookings / todaySearches) * 100) : 0;
        const bookingConversionRate = seatSelection > 0 ? Math.round((successfulBookings / seatSelection) * 100) : 0;
        const cancellationRate = successfulBookings > 0 ? Math.round((cancelledTickets / successfulBookings) * 100) : 0;
        const paymentTimeoutRate = seatSelection > 0 ? Math.round((paymentTimeout / seatSelection) * 100) : 0;
        const abandonmentRate = todaySearches > 0 ? Math.round((abandonedJourneys / todaySearches) * 100) : 0;

        return (
          <div style={{ animation: "fadeIn 0.3s ease-in-out" }}>
            {dbDisconnected && (
              <div style={{ background: "#fef2f2", border: "1.5px solid #fca5a5", color: "#991b1b", padding: "16px", borderRadius: "12px", marginBottom: "20px", fontWeight: "800", fontSize: "0.85rem" }}>
                <div>Database Status: <strong style={{ color: "#dc2626" }}>Disconnected</strong></div>
                <div>Prediction Status: <strong style={{ color: "#dc2626" }}>Unavailable</strong></div>
                <div style={{ marginTop: "4px" }}>Reason: Unable to retrieve passenger-generated data.</div>
              </div>
            )}
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.4rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>Predictive Analytics Dashboard</h3>
                <p style={{ margin: "4px 0 0 0", color: "#64748b", fontSize: "0.82rem", fontWeight: "500" }}>
                  AI-driven passenger demand forecasting, fleet action alerts, and live website funnel telemetry.
                </p>
              </div>
            </div>

            {/* Feature 1: 7-30 Day Passenger Demand Forecast vs Last Year + Festival Markers */}
            {(() => {
              const mlList = Array.isArray(mlForecastData?.forecasts) ? mlForecastData.forecasts : [];
              const bench = mlForecastData?.benchmark || {};
              const isLivePython = mlForecastData?.source === "PYTHON_ML";
              const accPct = bench.poc6RouteWapePct ? Math.round(100 - bench.poc6RouteWapePct) : 87;
              const ruleAccPct = bench.ruleHeuristicWapePct ? Math.round(100 - bench.ruleHeuristicWapePct) : 81;
              const totalPred = mlList.reduce((s, r) => s + (r.predictedPassengers || 0), 0);
              const totalLy = mlList.reduce((s, r) => s + (r.lastYearPassengers || 0), 0);
              const totalYoyPct = totalLy > 0 ? Math.round(((totalPred - totalLy) / totalLy) * 1000) / 10 : 0;
              const festDaysCount = mlList.filter(r => Boolean(r.festivalName)).length;
              const overCapCount = mlList.filter(r => (r.busGap || 0) > 0).length;
              const peakRow = mlList.reduce((best, r) => (!best || (r.predictedPassengers || 0) > (best.predictedPassengers || 0) ? r : best), null);

              return (
                <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "22px", marginBottom: "24px", boxShadow: "0 4px 14px rgba(15,23,42,0.03)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <h4 style={{ margin: 0, fontSize: "1.12rem", fontWeight: "900", color: "#0f172a" }}>
                          Passenger Demand Forecast (Next {mlHorizonDays} Days)
                        </h4>
                        <span style={{
                          padding: "3px 10px", borderRadius: "999px", fontSize: "0.72rem", fontWeight: "800",
                          background: isLivePython ? "#ecfdf5" : "#fffbeb",
                          color: isLivePython ? "#065f46" : "#92400e",
                          border: `1px solid ${isLivePython ? "#6ee7b7" : "#fde68a"}`
                        }}>
                          {isLivePython ? `Smart AI Forecast Active (~${accPct}% Accurate)` : "Basic Estimate Mode (AI Service Offline)"}
                        </span>
                      </div>
                      <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "#64748b" }}>
                        {isLivePython
                          ? `Shows expected passengers per route and date vs. last year (tested ~${accPct}% accurate, usually within ±${Math.round(bench.poc6RouteMaeSeats || 25)} seats — more accurate than our old formula at ~${ruleAccPct}%).`
                          : "Start the Python AI service on port 8001 to see live historical-trained forecasts."}
                      </p>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <select
                        value={mlRouteFilter}
                        onChange={(e) => setMlRouteFilter(e.target.value)}
                        style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "700", color: "#1e293b" }}
                      >
                        <option value="R1">Bengaluru ➔ Chennai</option>
                        <option value="R2">Chennai ➔ Bengaluru</option>
                        <option value="R3">Bengaluru ➔ Vijayawada</option>
                        <option value="R4">Vijayawada ➔ Bengaluru</option>
                        <option value="R5">Chennai ➔ Madurai</option>
                        <option value="R6">Madurai ➔ Chennai</option>
                        <option value="ALL">All 6 Key Routes</option>
                      </select>

                      {[7, 14, 30].map(d => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setMlHorizonDays(d)}
                          style={{
                            padding: "7px 12px", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer",
                            border: mlHorizonDays === d ? "1px solid #cf2e2e" : "1px solid #cbd5e1",
                            background: mlHorizonDays === d ? "#cf2e2e" : "#f8fafc",
                            color: mlHorizonDays === d ? "#ffffff" : "#334155"
                          }}
                        >
                          Next {d} Days
                        </button>
                      ))}

                      <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", fontWeight: "700", color: "#475569" }}>
                        From:
                        <input
                          type="date"
                          value={mlStartDate}
                          onChange={(e) => setMlStartDate(e.target.value)}
                          style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.82rem", fontWeight: "600" }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setAdminTab("festivals")}
                        style={{ padding: "7px 11px", borderRadius: "8px", border: "1px solid #d8b4fe", background: "#faf5ff", color: "#6b21a8", fontSize: "0.76rem", fontWeight: "800", cursor: "pointer" }}
                      >
                        Edit Festivals &amp; Events ➔
                      </button>
                    </div>
                  </div>

                  {mlForecastLoading ? (
                    <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
                      Calculating expected passenger demand...
                    </div>
                  ) : mlList.length === 0 ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px" }}>
                      No forecast data available yet. Check that the backend server is running.
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: "16px", marginBottom: "20px" }}>
                        <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)", color: "#fff", padding: "18px 20px" }}>
                          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#dbeafe", textTransform: "uppercase", letterSpacing: "0.5px" }}>Expected Passengers</div>
                          <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#ffffff", margin: "6px 0 2px 0" }}>{totalPred.toLocaleString()} Passengers</div>
                          <div style={{ fontSize: "0.72rem", color: "#bfdbfe" }}>Total across {mlList.length} upcoming trips/days</div>
                        </div>
                        <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #334155 0%, #0f172a 100%)", color: "#fff", padding: "18px 20px" }}>
                          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#cbd5e1", textTransform: "uppercase", letterSpacing: "0.5px" }}>Last Year (Same Weekday)</div>
                          <div style={{ fontSize: "1.45rem", fontWeight: "900", color: "#ffffff", margin: "6px 0 2px 0" }}>{totalLy.toLocaleString()} Passengers</div>
                          <div style={{ fontSize: "0.72rem", fontWeight: "700", color: totalYoyPct >= 0 ? "#6ee7b7" : "#fca5a5" }}>
                            {totalYoyPct >= 0 ? `+${totalYoyPct}% more than last year` : `${Math.abs(totalYoyPct)}% less than last year`}
                          </div>
                        </div>
                        <div className="jt-kpi-card" style={{ background: "linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)", color: "#fff", padding: "18px 20px" }}>
                          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: "#ede9fe", textTransform: "uppercase", letterSpacing: "0.5px" }}>Busiest Day Ahead</div>
                          <div style={{ fontSize: "1.35rem", fontWeight: "900", color: "#ffffff", margin: "6px 0 2px 0" }}>
                            {peakRow ? `${peakRow.predictedPassengers} Passengers` : "-"}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#ddd6fe" }}>
                            {peakRow ? `${peakRow.dayOfWeek}, ${peakRow.date} (${peakRow.routeLabel})` : ""}
                          </div>
                        </div>
                        <div className="jt-kpi-card" style={{ background: overCapCount > 0 ? "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)" : "linear-gradient(135deg, #059669 0%, #065f46 100%)", color: "#fff", padding: "18px 20px" }}>
                          <div style={{ fontSize: "0.72rem", fontWeight: "800", color: overCapCount > 0 ? "#fee2e2" : "#d1fae5", textTransform: "uppercase", letterSpacing: "0.5px" }}>Bus Shortage & Festivals</div>
                          <div style={{ fontSize: "1.35rem", fontWeight: "900", color: "#ffffff", margin: "6px 0 2px 0" }}>
                            {overCapCount > 0 ? `${overCapCount} Days Short on Seats` : "Enough Buses Planned"}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: overCapCount > 0 ? "#fecaca" : "#a7f3d0" }}>{festDaysCount} festival travel days marked</div>
                        </div>
                      </div>

                      <ForecastComparisonChart
                        forecasts={mlList}
                        routeFilter={mlRouteFilter}
                        horizonDays={mlHorizonDays}
                      />
                      <ForecastSecondaryChart
                        forecasts={mlList}
                        routeFilter={mlRouteFilter}
                        horizonDays={mlHorizonDays}
                      />

                      <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.7rem", textAlign: "left" }}>
                          <thead style={{ background: "#ffffff" }}>
                            <tr style={{ borderBottom: "1px solid #e2e8f0" }}>
                              <th style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>Travel Date</th>
                              <th style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>Route</th>
                              <th style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>Festival / Event</th>
                              <th style={{ padding: "8px 6px", textAlign: "right", whiteSpace: "nowrap" }}>Expected</th>
                              <th style={{ padding: "8px 6px", textAlign: "right", whiteSpace: "nowrap" }}>Last Year</th>
                              <th style={{ padding: "8px 6px", textAlign: "right", whiteSpace: "nowrap" }}>vs. Last Yr</th>
                              <th style={{ padding: "8px 6px", textAlign: "center", whiteSpace: "nowrap" }}>Buses (Need/Plan)</th>
                              <th style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>Main Reason</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mlList.slice((getTablePageState("predictive-forecast").page - 1) * getTablePageState("predictive-forecast").rowsPerPage, getTablePageState("predictive-forecast").page * getTablePageState("predictive-forecast").rowsPerPage).map((r) => {
                              const over = (r.busGap || 0) > 0;
                              let festSubLabel = "";
                              if (r.festivalName) {
                                if (r.daysFromFestival === 0) {
                                  festSubLabel = "Festival Day";
                                } else if (r.daysFromFestival < 0) {
                                  const dAbs = Math.abs(r.daysFromFestival);
                                  festSubLabel = `(${dAbs} ${dAbs === 1 ? "day" : "days"} before)`;
                                } else {
                                  festSubLabel = `(${r.daysFromFestival} ${r.daysFromFestival === 1 ? "day" : "days"} after)`;
                                }
                              }
                              return (
                                <tr key={`${r.routeId}-${r.date}`} style={{ borderBottom: "1px solid #f1f5f9", background: r.festivalName ? "#faf5ff" : "#ffffff" }}>
                                  <td style={{ padding: "7px 8px", fontWeight: "700", color: "#1e293b", whiteSpace: "nowrap" }}>
                                    {r.date} <span style={{ color: r.isWeekend ? "#2563eb" : "#64748b", fontSize: "0.7rem" }}>({r.dayOfWeek}{r.isWeekend ? " · Weekend" : ""})</span>
                                  </td>
                                  <td style={{ padding: "7px 8px", fontWeight: "600", color: "#334155", whiteSpace: "nowrap" }}>{r.routeLabel}</td>
                                  <td style={{ padding: "7px 8px" }}>
                                    {r.festivalName ? (
                                      <span style={{ display: "inline-block", background: "#ede9fe", color: "#6d28d9", padding: "3px 8px", borderRadius: "8px", fontSize: "0.68rem", fontWeight: "800", lineHeight: "1.25", textAlign: "center" }}>
                                        <div>{r.festivalName}</div>
                                        <div style={{ fontSize: "0.62rem", fontWeight: "700", opacity: 0.85 }}>{festSubLabel}</div>
                                      </span>
                                    ) : (
                                      <span style={{ color: "#94a3b8", fontSize: "0.72rem" }}>Normal Day</span>
                                    )}
                                  </td>
                                  <td style={{ padding: "9px 10px", textAlign: "right", fontWeight: "900", color: over ? "#dc2626" : "#1e3a8a" }}>
                                    {r.predictedPassengers}
                                  </td>
                                  <td style={{ padding: "9px 10px", textAlign: "right", color: "#475569", fontWeight: "600" }}>
                                    {r.lastYearPassengers}
                                  </td>
                                  <td style={{ padding: "9px 10px", textAlign: "right", fontWeight: "800", color: (r.vsLastYearPct || 0) >= 0 ? "#059669" : "#dc2626" }}>
                                    {(r.vsLastYearPct || 0) >= 0 ? `+${r.vsLastYearPct}% higher` : `${Math.abs(r.vsLastYearPct)}% lower`}
                                  </td>
                                  <td style={{ padding: "9px 10px", textAlign: "center", fontWeight: "700", color: over ? "#dc2626" : "#334155", whiteSpace: "nowrap" }}>
                                    <div>{r.busesNeeded} needed / {r.scheduledBuses} planned</div>
                                    <div style={{ fontSize: "0.68rem", color: over ? "#dc2626" : "#059669", fontWeight: "800" }}>
                                      {over ? `+${r.busGap} Extra Bus Needed` : `${r.capacitySeats} seats capacity (OK)`}
                                    </div>
                                  </td>
                                  <td style={{ padding: "7px 8px", color: "#475569", fontSize: "0.7rem", minWidth: "180px", lineHeight: "1.35" }}>
                                    {r.reasonSummary}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {renderTablePagination("predictive-forecast", mlList.length)}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* Feature 2: Extra-Bus & Reduce-Bus Action Alerts (with Approve / Reject) */}
            {(() => {
              const allAlerts = Array.isArray(fleetAlertsData?.alerts) ? fleetAlertsData.alerts : [];
              const visibleAlerts = alertStatusFilter === "ALL"
                ? allAlerts
                : allAlerts.filter(a => a.status === alertStatusFilter);

              return (
                <div style={{ background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "16px", padding: "22px", marginBottom: "24px", boxShadow: "0 4px 14px rgba(15,23,42,0.03)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", gap: "12px", flexWrap: "wrap" }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: "1.12rem", fontWeight: "900", color: "#0f172a" }}>
                          Extra-Bus &amp; Reduce-Bus Action Alerts
                        </h4>
                        <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "#64748b" }}>
                          Approve dispatches a free reserve bus + assigns a preferred-route driver (or removes an empty low-load trip) directly in PostgreSQL.
                        </p>
                      </div>
                      {visibleAlerts.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setAdminTab("all-action-alerts")}
                          style={{
                            padding: "6px 14px",
                            borderRadius: "999px",
                            border: "1px solid #bfdbfe",
                            background: "#eff6ff",
                            color: "#1d4ed8",
                            fontSize: "0.76rem",
                            fontWeight: "800",
                            cursor: "pointer",
                            whiteSpace: "nowrap"
                          }}
                        >
                          Show More →
                        </button>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", width: "100%", alignItems: "center" }}>
                      {[
                        { id: "PENDING", label: `Pending (${fleetAlertsData?.pendingCount || 0})` },
                        { id: "APPROVED", label: `Approved (${fleetAlertsData?.approvedCount || 0})` },
                        { id: "REJECTED", label: `Rejected (${fleetAlertsData?.rejectedCount || 0})` },
                        { id: "ALL", label: `All (${allAlerts.length})` }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setAlertStatusFilter(tab.id)}
                          style={{
                            padding: "6px 12px", borderRadius: "8px", fontSize: "0.78rem", fontWeight: "800", cursor: "pointer",
                            border: alertStatusFilter === tab.id ? "1px solid #cf2e2e" : "1px solid #cbd5e1",
                            background: alertStatusFilter === tab.id ? "#cf2e2e" : "#f8fafc",
                            color: alertStatusFilter === tab.id ? "#ffffff" : "#334155"
                          }}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {fleetAlertsLoading ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontWeight: "700" }}>
                      Checking route capacity against forecasted passenger demand...
                    </div>
                  ) : visibleAlerts.length === 0 ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1" }}>
                      No {alertStatusFilter === "ALL" ? "" : alertStatusFilter.toLowerCase()} bus alerts for this filter.
                    </div>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "14px" }}>
                      {visibleAlerts.slice(0, 2).map((a) => {
                        const isAdd = a.alertType === "ADD_BUS";
                        const isPending = a.status === "PENDING";
                        const isApproved = a.status === "APPROVED";
                        const busy = decidingAlertKey === a.alertKey;
                        const cardBg = isApproved ? "#f0fdf4" : (a.status === "REJECTED" ? "#f8fafc" : (isAdd ? "#fef2f2" : "#fffbeb"));
                        const cardBorder = isApproved ? "#86efac" : (a.status === "REJECTED" ? "#cbd5e1" : (isAdd ? "#fca5a5" : "#fcd34d"));
                        const accentColor = isApproved ? "#166534" : (a.status === "REJECTED" ? "#475569" : (isAdd ? "#991b1b" : "#92400e"));

                        return (
                          <div key={a.alertKey} style={{ background: cardBg, border: `1.5px solid ${cardBorder}`, borderRadius: "14px", padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}>
                            <div>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                                <span style={{ fontSize: "0.72rem", fontWeight: "900", textTransform: "uppercase", color: accentColor }}>
                                  {a.suggestionTitle}
                                </span>
                                <span style={{
                                  padding: "2px 8px", borderRadius: "999px", fontSize: "0.68rem", fontWeight: "800",
                                  background: isApproved ? "#dcfce7" : (isPending ? "#ffffff" : "#e2e8f0"),
                                  color: accentColor, border: `1px solid ${cardBorder}`
                                }}>
                                  {a.status}
                                </span>
                              </div>
                              <div style={{ fontSize: "0.95rem", fontWeight: "800", color: "#0f172a" }}>
                                {a.routeLabel} · {a.date} ({a.dayOfWeek})
                              </div>
                              <div style={{ fontSize: "0.8rem", color: "#334155", marginTop: "6px", lineHeight: "1.4" }}>
                                <strong>Why:</strong> {a.reasonText}
                              </div>
                              <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: "8px", background: "rgba(255,255,255,0.7)", padding: "8px 10px", borderRadius: "8px" }}>
                                {isAdd ? (
                                  <>
                                    <div><strong>Reserve Bus Ready:</strong> {a.recommendedReserveBus || "Check Pool"} ({a.reserveBusesFreeCount ?? "-"} free)</div>
                                    <div><strong>Suggested Driver:</strong> {a.recommendedDriver || "Check Drivers"} ({a.freePreferredDriversCount ?? "-"} preferred free)</div>
                                  </>
                                ) : (
                                  <div><strong>Expected Load:</strong> {a.predictedPassengers} passengers vs. {a.scheduledCapacity} seats ({a.predictedOccupancyPct}% full)</div>
                                )}
                              </div>
                              {!isPending && a.actionNote && (
                                <div style={{ fontSize: "0.74rem", color: accentColor, fontWeight: "700", marginTop: "8px" }}>
                                  Decision Note: {a.actionNote}
                                </div>
                              )}
                            </div>

                            {isPending && (
                              <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAlertDecision(a, "APPROVE")}
                                  style={{ flex: 1, padding: "9px 12px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                                >
                                  {busy ? "Applying..." : (isAdd ? "✓ Approve & Dispatch Bus" : "✓ Approve & Reduce Bus")}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAlertDecision(a, "REJECT")}
                                  style={{ padding: "9px 14px", background: "#ffffff", color: "#475569", border: "1px solid #cbd5e1", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "800", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                                >
                                  ✕ Reject
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Current demand analysis (Live Telemetry) */}
            <div className="jt-insight-card" style={{ padding: "24px", marginBottom: "24px" }}>
              <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>Current Demand Analysis</h4>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px" }}>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #334155" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Searches</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#0f172a" }}>{totalIntents}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #475569" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Bus Views</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#0f172a" }}>{busViewsVal}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #6366f1" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Seat Selections</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#0f172a" }}>{seatSelectionsVal}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #059669" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#059669", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Successful Bookings</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#059669" }}>{successfulBookingsVal}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #dc2626" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#dc2626", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Failed Bookings</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#dc2626" }}>{failedBookingsVal}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #0ea5e9" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Passenger Count</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#1e293b" }}>{passengerCountVal}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #10b981" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Revenue</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#1e293b" }}>₹{revenueVal.toLocaleString()}</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #d97706" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Occupancy</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#d97706" }}>{avgOccupancyVal}%</span>
                </div>
                <div className="jt-pricing-kpi" style={{ borderTop: "3px solid #2563eb" }}>
                  <span style={{ display: "block", fontSize: "0.7rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" }}>Conversion Rate</span>
                  <span style={{ fontSize: "1.4rem", fontWeight: "900", color: "#2563eb" }}>{conversionRateVal}%</span>
                </div>
              </div>
            </div>

            {/* Passenger Behaviour Analytics */}
            <div style={{ background: "#ffffff", padding: "24px", borderRadius: "16px", border: "1.5px solid #cbd5e1", marginBottom: "24px" }}>
              <h4 style={{ margin: "0 0 16px 0", fontSize: "1rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>Passenger Behaviour Analytics & Alerts</h4>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "20px" }}>
                <div>
                  <h5 style={{ margin: "0 0 12px 0", fontSize: "0.85rem", fontWeight: "800", color: "#475569" }}>Conversion Funnel Telemetry</h5>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Today's Searches</span>
                      <strong style={{ fontSize: "0.85rem", color: "#1e293b" }}>{todaySearches}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Seat Selection</span>
                      <strong style={{ fontSize: "0.85rem", color: "#1e293b" }}>{seatSelection}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Successful Bookings</span>
                      <strong style={{ fontSize: "0.85rem", color: "#059669" }}>{successfulBookings}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Cancelled Tickets</span>
                      <strong style={{ fontSize: "0.85rem", color: "#dc2626" }}>{cancelledTickets}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Payment Timeout</span>
                      <strong style={{ fontSize: "0.85rem", color: "#d97706" }}>{paymentTimeout}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "6px" }}>
                      <span style={{ fontSize: "0.82rem", color: "#64748b" }}>Abandoned Journeys</span>
                      <strong style={{ fontSize: "0.85rem", color: "#4f46e5" }}>{abandonedJourneys}</strong>
                    </div>
                  </div>
                </div>

                <div style={{ borderLeft: "2px solid #e2e8f0", paddingLeft: "24px" }}>
                  <h5 style={{ margin: "0 0 12px 0", fontSize: "0.85rem", fontWeight: "800", color: "#475569" }}>Passenger Behavioral Metrics</h5>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#64748b" }}>Search Conv. Rate</span>
                      <strong style={{ fontSize: "1.05rem", color: "#166534" }}>{searchConversionRate}%</strong>
                    </div>
                    <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#64748b" }}>Booking Conv. Rate</span>
                      <strong style={{ fontSize: "1.05rem", color: "#166534" }}>{bookingConversionRate}%</strong>
                    </div>
                    <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#64748b" }}>Cancellation Rate</span>
                      <strong style={{ fontSize: "1.05rem", color: "#c2410c" }}>{cancellationRate}%</strong>
                    </div>
                    <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#64748b" }}>Timeout Rate</span>
                      <strong style={{ fontSize: "1.05rem", color: "#c2410c" }}>{paymentTimeoutRate}%</strong>
                    </div>
                    <div style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0", gridColumn: "span 2" }}>
                      <span style={{ display: "block", fontSize: "0.68rem", color: "#64748b" }}>Abandonment Rate</span>
                      <strong style={{ fontSize: "1.05rem", color: "#4338ca" }}>{abandonmentRate}%</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dynamic Charts Section */}
            <LiveActivityTrendsSection dailyAggregatedList={dailyAggregatedList} />
      </div>
    );
  })()}
      
        </div>
      </div>
      
      {cancelingBus && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "400px", border: "1.5px solid #e2e8f0" }}>
            <h3 style={{ margin: "0 0 5px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Cancel Trip</h3>
            <p style={{ fontSize: "0.85rem", color: "#64748b", margin: "0 0 20px 0" }}>{cancelingBus.name}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Date of Trip</label>
                <input type="date" value={cancelBusDate} onChange={e => setCancelBusDate(e.target.value)} required style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }} />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "5px" }}>Reason for Cancellation</label>
                <input type="text" value={cancelBusReason} onChange={e => setCancelBusReason(e.target.value)} required placeholder="e.g., Technical issue, Bad weather" style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", boxSizing: "border-box" }} />
              </div>
              <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                <button type="button" onClick={() => setCancelingBus(null)} style={{ flex: 1, padding: "10px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: "8px", cursor: "pointer", fontWeight: "700", color: "#475569" }}>Back</button>
                <button type="button" onClick={handleConfirmCancelTrip} style={{ flex: 1, padding: "10px", background: "#cf2e2e", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "700", color: "#ffffff" }}>Confirm Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmModal.show && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "400px", border: "1.5px solid #e2e8f0", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <div style={{ background: "#fee2e2", padding: "10px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.5">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <h3 style={{ margin: 0, color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.2rem", fontWeight: "800" }}>Confirm Action</h3>
            </div>
            <p style={{ fontSize: "0.95rem", color: "#475569", margin: "0 0 24px 0", lineHeight: "1.5", fontWeight: "600" }}>
              {confirmModal.message}
            </p>
            <div style={{ display: "flex", gap: "12px" }}>
              <button 
                type="button" 
                onClick={() => setConfirmModal({ show: false, message: "", onConfirm: null })} 
                style={{ flex: 1, padding: "12px", background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "10px", cursor: "pointer", fontWeight: "700", color: "#64748b", fontSize: "0.9rem" }}
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={() => {
                  if (confirmModal.onConfirm) confirmModal.onConfirm();
                }} 
                style={{ flex: 1, padding: "12px", background: "#dc2626", border: "none", borderRadius: "10px", cursor: "pointer", fontWeight: "700", color: "#ffffff", fontSize: "0.9rem", boxShadow: "0 4px 12px rgba(220, 38, 38, 0.2)" }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
