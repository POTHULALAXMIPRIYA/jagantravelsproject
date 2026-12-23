import React, { useState, useEffect, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { UserContext } from "../../context/UserContext.jsx";
import axios from "axios";
import { API_BASE_URL } from "../../services/api.js";

import "./JaganTravels.css";
import AdminDashboard from "./AdminDashboard";
import customerSupportImage from "../../assets/customer_support.png";
import jaganBusExterior from "../../assets/jagan_bus_exterior.png";
import busInteriorSingleBerth from "../../assets/bus_interior_single_berth.png";
import busInteriorSleeper2 from "../../assets/bus_interior_sleeper_2.png";
import busInteriorSleeper3 from "../../assets/bus_interior_sleeper_3.png";
import { generateTicketPdf } from "../../utils/ticketPdfGenerator";

console.log("******** DASHBOARD LOADED FROM THIS FILE ********");

const MOCK_BUS_IMAGES = [
  { src: jaganBusExterior, title: "Jagan Travels Premium Sleeper Bus", tag: "Primo" },
  { src: busInteriorSingleBerth, title: "Comfortable Single Berth Layout", tag: "Interior" },
  { src: busInteriorSleeper2, title: "Premium Double Berth Cabin", tag: "Cabin" },
  { src: busInteriorSleeper3, title: "Luxury Hybrid Seating + Sleeper", tag: "Layout" }
];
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

const getRelativeTime = (dateStr) => {
  if (!dateStr) return "";
  let normalized = dateStr;
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    if (parts[0].length !== 4) {
      normalized = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }
  const dateObj = new Date(normalized);
  if (isNaN(dateObj.getTime())) return dateStr;
  
  const now = new Date();
  now.setHours(0,0,0,0);
  dateObj.setHours(0,0,0,0);
  
  const diffTime = now - dateObj;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  }
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  }
  const years = Math.floor(diffDays / 365);
  return `${years} ${years === 1 ? 'year' : 'years'} ago`;
};



const getDisplaySeatLabel = (seatName) => {
  const parts = seatName.split("-");
  if (parts.length < 2) return seatName;
  const prefix = parts[0]; 
  const colLetter = parts[1][0]; 
  const rowNum = parseInt(parts[1].slice(1), 10); 
  
  let index = 0;
  if (colLetter === "A") index = (rowNum - 1) * 3 + 1;
  else if (colLetter === "C") index = (rowNum - 1) * 3 + 2;
  else if (colLetter === "D") index = (rowNum - 1) * 3 + 3;
  
  return `${prefix.toUpperCase()}${index}`;
};

const getSiblingSeatName = (seatName) => {
  if (seatName.endsWith("A")) return null;
  const parts = seatName.split("-");
  if (parts.length < 2) return null;
  const prefix = parts[0]; 
  const colLetter = parts[1][0]; 
  const rowNum = parts[1].slice(1);
  if (colLetter === "A") return null;
  if (colLetter === "C") return `${prefix}-D${rowNum}`;
  if (colLetter === "D") return `${prefix}-C${rowNum}`;
  return null;
};

const getSeatGender = (busId, seatName) => {
  const hash =
    (busId * 7 +
      seatName.charCodeAt(seatName.length - 1) * 3 +
      (seatName.charCodeAt(2) || 0) * 2) %
    10;
  if (hash === 0 || hash === 2 || hash === 5) return "female";
  if (hash === 1 || hash === 3 || hash === 6) return "male";
  return "general";
};

const getAllBookings = () => {
  const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
  let allBookings = [];
  const visited = new Set();
  
  (users || []).forEach(u => {
    const userBookings = JSON.parse(localStorage.getItem(`jt_bookings_${u.mobile}`) || "[]") || [];
    (userBookings || []).forEach(b => {
      const key = `${b.busName}-${b.date}-${b.seat}-${b.passengerName}`;
      if (!visited.has(key)) {
        visited.add(key);
        allBookings.push(b);
      }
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

  return allBookings;
};

const SeaterSVG = ({ gender, status }) => {
  let strokeColor = "#059669"; 
  if (gender === "female") strokeColor = "#ec4899"; 
  else if (gender === "female-reserved") strokeColor = "#d946ef"; 
  else if (gender === "male") strokeColor = "#3b82f6"; 
  else if (gender === "general") strokeColor = "#059669"; 
  
  let fillBg = "none";
  let uStroke = strokeColor;
  let opacity = 1.0;
  
  if (status === "selected") {
    strokeColor = "#059669"; 
    fillBg = "#059669";
    uStroke = "#ffffff";
  } else if (status === "booked") {
    fillBg = strokeColor;
    uStroke = "#ffffff";
  }
  
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      style={{ opacity, display: "block" }}
    >
      <path
        d="M 6 3 L 18 3 A 3 3 0 0 1 21 6 L 21 10 L 23 10 L 23 21 A 2 2 0 0 1 21 23 L 3 23 A 2 2 0 0 1 1 21 L 1 10 L 3 10 L 3 6 A 3 3 0 0 1 6 3 Z"
        stroke={strokeColor}
        strokeWidth="2"
        fill={fillBg}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      
      <path
        d="M 4 10 L 4 19 A 2 2 0 0 0 6 21 L 18 21 A 2 2 0 0 0 20 19 L 20 10"
        stroke={uStroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};


// Static MOCK_BUSES removed. Replaced with buses fetched from Spring Boot API.

// Removed hardcoded CITIES array to fetch dynamically from API

const MOCK_BOARDING_POINTS = {
  Chennai: [
    { name: "Koyambedu Omni Bus Terminus", timeOffset: 0, details: "Platform 4, Jagan Travels Office" },
    { name: "Ashok Pillar", timeOffset: 15, details: "In front of Jagan Travels office" },
    { name: "Guindy Kathipara Flyover", timeOffset: 30, details: "Jagan Travels pick-up point near flyover" },
    { name: "Velachery Junction", timeOffset: 40, details: "Near Jagan Travels Office, Velachery" },
    { name: "Tambaram MEPZ Gate", timeOffset: 55, details: "Near MEPZ main entrance gate" },
    { name: "Porur Toll Plaza", timeOffset: 70, details: "Toll plaza pick-up point" },
    { name: "Maduravoyal Bypass", timeOffset: 80, details: "Near Maduravoyal flyover service road" }
  ],
  Bangalore: [
    { name: "Majestic", timeOffset: 0, details: "Jagan Travels office, near Majestic Bus Stand" },
    { name: "Silk Board Junction", timeOffset: 15, details: "Beside Silk Board flyover pick-up point" },
    { name: "Bellandur Junction", timeOffset: 25, details: "Near Bellandur pedestrian flyover" },
    { name: "Marathahalli", timeOffset: 35, details: "Jagan Travels Office, Marathahalli" },
    { name: "Electronic City", timeOffset: 50, details: "Near Toll Plaza gate" },
    { name: "KR Puram Railway Station", timeOffset: 65, details: "Opposite KR Puram Railway station" },
    { name: "Tin Factory", timeOffset: 75, details: "Under the flyover pick-up point" },
    { name: "Hebbal", timeOffset: 90, details: "Opposite Hebbal petrol bunk" }
  ],
  Coimbatore: [
    { name: "Gandhipuram", timeOffset: 0, details: "Jagan Travels Head Office, Gandhipuram" },
    { name: "Omni Bus Stand", timeOffset: 15, details: "Platform 3, Omni Bus Stand" },
    { name: "Pilamedu", timeOffset: 30, details: "Near PSG Tech college entrance" },
    { name: "Hope College", timeOffset: 40, details: "Hopes Junction bus stop" },
    { name: "Singanallur", timeOffset: 55, details: "Opposite Singanallur Bus Stand" },
    { name: "Sulur Bypass", timeOffset: 70, details: "Sulur Bypass highway pick-up" }
  ],
  Madurai: [
    { name: "Mattuthavani Bus Stand", timeOffset: 0, details: "Jagan Travels shop, Omni Bus Terminus" },
    { name: "Periyar Bus Stand", timeOffset: 20, details: "Opposite Main Entrance" },
    { name: "Arapalayam Bus Stand", timeOffset: 40, details: "Jagan Travels boarding bay" },
    { name: "Madurai Kamaraj University Gate", timeOffset: 55, details: "Kamaraj University main entrance gate" },
    { name: "Thirumangalam Toll Plaza", timeOffset: 70, details: "Near Thirumangalam Toll plaza" }
  ],
  Trichy: [
    { name: "Central Bus Stand", timeOffset: 0, details: "Near Jagan Travels booking counter" },
    { name: "Chatram Bus Stand", timeOffset: 20, details: "Opposite main gate" },
    { name: "Thuvakudi Bypass", timeOffset: 35, details: "Thuvakudi highway corner" },
    { name: "NIT Trichy Gate", timeOffset: 50, details: "National Institute of Technology main gate" },
    { name: "Samayapuram Toll", timeOffset: 65, details: "Near Samayapuram Toll Gate" }
  ],
  Hyderabad: [
    { name: "Balanagar Metro Station", timeOffset: 0, details: "In front Honda Showroom, Near Hp Petrol, Towards Kukatpally" },
    { name: "Kukatpally Metro Station", timeOffset: 5, details: "Near Omni Hospital, Below kukatpally metro station, Metro Pillar: 800, Towards KPHB" },
    { name: "Vivekananda Nagar", timeOffset: 10, details: "In Front of Ramdev Hospital, Towards Miyapur" },
    { name: "KPHB Colony Metro Station", timeOffset: 15, details: "Near Remedy Hospital, FOOT OVER BRIDGE, Towards JNTU" },
    { name: "JNTU Metro", timeOffset: 20, details: "JNTU Metro, Pillar No: 705" },
    { name: "Nizampet", timeOffset: 25, details: "Metro Pillar A 677, Near RainBow Hospital Towards kukatpally" },
    { name: "Miyapur Allwyn X Road", timeOffset: 35, details: "Near Allwyn X Road flyover pillar" },
    { name: "Gachibowli Jagan Travels Office", timeOffset: 50, details: "Near Gachibowli flyover pick-up point" },
    { name: "Ameerpet", timeOffset: 65, details: "Near Ameerpet Metro station" },
    { name: "SR Nagar", timeOffset: 75, details: "Opposite SR Nagar bus stop" }
  ],
  Salem: [
    { name: "Salem New Bus Stand", timeOffset: 0, details: "Jagan Travels boarding bay" },
    { name: "AVR Roundana", timeOffset: 15, details: "Near AVR Roundana pick-up point" },
    { name: "Kondalampatti Bypass", timeOffset: 30, details: "Near flyover entrance" },
    { name: "Sankagiri Toll Plaza", timeOffset: 45, details: "Near Sankagiri Highway toll plaza" }
  ]
};

const MOCK_DROPPING_POINTS = {
  Chennai: [
    { name: "Porur Toll Plaza", timeOffset: -70, details: "Toll plaza dropping point" },
    { name: "Maduravoyal Bypass", timeOffset: -60, details: "Near Maduravoyal flyover" },
    { name: "Tambaram MEPZ Gate", timeOffset: -50, details: "Near MEPZ main entrance gate" },
    { name: "Guindy Kathipara Flyover", timeOffset: -30, details: "Jagan Travels dropping point near flyover" },
    { name: "Ashok Pillar", timeOffset: -15, details: "In front of Jagan Travels office" },
    { name: "Koyambedu Omni Bus Terminus", timeOffset: 0, details: "Platform 4, Jagan Travels Office" }
  ],
  Bangalore: [
    { name: "Devanahalli Bypass", timeOffset: -35, details: "Infront Of Srinidhi Vaibhava Hotel" },
    { name: "BIAL Toll Gate", timeOffset: -25, details: "After Toll Plaza" },
    { name: "Bangalore International Airport", timeOffset: -20, details: "Devanahalli Toll Plaza, Opposite Sree Krishna Sagar Restaurant" },
    { name: "Yelahanka", timeOffset: -10, details: "Yelahanka coffee day, next to mahindra showroom" },
    { name: "Hebbal", timeOffset: -5, details: "Hebbal Bus stop Infront of Esteem Mall" },
    { name: "Nagavara", timeOffset: 0, details: "Manyata Tech Park Bus Stop" },
    { name: "Majestic", timeOffset: 15, details: "Majestic Jagan Travels Dropping point" },
    { name: "Silk Board Junction", timeOffset: 30, details: "Silk board dropping point" },
    { name: "Electronic City", timeOffset: 45, details: "Electronic City Toll exit point" }
  ],
  Coimbatore: [
    { name: "Sulur Bypass", timeOffset: -70, details: "Sulur Bypass highway dropping point" },
    { name: "Singanallur", timeOffset: -45, details: "Opposite Singanallur Bus Stand" },
    { name: "Hope College", timeOffset: -35, details: "Hope College Junction" },
    { name: "Pilamedu", timeOffset: -25, details: "Near PSG Tech college" },
    { name: "Omni Bus Stand", timeOffset: -10, details: "Platform 3, Omni Bus Stand" },
    { name: "Gandhipuram", timeOffset: 0, details: "Jagan Travels Head Office, Gandhipuram" }
  ],
  Madurai: [
    { name: "Thirumangalam Toll Plaza", timeOffset: -55, details: "Near Thirumangalam Toll plaza" },
    { name: "Arapalayam Bus Stand", timeOffset: -35, details: "Jagan Travels dropping bay" },
    { name: "Periyar Bus Stand", timeOffset: -15, details: "Opposite Main Entrance" },
    { name: "Mattuthavani Bus Stand", timeOffset: 0, details: "Jagan Travels shop, Omni Bus Terminus" }
  ],
  Trichy: [
    { name: "Samayapuram Toll", timeOffset: -50, details: "Near Samayapuram Toll Gate" },
    { name: "NIT Trichy Gate", timeOffset: -35, details: "National Institute of Technology main gate" },
    { name: "Chatram Bus Stand", timeOffset: -15, details: "Opposite main gate" },
    { name: "Central Bus Stand", timeOffset: 0, details: "Near Jagan Travels booking counter" }
  ],
  Hyderabad: [
    { name: "SR Nagar", timeOffset: -65, details: "SR Nagar bus stop dropping point" },
    { name: "Ameerpet", timeOffset: -55, details: "Near Ameerpet metro station" },
    { name: "Gachibowli Jagan Travels Office", timeOffset: -45, details: "Gachibowli flyover drop-off" },
    { name: "Miyapur Allwyn X Road", timeOffset: -35, details: "Near Allwyn X Road" },
    { name: "Nizampet", timeOffset: -25, details: "Metro Pillar A 677, Near RainBow Hospital" },
    { name: "JNTU Metro", timeOffset: -20, details: "JNTU Metro, Pillar No: 705" },
    { name: "KPHB Colony Metro Station", timeOffset: -15, details: "Near Remedy Hospital" },
    { name: "Vivekananda Nagar", timeOffset: -10, details: "In Front of Ramdev Hospital" },
    { name: "Kukatpally Metro Station", timeOffset: -5, details: "Near Omni Hospital" },
    { name: "Balanagar Metro Station", timeOffset: 0, details: "In front Honda Showroom" }
  ],
  Salem: [
    { name: "Sankagiri Toll Plaza", timeOffset: -45, details: "Near Sankagiri Highway toll plaza" },
    { name: "Kondalampatti Bypass", timeOffset: -30, details: "Near flyover entrance" },
    { name: "AVR Roundana", timeOffset: -15, details: "Near AVR Roundana dropping point" },
    { name: "Salem New Bus Stand", timeOffset: 0, details: "Jagan Travels dropping bay" }
  ]
};

const calculateTimeStr = (baseTime, offsetMinutes) => {
  if (!baseTime) return "";
  const [h, m] = baseTime.split(":").map(Number);
  let totalMinutes = h * 60 + m + offsetMinutes;
  if (totalMinutes < 0) totalMinutes += 24 * 60;
  totalMinutes %= 24 * 60;
  const nh = Math.floor(totalMinutes / 60);
  const nm = totalMinutes % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
};

const getBoardingPointsForCity = (city, depTime) => {
  const points = MOCK_BOARDING_POINTS[city] || [
    { name: `${city} City Center`, timeOffset: 0, details: "Main boarding point" },
    { name: `${city} Bypass`, timeOffset: 20, details: "Bypass highway junction" }
  ];
  return points.map(pt => ({
    ...pt,
    time: calculateTimeStr(depTime, pt.timeOffset)
  }));
};

const getDroppingPointsForCity = (city, arrTime) => {
  const points = MOCK_DROPPING_POINTS[city] || [
    { name: `${city} Highway drop`, timeOffset: -20, details: "Highway junction" },
    { name: `${city} Main terminus`, timeOffset: 0, details: "Central destination drop" }
  ];
  return points.map(pt => ({
    ...pt,
    time: calculateTimeStr(arrTime, pt.timeOffset)
  }));
};

const calculatePointDate = (searchDate, depTime, pointTime) => {
  if (!searchDate || !depTime || !pointTime) return "";
  const [depH, depM] = depTime.split(":").map(Number);
  const [ptH, ptM] = pointTime.split(":").map(Number);
  
  const depMinutes = depH * 60 + depM;
  const ptMinutes = ptH * 60 + ptM;
  
  const dateObj = new Date(searchDate);
  if (ptMinutes < depMinutes) {
    dateObj.setDate(dateObj.getDate() + 1);
  }
  
  return dateObj.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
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

const CHAT_FAQS = [
  {
    keywords: ["track", "location", "gps", "live", "where is", "live track", "tracking"],
    q: "Can I track the location of my booked bus online?",
    a: "Yes, you can track your bus live using our GPS tracking system. A tracking link will be sent to your registered mobile number and email before the trip starts, or you can track it directly through this dashboard."
  },
  {
    keywords: ["advantages", "advantage", "why jagan", "benefit", "benefits", "features"],
    q: "What are the advantages of bus ticket booking with Jagan Travels?",
    a: "Jagan Travels offers premium amenities (Wi-Fi, charging ports, water bottles), assured lady safety seating constraints, real-time live tracking, and an extensive network of on-time routes across South India."
  },
  {
    keywords: ["online booking", "why online", "why book online", "advantage of online", "book online"],
    q: "Why book bus tickets online on Jagan Travels?",
    a: "Booking online is faster, secures your preferred seats, and gives you access to exclusive discount coupons like JAGAN50, WELCOME100, and free lady-safety reservation protections."
  },
  {
    keywords: ["account", "register", "signup", "sign up", "create account", "login", "log in"],
    q: "Do I need to create an account to book bus tickets?",
    a: "Yes, creating an account helps you manage bookings easily, save passenger information for quick checkouts, track refunds, and access your Jagan Travels Wallet."
  },
  {
    keywords: ["lady safety", "lady", "female", "women", "double seat", "constraint", "girl", "seat safety", "lady seat"],
    q: "How does the Lady Safety double-seat constraint work?",
    a: "When a female passenger reserves a seat, the adjacent seat (in double seat layouts) is automatically locked for female passengers only. This ensures maximum comfort and safety for our female travellers."
  },
  {
    keywords: ["change boarding", "change drop", "change point", "boarding point", "dropping point", "change location", "boarding point change"],
    q: "Can I change my boarding point or drop point after booking?",
    a: "Yes, you can request a boarding/dropping point change up to 8 hours before the scheduled departure time by contacting our 24/7 customer support team."
  },
  {
    keywords: ["print", "printed", "hard copy", "paper", "show conductor", "printout"],
    q: "Is it mandatory to carry a printed copy of the ticket?",
    a: "No, carrying a printed copy is not mandatory. You can simply show the SMS ticket or the ticket PDF on your mobile device to our conductor before boarding."
  },
  {
    keywords: ["lose", "lost", "retrieve", "find ticket", "lost ticket", "no ticket", "don't have ticket", "cannot find ticket"],
    q: "What should I do if I lose my ticket details?",
    a: "You can retrieve your booking details easily by navigating to the 'My Bookings' tab on this dashboard, or search using your booking ID and email."
  },
  {
    keywords: ["payment", "pay", "upi", "card", "net banking", "options", "gpay", "phonepe", "paytm", "netbanking"],
    q: "What payment options are available for booking online?",
    a: "We support multiple payment methods including UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, Net Banking, and your Jagan Travels Wallet."
  },
  {
    keywords: ["secure", "security", "safe payment", "safe card", "ssl", "safe"],
    q: "Is my payment information secure on Jagan Travels?",
    a: "Yes, all transactions are processed through highly secure payment gateways with 256-bit SSL encryption. We do not store your CVV or card PIN."
  },
  {
    keywords: ["wallet", "jagan wallet", "cashback", "balance"],
    q: "What is Jagan Travels Wallet?",
    a: "The Jagan Travels Wallet allows you to store money for instant bookings and receive refund amounts immediately upon cancellation without waiting for bank processing."
  },
  {
    keywords: ["deducted", "failed payment", "payment failed", "failed", "money deducted", "transaction failed", "did not book", "money cut", "amount deducted"],
    q: "My payment was deducted but the ticket was not booked. What should I do?",
    a: "Don't worry. If a transaction fails, the deducted amount is automatically refunded to your original payment mode within 5-7 business days."
  },
  {
    keywords: ["cancel", "cancle", "reschedule", "cancellation", "online cancellation", "change ticket", "cancel ticket"],
    q: "Can I cancel or reschedule my booking online?",
    a: "Yes, you can manage your bookings directly from the 'My Bookings' tab. Cancellations made 24 hours prior to departure are eligible for a 100% refund."
  },
  {
    keywords: ["refund amount", "refund percentage", "refund policy", "how much refund", "charge", "charges", "cancellation charge"],
    q: "How much refund will I get upon cancellation?",
    a: "Refunds depend on the time of cancellation: 100% refund for cancellations >24 hours before departure; 50% refund for cancellations between 12-24 hours; and no refund for cancellations less than 12 hours before departure."
  },
  {
    keywords: ["refund time", "refund duration", "how long refund", "refund delay", "receive refund", "refund status", "refund speed"],
    q: "How long does it take to get a refund?",
    a: "UPI and Wallet refunds are initiated instantly. Credit/Debit card and Net Banking refunds usually take 5-7 working days to reflect in your bank account."
  },
  {
    keywords: ["cancel rescheduled", "cancel reschedule", "reschedule cancel"],
    q: "Can I cancel a rescheduled ticket?",
    a: "Yes, rescheduled tickets can be cancelled, but they are subject to standard cancellation charges calculated from the original departure time."
  }
];

const findFaqAnswer = (text) => {
  const normalized = text.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "").trim();
  let bestMatch = null;
  let maxMatches = 0;

  for (const faq of CHAT_FAQS) {
    if (normalized.includes(faq.q.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "").trim())) {
      return faq.a;
    }

    let matchCount = 0;
    for (const keyword of faq.keywords) {
      if (normalized.includes(keyword)) {
        matchCount += keyword.split(" ").length; 
      }
    }

    if (matchCount > maxMatches) {
      maxMatches = matchCount;
      bestMatch = faq;
    }
  }

  if (maxMatches > 0 && bestMatch) {
    return bestMatch.a;
  }
  return null;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { loggedInUser, setLoggedInUser } = useContext(UserContext);
  const [buses, setBuses] = useState([]);

  useEffect(() => {
    setBuses([]);
  }, []);

  // ADDED: State to store cities dynamically
  const [cities, setCities] = useState([]);

  // ADDED: useEffect to fetch cities when Dashboard loads
  useEffect(() => {
    const fetchCities = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/cities`);
        if (!response.ok) {
          throw new Error("Failed to fetch cities");
        }
        const data = await response.json();
        console.log("API Response:", data);
        setCities(data || []);
      } catch (error) {
        console.error("Error fetching cities:", error);
        setCities([]);
      }
    };
    fetchCities();
  }, []);

  useEffect(() => {
    console.log("Cities State:", cities);
  }, [cities]);

  const [selectedStory, setSelectedStory] = useState(null);
  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);

  useEffect(() => {
    if (!selectedStory) {
      setStoryProgress(0);
      setCurrentStoryIndex(0);
      return;
    }

    const duration = 8000; // 8 seconds per media slide
    const intervalTime = 100; // tick every 100ms
    const totalSteps = duration / intervalTime;
    let currentStep = 0;

    const interval = setInterval(() => {
      currentStep += 1;
      const pct = (currentStep / totalSteps) * 100;
      setStoryProgress(Math.min(pct, 100));

      if (currentStep >= totalSteps) {
        const nextIndex = currentStoryIndex + 1;
        if (nextIndex < (selectedStory.uploadedImages || []).length) {
          setCurrentStoryIndex(nextIndex);
          setStoryProgress(0);
          currentStep = 0;
        } else {
          setSelectedStory(null);
          setCurrentStoryIndex(0);
          setStoryProgress(0);
        }
      }
    }, intervalTime);

    return () => clearInterval(interval);
  }, [selectedStory, currentStoryIndex]);

  const handleNextStorySlide = (e) => {
    if (e) e.stopPropagation();
    if (!selectedStory) return;
    const nextIndex = currentStoryIndex + 1;
    if (nextIndex < (selectedStory.uploadedImages || []).length) {
      setCurrentStoryIndex(nextIndex);
      setStoryProgress(0);
    } else {
      setSelectedStory(null);
      setCurrentStoryIndex(0);
      setStoryProgress(0);
    }
  };

  const handlePrevStorySlide = (e) => {
    if (e) e.stopPropagation();
    if (!selectedStory) return;
    const prevIndex = currentStoryIndex - 1;
    if (prevIndex >= 0) {
      setCurrentStoryIndex(prevIndex);
      setStoryProgress(0);
    } else {
      setStoryProgress(0);
    }
  };
  // tripReviews is a dict keyed by bookingId, loaded from the backend
  const [tripReviews, setTripReviews] = useState({});

  // Load reviews from backend whenever the logged-in user changes
  React.useEffect(() => {
    if (loggedInUser) {
      const userId = loggedInUser.id || loggedInUser.userId;
      if (userId) {
        axios.get(`/api/reviews/user/${userId}`)
          .then(res => {
            const dict = {};
            (res.data || []).forEach(r => {
              dict[r.bookingId] = { ...r, submitted: true };
            });
            setTripReviews(dict);
          })
          .catch(() => setTripReviews({}));
      }
    }
  }, [loggedInUser]);

  // Top 2 reviews for the home page – fetched from the backend
  const [homePageReviews, setHomePageReviews] = useState([]);
  React.useEffect(() => {
    axios.get('/api/reviews/top')
      .then(res => setHomePageReviews(res.data || []))
      .catch(() => setHomePageReviews([]));
  }, []);
  const [activeRatings, setActiveRatings] = useState({});
  const [activeComments, setActiveComments] = useState({});


  const OFFERS = [
    { code: "JAGAN50", discount: "₹50 OFF", title: "Flat Discount", desc: "Flat ₹50 discount on any bus booking", bg: "linear-gradient(135deg, #f0f2fe 0%, #e0e4fa 100%)", color: "#2e3b82", border: "rgba(111, 126, 213, 0.4)", badgeBg: "rgba(111, 126, 213, 0.12)" },
    { code: "WELCOME100", discount: "₹100 OFF", title: "First Ride Offer", desc: "Save ₹100 on your first booking with Jagan Travels", bg: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)", color: "#065f46", border: "rgba(16, 185, 129, 0.4)", badgeBg: "rgba(16, 185, 129, 0.12)" },
    { code: "FESTIVE200", discount: "₹200 OFF", title: "Festival Special", desc: "Special festival offer! Save ₹200 on premium seats", bg: "linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)", color: "#9f1239", border: "rgba(225, 29, 72, 0.4)", badgeBg: "rgba(225, 29, 72, 0.12)" },
    { code: "WOMEN", discount: "₹100 OFF", title: "Women's Day Special", desc: "Flat ₹100 discount for women passenger safety bookings", bg: "linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)", color: "#9d174d", border: "rgba(219, 39, 119, 0.4)", badgeBg: "rgba(219, 39, 119, 0.12)" },
    { code: "SUPER300", discount: "₹300 OFF", title: "Mega Saver", desc: "Save ₹300 on bookings above ₹1500", bg: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)", color: "#5b21b6", border: "rgba(124, 58, 237, 0.4)", badgeBg: "rgba(124, 58, 237, 0.12)" },
    { code: "WEEKEND150", discount: "₹150 OFF", title: "Weekend getaway", desc: "Special weekend offer! Save ₹150 on your booking", bg: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)", color: "#92400e", border: "rgba(217, 119, 6, 0.4)", badgeBg: "rgba(217, 119, 6, 0.12)" }
  ];


  const [searchParams, setSearchParams] = useState({
    from: "",
    to: "",
    sourceCity: "",
    boardingPoint: "",
    destinationCity: "",
    droppingPoint: "",
    date: new Date().toISOString().split("T")[0]
  });

  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [fromSuggestions, setFromSuggestions] = useState([]);
  const [toSuggestions, setToSuggestions] = useState([]);
  const [showFromList, setShowFromList] = useState(false);
  const [showToList, setShowToList] = useState(false);
  const [highlightedFromIdx, setHighlightedFromIdx] = useState(-1);
  const [highlightedToIdx, setHighlightedToIdx] = useState(-1);

  const [loadingFrom, setLoadingFrom] = useState(false);
  const [loadingTo, setLoadingTo] = useState(false);
  const [errorFrom, setErrorFrom] = useState(false);
  const [errorTo, setErrorTo] = useState(false);

  const fromCache = useRef({});
  const toCache = useRef({});

  // 4. Click Outside implementation
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest("#search-from-container")) {
        setShowFromList(false);
      }
      if (!e.target.closest("#search-to-container")) {
        setShowToList(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 6. Auto Scroll implementation
  useEffect(() => {
    if (showFromList && highlightedFromIdx >= 0) {
      const dropdown = document.querySelector("#search-from-container .jt-autocomplete-dropdown");
      if (dropdown) {
        const items = dropdown.querySelectorAll("[data-index]");
        const activeItem = items[highlightedFromIdx];
        if (activeItem) {
          activeItem.scrollIntoView({ block: "nearest" });
        }
      }
    }
  }, [highlightedFromIdx, showFromList]);

  useEffect(() => {
    if (showToList && highlightedToIdx >= 0) {
      const dropdown = document.querySelector("#search-to-container .jt-autocomplete-dropdown");
      if (dropdown) {
        const items = dropdown.querySelectorAll("[data-index]");
        const activeItem = items[highlightedToIdx];
        if (activeItem) {
          activeItem.scrollIntoView({ block: "nearest" });
        }
      }
    }
  }, [highlightedToIdx, showToList]);

  const getFlatSuggestions = (suggestions) => {
    const flat = [];
    (suggestions || []).forEach(group => {
      const cityName = group.city;
      (group.points || []).forEach(pt => {
        flat.push({
          type: pt.type,
          city: cityName,
          name: pt.name,
          label: pt.type === "CITY" ? cityName : `${pt.name}, ${cityName}`
        });
      });
    });
    return flat;
  };

  const handleFromSelect = (selected) => {
    if (selected.type === "CITY") {
      setSearchParams(prev => ({ ...prev, from: selected.city, sourceCity: selected.city, boardingPoint: "" }));
      setFromInput(selected.city);
    } else {
      setSearchParams(prev => ({ ...prev, from: `${selected.name}, ${selected.city}`, sourceCity: selected.city, boardingPoint: selected.name }));
      setFromInput(`${selected.name}, ${selected.city}`);
    }
    setShowFromList(false);
  };

  const handleToSelect = (selected) => {
    if (selected.type === "CITY") {
      setSearchParams(prev => ({ ...prev, to: selected.city, destinationCity: selected.city, droppingPoint: "" }));
      setToInput(selected.city);
    } else {
      setSearchParams(prev => ({ ...prev, to: `${selected.name}, ${selected.city}`, destinationCity: selected.city, droppingPoint: selected.name }));
      setToInput(`${selected.name}, ${selected.city}`);
    }
    setShowToList(false);
  };

  useEffect(() => {
    const query = fromInput.trim();
    if (!query || query.length < 2) {
      setFromSuggestions([]);
      return;
    }

    // 8. Session Cache lookup
    if (fromCache.current[query]) {
      setFromSuggestions(fromCache.current[query]);
      setErrorFrom(false);
      setLoadingFrom(false);
      return;
    }

    setLoadingFrom(true);
    setErrorFrom(false);

    const url = `${API_BASE_URL}/api/search/autocomplete?query=${encodeURIComponent(query)}&type=source`;
    const timer = setTimeout(() => {
      fetch(url)
        .then(res => {
          if (!res.ok) throw new Error("API error");
          return res.json();
        })
        .then(data => {
          fromCache.current[query] = data || [];
          setFromSuggestions(data || []);
          setLoadingFrom(false);
        })
        .catch(err => {
          console.error("Autocomplete fetch error:", err);
          setErrorFrom(true);
          setLoadingFrom(false);
        });
    }, 250); // 1. Debounce implementation
    return () => clearTimeout(timer);
  }, [fromInput]);

  useEffect(() => {
    const query = toInput.trim();
    if (!query || query.length < 2) {
      setToSuggestions([]);
      return;
    }

    if (toCache.current[query]) {
      setToSuggestions(toCache.current[query]);
      setErrorTo(false);
      setLoadingTo(false);
      return;
    }

    setLoadingTo(true);
    setErrorTo(false);

    const url = `${API_BASE_URL}/api/search/autocomplete?query=${encodeURIComponent(query)}&type=destination`;
    const timer = setTimeout(() => {
      fetch(url)
        .then(res => {
          if (!res.ok) throw new Error("API error");
          return res.json();
        })
        .then(data => {
          toCache.current[query] = data || [];
          setToSuggestions(data || []);
          setLoadingTo(false);
        })
        .catch(err => {
          console.error("Autocomplete fetch error:", err);
          setErrorTo(true);
          setLoadingTo(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [toInput]);

  const renderGroupedSuggestions = (suggestions, onSelect, activeIndex, loading, error) => {
    // 2. Loading Indicator implementation
    if (loading) {
      return (
        <div style={{ padding: "16px", color: "#64748b", fontWeight: "700", fontSize: "0.9rem", textAlign: "center" }}>
          Searching...
        </div>
      );
    }

    // 3. No Results implementation
    if (!suggestions || suggestions.length === 0) {
      return (
        <div style={{ padding: "16px", color: "#64748b", fontWeight: "700", fontSize: "0.9rem", textAlign: "center" }}>
          No results found
        </div>
      );
    }

    let itemIndex = 0;

    return (suggestions || []).map(group => {
      const cityName = group.city;

      return (
        <div key={cityName} style={{ borderBottom: "1px solid #f1f5f9" }}>
          <div style={{
            background: "#f8fafc",
            padding: "8px 16px",
            fontWeight: "800",
            fontSize: "0.85rem",
            color: "#64748b",
            textTransform: "uppercase",
            borderBottom: "1px solid #e2e8f0",
            textAlign: "center"
          }}>
            <div>━━━━━━━━━━━━━━━━━━━━━━</div>
            <div>{cityName}</div>
            <div>━━━━━━━━━━━━━━━━━━━━━━</div>
          </div>
          {(group.points || []).map(pt => {
            const currIndex = itemIndex++;
            const isHighlighted = currIndex === activeIndex;
            const isCity = pt.type === "CITY";
            return (
              <div
                key={pt.name}
                data-index={currIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect({ type: pt.type, city: cityName, name: pt.name });
                }}
                style={{
                  padding: isCity ? "10px 16px" : "10px 16px 10px 28px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  color: isCity ? "#1e293b" : "#475569",
                  fontSize: isCity ? "0.95rem" : "0.9rem",
                  fontWeight: isCity ? "700" : "600",
                  background: isHighlighted ? "#f1f5f9" : "transparent"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#f1f5f9"}
                onMouseLeave={e => e.currentTarget.style.background = isHighlighted ? "#f1f5f9" : "transparent"}
              >
                <span style={{ color: isCity ? "#cf2e2e" : "#94a3b8" }}>📍</span> {isCity ? cityName : `${pt.name}, ${cityName}`}
              </div>
            );
          })}
        </div>
      );
    });
  };

  const [searched, setSearched] = useState(false);
  const [filteredBuses, setFilteredBuses] = useState([]);
  const [selectedFilters, setSelectedFilters] = useState([]);
  const [availableBuses, setAvailableBuses] = useState([]);

  useEffect(() => {
    const filtered = (filteredBuses || []).filter((bus) => {
      if (!selectedFilters || selectedFilters.length === 0) return true;
      return (selectedFilters || []).every((filterKey) => {
        if (filterKey === "primo") return bus.isPrimo;
        if (filterKey === "freeCancel") return bus.freeCancellation;
        if (filterKey === "ac") return bus.isAc;
        if (filterKey === "nonAc") return !bus.isAc;
        if (filterKey === "sleeper") return bus.isSleeper;
        if (filterKey === "seater") return bus.isSeater;
        if (filterKey === "hybrid") return bus.isHybrid;
        if (filterKey === "singleSeats") return bus.hasSingleSeats;
        return true;
      });
    });
    console.log("Array passed to setAvailableBuses():", filtered);
    setAvailableBuses(filtered);
  }, [filteredBuses, selectedFilters]);

  useEffect(() => {
    console.log("availableBuses state updated:", availableBuses);
  }, [availableBuses]);

  const [activeSearch, setActiveSearch] = useState({ from: "", to: "", date: "" });
  const [selectedBusForSeats, setSelectedBusForSeats] = useState(null);
  const [dbBookedSeats, setDbBookedSeats] = useState([]); // real booked seats from MySQL
  const [activeRightTab, setActiveRightTab] = useState("highlights");
  const [selectedUpiApp, setSelectedUpiApp] = useState(null);
  const [upiId, setUpiId] = useState("");
  const [selectedSeatsMap, setSelectedSeatsMap] = useState({});

  const [checkoutStep, setCheckoutStep] = useState("seats");
  const [selectedBoardingPoint, setSelectedBoardingPoint] = useState(null);
  const [selectedDroppingPoint, setSelectedDroppingPoint] = useState(null);
  const [preferredBoarding, setPreferredBoarding] = useState("");
  const [preferredDropping, setPreferredDropping] = useState("");
  useEffect(() => {
    console.log("Selected Bus:", selectedBusForSeats);

    const userId = loggedInUser?.id || loggedInUser?.userId;
    if (!userId || !selectedBusForSeats?.from || !selectedBusForSeats?.to) {
      setPreferredBoarding("");
      setPreferredDropping("");
      return;
    }

    fetch(
      `${API_BASE_URL}/api/insights/preferred-boarding/${userId}/${selectedBusForSeats.from}/${selectedBusForSeats.to}`
    )
      .then(res => res.text())
      .then(data => {
        let cleaned = data.trim();
        if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
          cleaned = cleaned.substring(1, cleaned.length - 1);
        }
        console.log("Preferred Boarding:", cleaned);
        setPreferredBoarding(cleaned);
      })
      .catch(err => {
        console.error("Error fetching preferred boarding:", err);
        setPreferredBoarding("");
      });

    fetch(
      `${API_BASE_URL}/api/insights/preferred-dropping/${userId}/${selectedBusForSeats.from}/${selectedBusForSeats.to}`
    )
      .then(res => res.text())
      .then(data => {
        let cleaned = data.trim();
        if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
          cleaned = cleaned.substring(1, cleaned.length - 1);
        }
        console.log("Preferred Dropping:", cleaned);
        setPreferredDropping(cleaned);
      })
      .catch(err => {
        console.error("Error fetching preferred dropping:", err);
        setPreferredDropping("");
      });

  }, [selectedBusForSeats, loggedInUser]);
  const [passengerDetails, setPassengerDetails] = useState({});
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  const [savedPassengers, setSavedPassengers] = useState([]);
  const [showAddPassengerModal, setShowAddPassengerModal] = useState(false);
  const [selectedPassengerIds, setSelectedPassengerIds] = useState([]);
  const [newPassengerForm, setNewPassengerForm] = useState({ name: "", age: "", gender: "male" });
  const [passengerInputs, setPassengerInputs] = useState({}); 
  const [addedPassengers, setAddedPassengers] = useState([]); 
  const [showInlineAddForm, setShowInlineAddForm] = useState(false);
  const [tempPassengerForm, setTempPassengerForm] = useState({ name: "", age: "", gender: "male" });

  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: "", mobile: "", email: "", dob: "", gender: "male", profilePic: "" });
  const [editProfileForm, setEditProfileForm] = useState({ name: "", mobile: "", email: "", dob: "", gender: "male", profilePic: "" });
  const [profileBottomTab, setProfileBottomTab] = useState("analytics"); 
  const [showBookingsDropdown, setShowBookingsDropdown] = useState(false);
  const [myBookings, setMyBookings] = useState([]);
  const [sortBy, setSortBy] = useState("recommended");
  const [popularRoutes, setPopularRoutes] = useState([]);

  useEffect(() => {
    const userId = loggedInUser?.id || loggedInUser?.userId;
    const buildFallbackRoutes = () => {
      const counts = new Map();
      (myBookings || [])
        .filter((b) => (b.status || "CONFIRMED").toUpperCase() === "CONFIRMED")
        .forEach((b) => {
          const from = b.origin || b.from;
          const to = b.destination || b.to;
          if (!from || !to) return;
          const key = `${from}|${to}`;
          const existing = counts.get(key) || {
            from,
            to,
            price: `₹${b.totalAmount || b.fare || 650}`,
            duration: b.duration || "7h 00m",
            buses: "Daily Service",
            count: 0,
          };
          existing.count += 1;
          counts.set(key, existing);
        });
      const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count);
      const defaults = [
        { from: "Chennai", to: "Bangalore", price: "₹650", duration: "6h 15m", buses: "12 Buses Daily" },
        { from: "Coimbatore", to: "Chennai", price: "₹750", duration: "8h 00m", buses: "8 Buses Daily" },
        { from: "Madurai", to: "Chennai", price: "₹700", duration: "7h 30m", buses: "10 Buses Daily" },
        { from: "Bangalore", to: "Hyderabad", price: "₹850", duration: "9h 30m", buses: "14 Buses Daily" },
      ];
      const merged = [...sorted];
      for (const d of defaults) {
        if (merged.length >= 4) break;
        if (!merged.some((r) => r.from === d.from && r.to === d.to)) {
          merged.push(d);
        }
      }
      return merged.slice(0, 4);
    };

    if (!userId) {
      setPopularRoutes(buildFallbackRoutes());
      return;
    }

    let cancelled = false;
    axios
      .get(`${API_BASE_URL}/api/bookings/popular-routes`, { params: { userId } })
      .then((res) => {
        if (!cancelled && Array.isArray(res.data) && res.data.length > 0) {
          setPopularRoutes(res.data);
        } else if (!cancelled) {
          setPopularRoutes(buildFallbackRoutes());
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPopularRoutes(buildFallbackRoutes());
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loggedInUser, myBookings]);
  const [showBookingsPage, setShowBookingsPage] = useState(false);
  const [showAllBookingsPage, setShowAllBookingsPage] = useState(false);
  const [bookingsFilter, setBookingsFilter] = useState("all");
  const [showProfilePage, setShowProfilePage] = useState(false);
  const [profileSidebarTab, setProfileSidebarTab] = useState("profile"); 
  const [tripsSubTab, setTripsSubTab] = useState("upcoming"); 
  const [expandedCompletedTripId, setExpandedCompletedTripId] = useState(null);
  const [showAboutPage, setShowAboutPage] = useState(false);
  const [showAdminPage, setShowAdminPage] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [userOffersData, setUserOffersData] = useState(null);

  useEffect(() => {
    let active = true;
    const uid = loggedInUser?.id || loggedInUser?.userId;
    const params = {};
    const fareArg = selectedBusForSeats?.price || 1000;
    const srcArg = selectedBusForSeats?.from || activeSearch?.from || null;
    const destArg = selectedBusForSeats?.to || activeSearch?.to || null;
    if (fareArg && fareArg > 0) params.fare = fareArg;
    if (srcArg) params.source = srcArg;
    if (destArg) params.destination = destArg;
    const url = uid ? `/api/offers/user/${uid}` : `/api/offers/public`;
    axios.get(url, { params })
      .then((res) => {
        if (active) setUserOffersData(res.data || null);
      })
      .catch((err) => {
        console.warn("Could not load frequency offers:", err);
      });
    return () => {
      active = false;
    };
  }, [loggedInUser, myBookings.length, selectedBusForSeats, activeSearch, checkoutStep, profileSidebarTab]);
  const [selectedBookingForDetail, setSelectedBookingForDetail] = useState(null);
  const [selectedPaymentMode, setSelectedPaymentMode] = useState(null); 
  const [expandedCoupon, setExpandedCoupon] = useState(false);
  const [cardForm, setCardForm] = useState({ number: "", name: "", expiry: "", cvv: "" });
  const [selectedBank, setSelectedBank] = useState("");
  const [justBookedTickets, setJustBookedTickets] = useState([]);
  const [showSuccessScreen, setShowSuccessScreen] = useState(false);
  const [customAlert, setCustomAlert] = useState({ show: false, message: "", onClose: null });
  const [searchBookingId, setSearchBookingId] = useState("");
  const [searchBookingEmail, setSearchBookingEmail] = useState("");
  const [searchedBookingTicket, setSearchedBookingTicket] = useState(null);
  const [activeFaqCategory, setActiveFaqCategory] = useState("General");
  const [expandedFaqIndex, setExpandedFaqIndex] = useState(null);
  const [showHelpPage, setShowHelpPage] = useState(false);
  const [selectedHelpCategory, setSelectedHelpCategory] = useState(null);
  const [expandedHelpFaqIndex, setExpandedHelpFaqIndex] = useState(null);
  const [selectedHelpFaq, setSelectedHelpFaq] = useState(null);
  const [helpFeedback, setHelpFeedback] = useState(null);
  const [helpSection, setHelpSection] = useState("main");
  const [cancellingBooking, setCancellingBooking] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancellationAgreed, setCancellationAgreed] = useState(false);
  const [cancelledResult, setCancelledResult] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [selectedNotificationForDetail, setSelectedNotificationForDetail] = useState(null);
  const [isProcessingBooking, setIsProcessingBooking] = useState(false);
  const [viewingRouteBooking, setViewingRouteBooking] = useState(null);
  const [rescheduleData, setRescheduleData] = useState(null);
  const [selectedRescheduleBus, setSelectedRescheduleBus] = useState(null);
  const [reschedulingOldBooking, setReschedulingOldBooking] = useState(null);
  const [reschedulePaymentData, setReschedulePaymentData] = useState(null);
  const [reschedulePaymentMode, setReschedulePaymentMode] = useState("upi");
  const [reschedulePhone, setReschedulePhone] = useState("");
  const [refundData, setRefundData] = useState(null);
  const [refundSuccessData, setRefundSuccessData] = useState(null);
  const [showSupportChat, setShowSupportChat] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { id: 1, sender: "system", text: "Welcome to Jagan Travels Support!", time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) },
    { id: 2, sender: "bot", text: "Hi there! I'm Jaga, your virtual assistant. How can I help you today? If you need to chat with an admin directly, please click the button below.", time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), showConnectAdmin: true }
  ]);
  const [chatInput, setChatInput] = useState("");

  const getUserMobile = (user) => user?.mobile || user?.phone || user?.email || user?.username || "default_user";
  const getChatTime = () => new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  const wantsAdminConnection = (text) => {
    const normalized = text.toLowerCase();
    return normalized.includes("admin") || normalized.includes("support") || normalized.includes("agent") || normalized.includes("human") || normalized.includes("connect");
  };
  const hasAdminConnection = (messages) => Array.isArray(messages) && messages.some(msg => msg.adminConnected || msg.sender === "admin");
  const hasPendingAdminConfirmation = (messages) => Array.isArray(messages) && messages.some(msg => msg.type === "admin_connect_confirm" && !msg.resolved);

  const saveUserChat = (mobile, messages) => {
    saveChatToStorage(mobile, messages);
    setChatMessages(messages);
  };

  const handleAdminConnectionAnswer = (answer) => {
    if (!loggedInUser) return;
    const mobileKey = getUserMobile(loggedInUser);
    const allChats = getChatsFromStorage();
    const userChat = allChats[mobileKey] || chatMessages;
    const resolvedChat = (userChat || []).map(msg => (
      msg.type === "admin_connect_confirm" && !msg.resolved ? { ...msg, resolved: true } : msg
    ));
    const isYes = answer === "yes";
    const updatedChat = [
      ...resolvedChat,
      { id: Date.now(), sender: "passenger", text: isYes ? "Yes, connect me with admin" : "No, continue with assistant", time: getChatTime() },
      {
        id: Date.now() + 1,
        sender: isYes ? "system" : "bot",
        text: isYes ? "Connecting you to our Admin support representative... An agent will reply shortly." : "No problem. You can continue chatting with Jaga here.",
        time: getChatTime(),
        adminConnected: isYes
      }
    ];
    saveUserChat(mobileKey, updatedChat);
  };

  const handleSupportChatSend = (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !loggedInUser) return;

    const mobileKey = getUserMobile(loggedInUser);
    const messageText = chatInput.trim();
    const allChats = getChatsFromStorage();
    const userChat = allChats[mobileKey] || chatMessages;
    const normalized = messageText.toLowerCase();

    setChatInput("");

    if (hasPendingAdminConfirmation(userChat) && ["yes", "y", "no", "n"].includes(normalized)) {
      handleAdminConnectionAnswer(normalized.startsWith("y") ? "yes" : "no");
      return;
    }

    const passengerMsg = {
      id: Date.now(),
      sender: "passenger",
      text: messageText,
      time: getChatTime()
    };
    const updatedChatWithUser = [...userChat, passengerMsg];

    // Find if the message matches any default FAQ question
    const faqAnswer = findFaqAnswer(messageText);

    if (faqAnswer) {
      const botMsg = {
        id: Date.now() + 1,
        sender: "bot",
        text: faqAnswer,
        time: getChatTime()
      };
      saveUserChat(mobileKey, [...updatedChatWithUser, botMsg]);
      return;
    }

    const isGreeting = ["hello", "hii", "hi", "hey", "hola"].includes(normalized.trim().replace(/[?,.!\/]/g, ""));
    if (isGreeting) {
      const botMsg = {
        id: Date.now() + 1,
        sender: "bot",
        text: "Hello! How can I help you today? Please ask your question related to bus tickets booking, or click the button below to connect with an admin.",
        time: getChatTime()
      };
      saveUserChat(mobileKey, [...updatedChatWithUser, botMsg]);
      return;
    }

    // If already connected to the admin and no FAQ match or greeting, just save the message so the admin can see it. No bot response.
    if (hasAdminConnection(userChat)) {
      saveUserChat(mobileKey, updatedChatWithUser);
      return;
    }

    const botMsg = {
      id: Date.now() + 1,
      sender: "bot",
      text: "I couldn't find an answer to your question in our FAQs. If you would like to connect with a support admin directly, please click the button below.",
      time: getChatTime(),
      showConnectAdmin: true
    };
    saveUserChat(mobileKey, [...updatedChatWithUser, botMsg]);
  };

  const openSupportChat = () => {
    if (!loggedInUser) return;
    const mobileKey = getUserMobile(loggedInUser);
    const allChats = getChatsFromStorage();
    let userChat = allChats[mobileKey];

    if (!userChat || userChat.length === 0) {
        userChat = [
            { id: 1, sender: "system", text: "Welcome to Jagan Travels Support!", time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) },
            { id: 2, sender: "bot", text: "Hi there! I'm Jaga, your virtual assistant. How can I help you today? If you need to chat with an admin directly, please click the button below.", time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), showConnectAdmin: true }
        ];
        saveChatToStorage(mobileKey, userChat);
    }
    setChatMessages(userChat);
    setShowSupportChat(true);
  };

  useEffect(() => {
    if (showSupportChat) {
      const body = document.getElementById("jt-chat-body");
      if (body) {
        body.scrollTop = body.scrollHeight;
      }
    }
  }, [showSupportChat, chatMessages]);

  useEffect(() => {
    if (showSupportChat) {
      const intervalId = setInterval(() => {
        if (loggedInUser) {
          const mobileKey = getUserMobile(loggedInUser);
          const allChats = getChatsFromStorage();
          const userChat = allChats[mobileKey] || [];
          setChatMessages(currentMessages => {
              if (userChat.length > currentMessages.length) {
                  return userChat;
              }
              return currentMessages;
          });
        }
      }, 3000);

      return () => clearInterval(intervalId);
    }
  }, [showSupportChat, loggedInUser]);

  useEffect(() => {
    if (loggedInUser) {
      const mobileKey = getUserMobile(loggedInUser);
      const allChats = getChatsFromStorage();
      const userChat = allChats[mobileKey];
      if (userChat && userChat.length > 0) {
        setChatMessages(userChat);
      }
    }
  }, [loggedInUser]);




  const handleCancelBooking = (bookingId) => {
    const booking = myBookings.find(b => b.bookingId === bookingId) || (searchedBookingTicket && searchedBookingTicket.bookingId === bookingId ? searchedBookingTicket : null);
    if (!booking) return;

    setCancellingBooking(booking);
    setCancellationReason("");
    setCancellationAgreed(false);
    setCancelledResult(null);
  };

  const initiateReschedule = (b) => {
    const allBuses = JSON.parse(localStorage.getItem("jt_buses") || "[]");
    const alternatives = allBuses.filter(bus => 
      bus.from.toLowerCase() === b.from.toLowerCase() && 
      bus.to.toLowerCase() === b.to.toLowerCase()
    );
    setRescheduleData({ booking: b, availableBuses: alternatives });
    setSelectedRescheduleBus(null);
  };

  const initiateRefund = (b) => {
    const pricePaid = b.price || 1200;
    setRefundData({ booking: b, amount: pricePaid });
  };

  const handleAdminCancelAction = (b, action) => {
    if (action === "refund") {
      initiateRefund(b);
    } else if (action === "reschedule") {
      initiateReschedule(b);
    }
  };

  const confirmRefund = () => {
    const b = refundData.booking;
    const pricePaid = refundData.amount;
    
    if (b.id) {
      axios.post(`/api/bookings/refund/${b.id}`)
        .then(res => console.log("Backend refund success:", res.data))
        .catch(err => console.error("Error calling backend refund:", err));
    }

    // Mark this booking as refunded so notification re-click shows "already refunded"
    const mobileKey = loggedInUser ? (loggedInUser.mobile || loggedInUser.phone || "guest") : "guest";
    const refundedKey = `jt_refunded_bookings_${mobileKey}`;
    const refundedList = JSON.parse(localStorage.getItem(refundedKey) || "[]");
    if (!refundedList.includes(b.bookingId)) {
      refundedList.push(b.bookingId);
      localStorage.setItem(refundedKey, JSON.stringify(refundedList));
    }

    const updatedBookings = myBookings.map(item => {
      if (item.bookingId === b.bookingId) {
        return { ...item, status: "REFUNDED", refundDone: true };
      }
      return item;
    });
    setMyBookings(updatedBookings);

    if (loggedInUser) {
      localStorage.setItem(`jt_bookings_${loggedInUser.mobile}`, JSON.stringify(updatedBookings));
    }

    const globalBookings = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]");
    const updatedGlobal = globalBookings.map(item => {
      if (item.bookingId === b.bookingId) {
        return { ...item, status: "REFUNDED", refundDone: true };
      }
      return item;
    });
    localStorage.setItem("jt_global_bookings", JSON.stringify(updatedGlobal));

    const cancellations = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]");
    cancellations.push({
      cancellationId: `cx-${Date.now()}`,
      bookingId: b.bookingId,
      passengerName: b.passengerName,
      busName: b.busName,
      route: `${b.from} → ${b.to}`,
      date: b.date,
      seatNo: b.seat || b.originalSeatName || "A1",
      farePaid: pricePaid,
      cancellationFee: 0,
      refundAmount: pricePaid,
      reason: `Operator Cancelled - Passenger chose refund`,
      refundStatus: "Refund Initiated Successfully",
      timestamp: new Date().toLocaleString()
    });
    localStorage.setItem("jt_global_cancellations", JSON.stringify(cancellations));

    const referenceId = `RFD${Date.now().toString().slice(-8)}`;
    const pName = b.passengerName || (loggedInUser ? loggedInUser.fullName : "Passenger");
    const notifBody = `Dear ${pName},

Your refund for Booking ID: ${b.bookingId}
has been successfully processed.

Refund Amount: ₹${pricePaid}

Refund Reference ID:
${referenceId}

Thank you for choosing Jagan Travels.`;
    
    addPassengerNotification("🔔 Refund Completed", notifBody);

    setRefundData(null);
    setSelectedBookingForDetail(null);
    setRefundSuccessData({ amount: pricePaid });
  };

  const proceedToRescheduleSeats = () => {
    if (!selectedRescheduleBus) {
      showAlert("Please select an alternative bus.");
      return;
    }

    const journeyDate = rescheduleData.booking.date || rescheduleData.booking.journeyDate;
    axios.get(`/api/bookings/booked-seats?busId=${selectedRescheduleBus.id}&journeyDate=${journeyDate}`)
      .then(res => {
        setDbBookedSeats(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        setDbBookedSeats([]);
      });

    setReschedulingOldBooking(rescheduleData.booking);
    setSelectedBusForSeats(selectedRescheduleBus);
    setCheckoutStep("seats");
    setSelectedSeatsMap({});
    setRescheduleData(null);
    window.scrollTo(0, 0);
  };

  const handleFinalizeReschedule = () => {
    const seatsSelected = selectedSeatsMap[selectedBusForSeats.id] || [];
    if (seatsSelected.length !== 1) {
      showAlert("Please select exactly 1 seat for this reschedule.");
      return;
    }

    const newSeat = seatsSelected[0];
    const b = reschedulingOldBooking;
    const newBus = selectedBusForSeats;

    const isUpper = newSeat.startsWith("U-");
    const isWindow = newSeat.endsWith("A") || newSeat.endsWith("D") || newSeat.includes("A") || newSeat.includes("D");
    let newSeatPrice = newBus.price;
    if (isWindow) newSeatPrice += 100;
    if (isUpper) newSeatPrice += 200;

    const oldPrice = b.price || 1200;

    setReschedulePhone(b.registeredMobile || contactPhone || loggedInUser?.mobile || "");
    setReschedulePaymentMode("upi");

    setReschedulePaymentData({
      oldPrice,
      newPrice: newSeatPrice,
      diff: Math.abs(newSeatPrice - oldPrice),
      isGreater: newSeatPrice > oldPrice,
      isLess: newSeatPrice < oldPrice,
      newSeat,
      newBus
    });
  };

  const executeFinalizeReschedule = (newSeat, newBus, newSeatPrice, oldPrice) => {
    const b = reschedulingOldBooking;

    if (newSeatPrice > oldPrice) {
      if (!reschedulePhone || reschedulePhone.trim().length < 10) {
        showAlert("Please enter a valid 10-digit mobile number.");
        return;
      }
      if (!reschedulePaymentMode) {
        showAlert("Please select a payment mode.");
        return;
      }
    }

    const defaultBoarding = getBoardingPointsForCity(newBus.from, newBus.dep)[0];
    const droppingPoints = getDroppingPointsForCity(newBus.to, newBus.arr);
    const defaultDropping = droppingPoints[droppingPoints.length - 1];

    if (b.id) {
      axios.post(`/api/bookings/reschedule/${b.id}?newBusId=${newBus.id}&newSeatNumber=${encodeURIComponent(getDisplaySeatLabel(newSeat))}&newFare=${newSeatPrice}&newBoardingPoint=${encodeURIComponent(defaultBoarding.name)}&newDroppingPoint=${encodeURIComponent(defaultDropping.name)}`)
        .then(res => console.log("Backend reschedule success:", res.data))
        .catch(err => console.error("Error calling backend reschedule:", err));
    }

    const updateBooking = (bk) => {
      if (bk.bookingId === b.bookingId) {
        return {
          ...bk,
          busId: newBus.id,
          date: newBus.date || bk.date,
          journeyDate: newBus.date || bk.journeyDate || bk.date,
          busName: newBus.name,
          dep: newBus.dep,
          arr: newBus.arr,
          duration: newBus.duration,
          status: "Confirmed",
          adminCancelReason: null,
          seat: getDisplaySeatLabel(newSeat),
          originalSeatName: newSeat,
          boardingPoint: defaultBoarding.name,
          boardingTime: defaultBoarding.time,
          droppingPoint: defaultDropping.name,
          droppingTime: defaultDropping.time,
          price: newSeatPrice
        };
      }
      return bk;
    };

    const updatedBookings = myBookings.map(updateBooking);
    setMyBookings(updatedBookings);

    if (loggedInUser) {
      localStorage.setItem(`jt_bookings_${loggedInUser.mobile}`, JSON.stringify(updatedBookings));
    }

    const globalBookings = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]");
    const updatedGlobal = globalBookings.map(updateBooking);
    localStorage.setItem("jt_global_bookings", JSON.stringify(updatedGlobal));

    const updatedTicket = updateBooking(b);
    updatedTicket.isRescheduled = true;
    const diff = newSeatPrice - oldPrice;
    updatedTicket.diff = diff;

    if (diff < 0) {
      const refundAmount = Math.abs(diff);
      const referenceId = `RFD${Date.now().toString().slice(-8)}`;
      const passengerName = b.passengerName || (loggedInUser ? loggedInUser.fullName : "Passenger");
      const notifBody = `Dear ${passengerName},

Your refund for Booking ID: ${b.bookingId}
has been successfully processed.

Refund Amount: ₹${refundAmount}

Refund Reference ID:
${referenceId}

Thank you for choosing Jagan Travels.`;
      
      addPassengerNotification("🔔 Refund Completed", notifBody);
    }

    const passengerNameText = b.passengerName || (loggedInUser ? loggedInUser.fullName : "Passenger");
    const rescheduleNotifBody = `Dear ${passengerNameText},

Your booking ID: ${b.bookingId} has been successfully rescheduled.

New Journey Details:
- Bus: ${newBus.name}
- Seat: ${getDisplaySeatLabel(newSeat)}
- Date: ${newBus.date || b.date}
- Departure: ${newBus.dep} (${defaultBoarding.name})
- Arrival: ${newBus.arr} (${defaultDropping.name})

Thank you for choosing Jagan Travels.`;
    
    addPassengerNotification("🔄 Reschedule Completed", rescheduleNotifBody);

    // Mark old booking as rescheduled so notification re-click shows "already rescheduled"
    if (b.bookingId && loggedInUser) {
      const mKey = getUserMobile(loggedInUser);
      const rescheduledKey = `jt_rescheduled_bookings_${mKey}`;
      const rescheduledList = JSON.parse(localStorage.getItem(rescheduledKey) || "[]");
      if (!rescheduledList.includes(b.bookingId)) {
        rescheduledList.push(b.bookingId);
        localStorage.setItem(rescheduledKey, JSON.stringify(rescheduledList));
      }
    }

    setJustBookedTickets([updatedTicket]);
    setShowSuccessScreen(true);
    setReschedulingOldBooking(null);
    setReschedulePaymentData(null);
    setSelectedBookingForDetail(null);
    setSelectedBusForSeats(null);
    setSelectedSeatsMap(prev => ({ ...prev, [newBus.id]: [] }));
    window.scrollTo(0, 0);
  };

  const showAlert = (message, onClose = null) => {
    setCustomAlert({ show: true, message, onClose });
  };

  const addPassengerNotification = (title, body, bookingId = null) => {
    if (!loggedInUser) return;
    const mobileKey = getUserMobile(loggedInUser);
    const cached = JSON.parse(localStorage.getItem(`jt_passenger_notifications_${mobileKey}`) || "[]");
    const newNotif = {
      id: `notif-${Date.now()}`,
      title,
      body,
      timestamp: new Date().toLocaleString(),
      unread: true,
      bookingId: bookingId
    };
    const updated = [newNotif, ...cached];
    setNotifications(updated);
    localStorage.setItem(`jt_passenger_notifications_${mobileKey}`, JSON.stringify(updated));
  };

  useEffect(() => {
    if (!loggedInUser || loggedInUser.role === "admin") return;

    const syncNotifications = () => {
      const mobileKey = getUserMobile(loggedInUser);
      const cached = JSON.parse(localStorage.getItem(`jt_passenger_notifications_${mobileKey}`) || "[]");
      setNotifications(current => JSON.stringify(current) === JSON.stringify(cached) ? current : cached);
    };

    syncNotifications();
    const intervalId = setInterval(syncNotifications, 3000);
    return () => clearInterval(intervalId);
  }, [loggedInUser]);

  const getDepartureDateTime = (dateStr, depTimeStr) => {
    const normDate = normalizeDateStr(dateStr); // YYYY-MM-DD
    const [y, m, d] = normDate.split("-").map(Number);
    const [h, min] = depTimeStr.split(":").map(Number);
    return new Date(y, m - 1, d, h, min, 0, 0);
  };

  useEffect(() => {
    if (!loggedInUser || loggedInUser.role === "admin") return;

    const checkDriverNotifications = () => {
      const mobileKey = getUserMobile(loggedInUser);
      const myBookingsKey = `jt_bookings_${mobileKey}`;
      const bookings = JSON.parse(localStorage.getItem(myBookingsKey) || "[]");
      const assignments = JSON.parse(localStorage.getItem("jt_driver_assignments") || "[]");
      const drivers = JSON.parse(localStorage.getItem("jt_drivers") || "[]");
      const notifiedKey = `jt_notified_drivers_${mobileKey}`;
      const notifiedMap = JSON.parse(localStorage.getItem(notifiedKey) || "{}");
      
      let updatedNotifiedMap = { ...notifiedMap };
      let notificationsAdded = false;

      bookings.forEach(booking => {
        // Find if driver is assigned (match by busName or busId since bookings lack busId)
        const activeAsg = assignments.find(
          asg => (asg.busName === booking.busName || Number(asg.busId) === Number(booking.busId)) && isSameDate(asg.date, booking.date)
        );

        if (!activeAsg) return;

        // Check if within 2 hours of departure
        const depDateTime = getDepartureDateTime(booking.date, booking.dep);
        const now = new Date();
        const diffHours = (depDateTime - now) / (1000 * 60 * 60);

        if (diffHours <= 2) {
          const driverId = activeAsg.driverId;
          const lastNotified = notifiedMap[booking.bookingId];

          if (!lastNotified || lastNotified !== driverId) {
            const driver = drivers.find(d => d.id === driverId) || {
              name: activeAsg.driverName,
              experience: "5"
            };

            const notifTitle = lastNotified ? "🔄 Driver Assignment Updated" : "🚏 Driver Assigned";
            const notifBody = `Bus: ${booking.busName} | Driver: ${driver.name} (${driver.experience} Years Exp) | Departure: ${booking.dep} on ${formatDateToDisplay(booking.date)}`;

            // Add to passenger notifications
            addPassengerNotification(notifTitle, notifBody, booking.bookingId);
            
            // Update notified map
            updatedNotifiedMap[booking.bookingId] = driverId;
            notificationsAdded = true;
          }
        }
      });

      if (notificationsAdded) {
        localStorage.setItem(notifiedKey, JSON.stringify(updatedNotifiedMap));
      }
    };

    checkDriverNotifications();
    const intervalId = setInterval(checkDriverNotifications, 5000);
    return () => clearInterval(intervalId);
  }, [loggedInUser]);

  const [activeOfferIndex, setActiveOfferIndex] = useState(0);

  const carouselOffers = (() => {
    const unlocked = Array.isArray(userOffersData?.unlockedOffers) ? userOffersData.unlockedOffers : [];
    const locked = Array.isArray(userOffersData?.lockedOffers) ? userOffersData.lockedOffers : [];
    const combined = [
      ...unlocked.map((o) => ({
        code: o.offerCode,
        discount: o.discountLabel || `₹${Math.round(o.discountPreview || 0)} OFF`,
        title: `${o.title} · Unlocked`,
        desc: o.reason || o.description,
        bg: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)",
        color: "#065f46",
        border: "rgba(16, 185, 129, 0.45)",
        badgeBg: "rgba(16, 185, 129, 0.14)",
        unlocked: true
      })),
      ...locked.slice(0, 3).map((o) => ({
        code: o.offerCode,
        discount: o.discountLabel || `₹${Math.round(o.discountPreview || 0)} OFF`,
        title: `${o.title} · Goal`,
        desc: o.reason || o.description,
        bg: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)",
        color: "#334155",
        border: "rgba(100, 116, 139, 0.35)",
        badgeBg: "rgba(148, 163, 184, 0.18)",
        unlocked: false
      }))
    ];
    return combined.length > 0 ? combined : OFFERS;
  })();

  useEffect(() => {
    if (searched || selectedBusForSeats || showBookingsPage || showAboutPage) return;
    const totalCount = Math.max(1, carouselOffers.length);
    const interval = setInterval(() => {
      setActiveOfferIndex((prev) => (prev + 1) % totalCount);
    }, 4000);
    return () => clearInterval(interval);
  }, [searched, selectedBusForSeats, showBookingsPage, showAboutPage, carouselOffers.length]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (showProfileDropdown || showBookingsDropdown || showNotificationsDropdown) {
        const isInsideDropdown = e.target.closest(".jt-dropdown-panel");
        const isClickOnActionButton = e.target.closest(".jt-action-icon-btn");
        if (!isInsideDropdown && !isClickOnActionButton) {
          setShowProfileDropdown(false);
          setShowBookingsDropdown(false);
          setShowNotificationsDropdown(false);
        }
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [showProfileDropdown, showBookingsDropdown, showNotificationsDropdown]);

  useEffect(() => {
    let user = loggedInUser;
    if (!user) {
      const stored = localStorage.getItem("jt_current_user");
      if (stored) {
        try {
          user = JSON.parse(stored);
          setLoggedInUser(user);
        } catch (e) {
          localStorage.removeItem("jt_current_user");
        }
      }
    }

    if (!user) {
      navigate("/", { replace: true });
      return;
    }

    if (user.id) {
      axios.get(`/api/users/${user.id}`)
        .then(response => {
          console.log("Profile API Response:", response.data);
          setLoggedInUser(response.data);
          setProfileForm({
              name: response.data.fullName || "",
              mobile: response.data.mobile || "",
              email: response.data.email || "",
              dob: response.data.dob || "",
              gender: response.data.gender || "",
              profilePic: response.data.profilePic || ""
          });
          setEditProfileForm({
              name: response.data.fullName || "",
              mobile: response.data.mobile || "",
              email: response.data.email || "",
              dob: response.data.dob || "",
              gender: response.data.gender || "",
              profilePic: response.data.profilePic || ""
          });
        })
        .catch(error => console.error("Error fetching user profile:", error));
    }

    let updatedUser = { ...user };
    let needsUpdate = false;
    
    if (updatedUser.mobile && updatedUser.mobile.includes("@")) {
      const emailVal = updatedUser.mobile;
      const mobileVal = (updatedUser.email && !updatedUser.email.includes("@")) ? updatedUser.email : "9347274151";
      updatedUser.mobile = mobileVal;
      updatedUser.email = emailVal;
      needsUpdate = true;
    }

    if (needsUpdate) {
      setLoggedInUser(updatedUser);
    }

    // Initialize notification structures...
    const mobileKey = getUserMobile(updatedUser);
    const cached = JSON.parse(localStorage.getItem(`jt_passenger_notifications_${mobileKey}`) || "[]") || [];
    let updatedNotifs = [...cached];
    let addedAny = false;

    const bookingsKey = `jt_bookings_${mobileKey}`;
    const myBookingsList = JSON.parse(localStorage.getItem(bookingsKey) || "[]") || [];

    myBookingsList.forEach(cb => {
      if (cb.status === "AdminCancelled") {
        const exists = updatedNotifs.some(n => n.bookingId === cb.bookingId && n.title.includes("Cancelled"));
        if (!exists) {
          updatedNotifs.unshift({
            id: `notif-${Date.now()}-${Math.random()}`,
            title: `Trip Cancelled by Operator`,
            body: `Your booking ${cb.bookingId} for bus ${cb.busName} on ${cb.date || cb.journeyDate} has been cancelled. Reason: ${cb.adminCancelReason || "Technical issue"}. Click here to Refund or Reschedule.`,
            timestamp: new Date().toLocaleString(),
            unread: true,
            bookingId: cb.bookingId
          });
          addedAny = true;
        }
      }
    });

    if (addedAny) {
      localStorage.setItem(`jt_passenger_notifications_${mobileKey}`, JSON.stringify(updatedNotifs));
      setNotifications(updatedNotifs);
    } else {
      setNotifications(Array.isArray(cached) ? cached : []);
    }

    if (updatedUser.role === "admin" || updatedUser.role === "ADMIN") {
      setShowAdminPage(true);
    }

    const userPhone = updatedUser.mobile || updatedUser.phone || updatedUser.username || "";
    if (userPhone && userPhone.includes("@")) {
      setContactEmail(updatedUser.email || userPhone);
      setContactPhone(updatedUser.phone || "9347274151");
    } else {
      setContactPhone(userPhone || "9347274151");
      setContactEmail(updatedUser.email || "");
    }
  }, [navigate]);

  useEffect(() => {
    const savedBuses = localStorage.getItem("jt_buses");
    if (!savedBuses) {
      localStorage.setItem("jt_buses", JSON.stringify(buses));
    } else {
      try {
          const parsed = JSON.parse(savedBuses) || [];
        let updated = false;
        const migrated = parsed.map(bus => {
          if (bus.seats !== 36) {
            updated = true;
            return { ...bus, seats: 36 };
          }
          return bus;
        });
        if (updated) {
          localStorage.setItem("jt_buses", JSON.stringify(migrated));
        }
      } catch (e) {
        localStorage.setItem("jt_buses", JSON.stringify(buses));
      }
    }

    const globalBookings = localStorage.getItem("jt_global_bookings");
    if (!globalBookings) {
        const users = JSON.parse(localStorage.getItem("jt_users") || "[]") || [];
      let allBookings = [];
      users.forEach(u => {
          const userBookings = JSON.parse(localStorage.getItem(`jt_bookings_${u.mobile}`) || "[]") || [];
          allBookings = [...allBookings, ...(Array.isArray(userBookings) ? userBookings : [])];
      });
      localStorage.setItem("jt_global_bookings", JSON.stringify(allBookings));
    }
  }, []);

  useEffect(() => {
    if (loggedInUser) {
      const userId = loggedInUser.id || loggedInUser.userId;
      if (userId) {
        // Fetch both bookings and all buses in parallel so we can resolve dep/arr times
        Promise.all([
          axios.get(`/api/bookings/user/${userId}`),
          axios.get(`/api/buses`)
        ])
          .then(async ([bookingRes, busRes]) => {
            const allBusesFromApi = busRes.data || [];
            const busList = allBusesFromApi.length > 0
              ? allBusesFromApi
              : (buses && buses.length ? buses : JSON.parse(localStorage.getItem("jt_buses") || "[]"));

            let rawBookings = bookingRes.data || [];
            if (rawBookings.length === 0 && loggedInUser.email) {
              try {
                const allRes = await axios.get(`/api/bookings`);
                const userEmail = loggedInUser.email.trim().toLowerCase();
                rawBookings = (allRes.data || []).filter(
                  b => (b.email || "").trim().toLowerCase() === userEmail
                );
              } catch (e) {
                console.error("Fallback email bookings fetch failed:", e);
              }
            }

            const bookings = rawBookings.map(b => {
              // Match by busId with type coercion to handle string/number mismatches
              const busObj = busList.find(bus => Number(bus.id) === Number(b.busId));
              const formattedBookingId = b.bookingId && b.bookingId.startsWith("JT")
                ? b.bookingId
                : "JT" + (30000 + Number(b.bookingId || b.id || 0));
              return {
                ...b,
                status: b.status === "TRIP_CANCELLED" ? "AdminCancelled" : b.status,
                bookingId: formattedBookingId,
                date: b.journeyDate,
                from: b.fromCity,
                to: b.toCity,
                price: b.fare,
                seat: b.seatNumber,
                seatNo: b.seatNumber,
                busName: b.busName || (busObj ? (busObj.busName || busObj.name) : "Jagan Travels"),
                dep: busObj ? (busObj.departureTime || busObj.dep) : "N/A",
                arr: busObj ? (busObj.arrivalTime || busObj.arr) : "N/A",
                duration: busObj ? (busObj.duration || "7h 30m") : "7h 30m"
              };
            });
            setMyBookings(bookings);
            const userMobile = loggedInUser.mobile || loggedInUser.phone || loggedInUser.username || "9347274151";
            localStorage.setItem(`jt_bookings_${userMobile}`, JSON.stringify(bookings));
          })
          .catch(error => {
            console.error("Error fetching user bookings:", error);
            setMyBookings([]);
          });
      } else {
        setMyBookings([]);
      }
    } else {
      setMyBookings([]);
    }
  }, [loggedInUser]);

  const handleLogout = () => {
    localStorage.removeItem("jt_current_user");
    localStorage.removeItem("jt_token");
    setLoggedInUser(null);
    navigate("/", { replace: true });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editProfileForm.name.trim() || !editProfileForm.mobile.trim() || !editProfileForm.email.trim()) {
      showAlert("Please fill in all fields.");
      return;
    }

    try {
      const response = await axios.put(
        `/api/users/${loggedInUser.id}`,
        {
          fullName: editProfileForm.name,
          mobile: editProfileForm.mobile,
          dob: editProfileForm.dob,
          gender: editProfileForm.gender
        }
      );
      setLoggedInUser(response.data);
      localStorage.setItem("loggedInUser", JSON.stringify(response.data));
      setIsEditingProfile(false);
      showAlert("Profile updated successfully!");
    } catch (error) {
      console.error("Profile update failed:", error);
      showAlert("Profile update failed.");
    }
  };

  const handleApplyCoupon = async (e, overrideCode = null, fareOverride = null, routeOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();
    setCouponError("");
    const code = (overrideCode || couponCode || "").trim().toUpperCase();
    if (!code) {
      setCouponError("Please enter a coupon code.");
      return;
    }
    if (overrideCode) {
      setCouponCode(code);
    }

    try {
      const uid = loggedInUser?.id || loggedInUser?.userId || null;
      const res = await axios.post("/api/offers/validate", {
        userId: uid,
        code,
        fare: fareOverride || selectedBusForSeats?.price || 1000,
        source: routeOverride?.from || selectedBusForSeats?.from || activeSearch?.from || null,
        destination: routeOverride?.to || selectedBusForSeats?.to || activeSearch?.to || null
      });
      if (res.data?.valid) {
        const applied = {
          code: res.data.code || code,
          discount: Math.round(res.data.discountAmount || 0),
          title: res.data.title || "Offer"
        };
        setAppliedCoupon(applied);
        showAlert(res.data.message || `Coupon '${applied.code}' applied! ₹${applied.discount} OFF.`);
      } else {
        setCouponError(res.data?.message || "This coupon is not applicable for your account or fare.");
      }
    } catch (err) {
      console.error("Coupon validation error:", err);
      setCouponError("Could not verify coupon right now. Please try again.");
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError("");
  };

  const handleSwap = () => {
    setSearchParams((prev) => ({
      ...prev,
      from: prev.to,
      to: prev.from,
      sourceCity: prev.destinationCity,
      boardingPoint: prev.droppingPoint,
      destinationCity: prev.sourceCity,
      droppingPoint: prev.boardingPoint
    }));
    const temp = fromInput;
    setFromInput(toInput);
    setToInput(temp);
  };

  const handleSearchSubmit = (e) => {
    console.log("SEARCH BUTTON CLICKED");
    console.log("Search Clicked");
    console.log("******** handleSearchSubmit CALLED ********");
    e.preventDefault();
    const fromCity = searchParams.sourceCity || searchParams.from;
    const toCity = searchParams.destinationCity || searchParams.to;
    if (!fromCity || !toCity) {
      showAlert("Please select both Origin and Destination cities.");
      return;
    }
    if (fromCity === toCity) {
      showAlert("Origin and Destination cannot be the same city.");
      return;
    }
    setSelectedFilters([]);
    setSelectedBusForSeats(null);
    setSelectedSeatsMap({});
    setActiveSearch({ 
      from: fromCity, 
      to: toCity, 
      date: searchParams.date,
      boardingPoint: searchParams.boardingPoint,
      droppingPoint: searchParams.droppingPoint
    });
    setSearched(true);

    let priceMultiplier = 1.0;
    let festivalNameStr = "";

    const formatToYMD = (dStr) => {
      if (!dStr) return "";
      const parts = dStr.split("-");
      if (parts.length === 3) {
        if (parts[0].length === 4) return dStr;
        return `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
      return dStr;
    };
    const ymdDate = formatToYMD(searchParams.date);

    const payload = {
      sourceCity: fromCity,
      boardingPoint: searchParams.boardingPoint || "",
      destinationCity: toCity,
      droppingPoint: searchParams.droppingPoint || "",
      travelDate: ymdDate,
      userId: loggedInUser ? (loggedInUser.id || loggedInUser.userId) : null,
      passengerCount: 1
    };
    console.log("Request Payload:", payload);

    let dynamicIncreasePctVal = 0;
    let dynamicBasisVal = "";
    let dynamicDemandScoreVal = 50;

    console.log("About to send POST /api/buses/search");
    const searchPromise = fetch(`${API_BASE_URL}/api/buses/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    console.log("fetch() invoked");

    searchPromise
      .then((response) => response.json())
      .then((data) => {
        console.log("POST response received", data);
        console.log("Complete API Response:", data);
        const mappedData = data.map((b) => {
          console.log("API Fare =", b.fare);
          console.log("Bus =", b);
          console.log("Travel Date", ymdDate);
          const originalPrice = b.fare;
          const updatedPrice = Math.round(b.fare);
          console.log("Mapped Price =", updatedPrice);
          const mappedBus = {
            id: b.id,
            name: b.busName || b.name,
            busName: b.busName || b.name,
            from: b.source || b.from,
            to: b.destination || b.to,
            dep: b.departureTime || b.dep,
            departureTime: b.departureTime || b.dep,
            arr: b.arrivalTime || b.arr,
            arrivalTime: b.arrivalTime || b.arr,
            duration: b.duration || "7h 30m",
            price: updatedPrice,
            fare: b.fare,
            finalFare: b.finalFare || b.fare,
            seats: b.totalSeats !== undefined ? b.totalSeats : 36,
            availableSeats: b.availableSeats !== undefined ? b.availableSeats : 36,
            rating: b.rating || 4.5,
            isPrimo: b.isPrimo || false,
            freeCancellation: b.freeCancellation !== undefined ? b.freeCancellation : true,
            isAc: b.busType ? (b.busType.toLowerCase().includes("ac") && !b.busType.toLowerCase().includes("non-ac")) : (b.busName ? (b.busName.toLowerCase().includes("ac") && !b.busName.toLowerCase().includes("non-ac")) : false),
            isSleeper: b.busType ? b.busType.toLowerCase().includes("sleeper") : (b.busName ? b.busName.toLowerCase().includes("sleeper") : false),
            isSeater: b.busType ? b.busType.toLowerCase().includes("seater") : (b.busName ? b.busName.toLowerCase().includes("seater") : false),
            isHybrid: b.busType ? b.busType.toLowerCase().includes("hybrid") : (b.busName ? b.busName.toLowerCase().includes("hybrid") : false),
            hasSingleSeats: b.hasSingleSeats !== undefined ? b.hasSingleSeats : true,
            festivalName: festivalNameStr,
            originalPrice: originalPrice,
            dynamicIncreasePct: dynamicIncreasePctVal,
            dynamicBasis: dynamicBasisVal,
            dynamicDemandScore: dynamicDemandScoreVal
          };
          console.log("Mapped Bus =", mappedBus);
          console.log("Mapped Object =", mappedBus);
          return mappedBus;
        });
        localStorage.setItem("jt_buses", JSON.stringify(mappedData));
        console.log("Backend Response:", data);
        console.log("Mapped Data:", mappedData);
        console.log("Buses State:", mappedData);
        setBuses(mappedData);
        setFilteredBuses(mappedData);
        setSearched(true);
      })
      .catch((error) => {
        console.error("Error fetching buses:", error);
        // Fallback to localStorage if API fails
        const allBuses = JSON.parse(localStorage.getItem("jt_buses") || "[]");
        const results = allBuses.filter(
          (b) => b.from.toLowerCase() === fromCity.toLowerCase() && b.to.toLowerCase() === toCity.toLowerCase()
        );
        setFilteredBuses(results);
        console.log("filteredBuses before render =", results);
        console.log("Results =", results);
      });
  };

  const handleToggleFilter = (filterKey) => {
    setSelectedFilters((prev) =>
      prev.includes(filterKey)
        ? prev.filter((f) => f !== filterKey)
        : [...prev, filterKey]
    );
  };

  const getFilterCount = (filterKey) => {
    return (filteredBuses || []).filter((bus) => {
      if (filterKey === "primo") return bus.isPrimo;
      if (filterKey === "freeCancel") return bus.freeCancellation;
      if (filterKey === "ac") return bus.isAc;
      if (filterKey === "nonAc") return !bus.isAc;
      if (filterKey === "sleeper") return bus.isSleeper;
      if (filterKey === "seater") return bus.isSeater;
      if (filterKey === "hybrid") return bus.isHybrid;
      if (filterKey === "singleSeats") return bus.hasSingleSeats;
      return true;
    }).length;
  };

  const updateBookingIntent = (status, busId, seatsCount = 1) => {
    const realUserId = loggedInUser?.id || 1;
    const fromCity = activeSearch.from || searchParams.sourceCity || searchParams.from;
    const toCity = activeSearch.to || searchParams.destinationCity || searchParams.to;
    const travelDate = searchParams.date;
    if (!fromCity || !toCity || !travelDate || fromCity === toCity) return;
    const payload = {
      userId: realUserId,
      source: fromCity,
      destination: toCity,
      journeyDate: travelDate,
      status: status,
      selectedBusId: busId,
      availableBusCount: filteredBuses.length || 1,
      passengerCount: seatsCount
    };
    fetch(`${API_BASE_URL}/api/bookings/intent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    }).catch(err => console.error(err));
  };

  const handleToggleSeatSelection = (busId, seatName) => {
    setSelectedSeatsMap((prev) => {
      const currentSeats = Array.isArray(prev[busId]) ? prev[busId] : [];
      const isSelecting = !currentSeats.includes(seatName);
      const newSeats = isSelecting
        ? [...currentSeats, seatName]
        : currentSeats.filter((s) => s !== seatName);
      
      if (isSelecting) {
        updateBookingIntent("SEAT_SELECTED", busId, newSeats.length);
      }
      return { ...prev, [busId]: newSeats };
    });
  };

  const getSeatState = (busId, seatName) => {
    let bus = filteredBuses.find((b) => b.id === busId);
    if (!bus && selectedBusForSeats && selectedBusForSeats.id === busId) {
      bus = selectedBusForSeats;
    }
    if (!bus) return "available";

    // Check real DB booked seats strictly (from /api/bookings/booked-seats)
    if (dbBookedSeats && dbBookedSeats.length > 0) {
      const displayLabel = getDisplaySeatLabel(seatName);
      const cleanDisplay = displayLabel.replace(/-/g, "").toUpperCase();
      const cleanSeatName = seatName.replace(/-/g, "").toUpperCase();
      
      const matches = dbBookedSeats.some(s => {
        if (!s) return false;
        const cleanS = s.replace(/-/g, "").toUpperCase();
        return cleanS === cleanDisplay || cleanS === cleanSeatName;
      });
      
      if (matches) {
        return "booked";
      }
    }

    return "available";
  };

  const handleConfirmBooking = (busId) => {
    const seatsSelected = selectedSeatsMap[busId] || [];
    if (seatsSelected.length === 0) {
      showAlert("Please select at least one seat to book.");
      return;
    }

    if (!selectedBoardingPoint || !selectedDroppingPoint) {
      showAlert("Please select both boarding and dropping points.");
      return;
    }

    if (addedPassengers.length !== seatsSelected.length) {
      showAlert("Please save the passenger details.");
      return;
    }

    const bus = filteredBuses.find((b) => b.id === busId);
    if (!bus) return;

    const baseFare = seatsSelected.reduce((sum, seatName) => {
      const isUpper = seatName.startsWith("U-");
      const isWindow =
        seatName.endsWith("A") ||
        seatName.endsWith("D") ||
        seatName.includes("A") ||
        seatName.includes("D");
      let p = bus.price;
      if (isWindow) p += 100;
      if (isUpper) p += 200;
      return sum + p;
    }, 0);
    const gst = Math.round(baseFare * 0.18);
    const discount = appliedCoupon ? appliedCoupon.discount : 0;
    const grandTotal = baseFare + gst - discount;
    const pricePerSeat = Math.round(grandTotal / seatsSelected.length);

    const globalBookings = getAllBookings();
    for (const passenger of addedPassengers) {
      if (passenger.gender === "male") {
        const siblingSeatName = getSiblingSeatName(passenger.seat);
        if (siblingSeatName) {
          const siblingInCurrentBooking = addedPassengers.find(p => p.seat === siblingSeatName);
          if (!siblingInCurrentBooking) {
            const siblingBooking = globalBookings.find(
              (b) => {
                if (!b) return false;
                const cleanBSeat = (b.seat || "").replace(/-/g, "").toUpperCase();
                const cleanBOriginal = (b.originalSeatName || "").replace(/-/g, "").toUpperCase();
                const cleanSibling = siblingSeatName.replace(/-/g, "").toUpperCase();
                const cleanDisplay = getDisplaySeatLabel(siblingSeatName).replace(/-/g, "").toUpperCase();
                return b.busName === bus.name &&
                  isSameDate(b.date, searchParams.date) &&
                  b.from.toLowerCase() === bus.from.toLowerCase() &&
                  b.to.toLowerCase() === bus.to.toLowerCase() &&
                  (cleanBOriginal === cleanSibling || cleanBSeat === cleanDisplay || cleanBSeat === cleanSibling);
              }
            );
            if (siblingBooking && siblingBooking.passengerGender === "female" && siblingBooking.travellingAlone === "yes") {
              showAlert(`Booking failed: Seat ${getDisplaySeatLabel(passenger.seat)} cannot be booked by a male passenger because the adjacent seat ${getDisplaySeatLabel(siblingSeatName)} is reserved for a female passenger travelling alone.`);
              return;
            }
          }
        }
      }
    }

    const newBookings = addedPassengers.map((passenger) => {
      return {
        bookingId: `JT${Math.floor(Math.random() * 90000) + 10000}`,
        busName: bus.name,
        from: activeSearch.from,
        to: activeSearch.to,
        dep: bus.dep,
        date: searchParams.date,
        seat: getDisplaySeatLabel(passenger.seat),
        originalSeatName: passenger.seat,
        passengerName: passenger.name.trim(),
        passengerAge: parseInt(passenger.age, 10) || 25,
        passengerGender: passenger.gender || "female",
        travellingAlone: passenger.travellingAlone || "no",
        registeredName: loggedInUser?.fullName || passenger.name || "Passenger",
        registeredMobile: contactPhone || loggedInUser?.mobile || "9347274151",
        boardingPoint: selectedBoardingPoint.name,
        droppingPoint: selectedDroppingPoint.name,
        boardingTime: selectedBoardingPoint.time,
        droppingTime: selectedDroppingPoint.time,
        arr: bus.arr || "--:--",
        duration: bus.duration || "--h --m",
        price: pricePerSeat,
        rating: bus.rating || "4.5",
        paymentMode: selectedPaymentMode || "upi"
      };
    });

    setIsProcessingBooking(true);

    setTimeout(async () => {
      console.log("BOOKING FUNCTION STARTED");
      
      const realUserId = loggedInUser?.id;
      if (!realUserId) {
        console.error("No valid user ID found in Context!");
      }

      try {
        for (const booking of newBookings) {
          console.log("Booking Created:", booking);
          console.log("Sending booking:", booking);
          console.log("Bus ID:", bus.id);
          console.log("BUS OBJECT:", bus);
          console.log("FROM CITY:", bus.fromCity);
          console.log("TO CITY:", bus.toCity);
          
          const bookingPayload = {
            bookingId: booking.bookingId,
            userId: realUserId,
            busId: bus.id,
            fromCity: booking.from,
            toCity: booking.to,
            seatNumber: booking.seat,
            boardingPoint: booking.boardingPoint,
            droppingPoint: booking.droppingPoint,
            journeyDate: booking.date,
            fare: booking.price,
            status: "CONFIRMED",
            offerName: appliedCoupon ? appliedCoupon.code : null,
            offerAmount: appliedCoupon ? appliedCoupon.discount : 0,
            totalSavings: appliedCoupon ? appliedCoupon.discount : 0,
            passengerName: booking.passengerName,
            passengerAge: booking.passengerAge,
            passengerGender: booking.passengerGender,
            age: booking.passengerAge,
            gender: booking.passengerGender
          };
          console.log("Applied Coupon:", appliedCoupon);
          console.log("Booking Payload:", bookingPayload);
            console.log("Booking Object:", booking);
console.log("Booking Payload:", bookingPayload);
console.log("booking.bookingId =", booking.bookingId);

          const response = await axios.post(
            "/api/bookings",
            bookingPayload
          );
          console.log("API RESPONSE:", response.data);
          console.log("Booking Saved:", response.data);
        
        }
      } catch (error) {
        console.error("API ERROR:", error);
      }
      setJustBookedTickets(newBookings);
      setMyBookings(prev => [...newBookings, ...prev]);
      setShowSuccessScreen(true);
      setIsProcessingBooking(false);

      if (loggedInUser) {
        const userId = loggedInUser.id || loggedInUser.userId;
        if (userId) {
          Promise.all([
            axios.get(`/api/bookings/user/${userId}`),
            axios.get(`/api/buses`)
          ])
            .then(([bookingRes, busRes]) => {
              const allBusesFromApi = busRes.data || [];
              const busList = allBusesFromApi.length > 0
                ? allBusesFromApi
                : (buses && buses.length ? buses : JSON.parse(localStorage.getItem("jt_buses") || "[]"));
              const bookings = bookingRes.data.map(b => {
                const busObj = busList.find(bus => Number(bus.id) === Number(b.busId));
                return {
                  ...b,
                  date: b.journeyDate,
                  from: b.fromCity,
                  to: b.toCity,
                  price: b.fare,
                  seat: b.seatNumber,
                  seatNo: b.seatNumber,
                  busName: b.busName || (busObj ? (busObj.busName || busObj.name) : "Jagan Travels"),
                  dep: busObj ? (busObj.departureTime || busObj.dep) : "N/A",
                  arr: busObj ? (busObj.arrivalTime || busObj.arr) : "N/A",
                  duration: busObj ? (busObj.duration || "7h 30m") : "7h 30m"
                };
              });
              if (bookings.length > 0) {
                setMyBookings(bookings);
              }
            })
            .catch(error => console.error("Error fetching user bookings:", error));
        }
      }

      // Save to global bookings list so it marks the seat as sold out for all users/emails
      const existingGlobal = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]");
      const nextGlobal = [...newBookings, ...existingGlobal];
      localStorage.setItem("jt_global_bookings", JSON.stringify(nextGlobal));

      setSelectedSeatsMap((prev) => ({ ...prev, [busId]: [] }));
      setAppliedCoupon(null);
      setCouponCode("");
      setCouponError("");
      setSelectedBoardingPoint(null);
      setSelectedDroppingPoint(null);
      setPassengerDetails({});
      setSelectedPassengerIds([]);
      setPassengerInputs({});
      setAddedPassengers([]);
      window.scrollTo(0, 0);
    }, 4500);
    setShowInlineAddForm(false);

  };

  const toggleProfile = () => {
    setShowProfileDropdown(!showProfileDropdown);
    setShowBookingsDropdown(false);
    setIsEditingProfile(false);
    if (loggedInUser) {
      setEditProfileForm({
        name: loggedInUser.fullName || "",
        mobile: loggedInUser.mobile || "",
        email: loggedInUser.email || "",
        dob: loggedInUser.dob || "",
        gender: loggedInUser.gender || "male",
        profilePic: loggedInUser.profilePic || ""
      });
    }
  };

  const toggleBookings = () => {
    setShowBookingsDropdown(!showBookingsDropdown);
    setShowProfileDropdown(false);
  };

  const handlePolicyScroll = (e) => {
    const container = e.target;
    const containerRect = container.getBoundingClientRect();
    const sections = [
      "highlights",
      "cancellation",
      "boarding",
      "dropping",
      "route",
      "reststop",
      "reviews",
      "safety",
      "other"
    ];
    
    let currentActive = "highlights";
    for (const secId of sections) {
      const el = document.getElementById(`policy-sec-${secId}`);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top - containerRect.top <= 80) {
          currentActive = secId;
        }
      }
    }
    setActiveRightTab(currentActive);
  };

  const handleToggleSeats = (busId) => {
    const bus = filteredBuses.find((b) => b.id === busId);
    if (bus) {
      const operatorCancelledTrips = JSON.parse(localStorage.getItem("jt_operator_cancelled_trips") || "[]") || [];
      const cancelInfo = operatorCancelledTrips.find(
        (t) => t.busId === bus.id && isSameDate(t.date, searchParams.date)
      );
      if (cancelInfo) {
        showAlert(`This bus is cancelled for today (${formatDateToDisplay(searchParams.date)}) due to: ${cancelInfo.reason}. Please try another bus or select another date.`);
        return;
      }
      // Trigger VIEWED_BUS intent update
      updateBookingIntent("VIEWED_BUS", busId);

      // Fetch real booked seats from backend DB for this bus and journey date
      const journeyDate = searchParams.date; // format: YYYY-MM-DD
      axios.get(`/api/bookings/booked-seats?busId=${bus.id}&journeyDate=${journeyDate}`)
        .then(res => {
          setDbBookedSeats(Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {
          setDbBookedSeats([]);
        });
    }
    setSelectedBusForSeats(bus || null);
    setCheckoutStep("seats");
    setSelectedBoardingPoint(null);
    setSelectedDroppingPoint(null);
    setPassengerDetails({});
    setSelectedPassengerIds([]);
    setPassengerInputs({});
    setAddedPassengers([]);
    setShowInlineAddForm(false);
    setActiveRightTab("highlights");
  };

  console.log("API Response (Buses State):", buses);
  console.log("Buses:", buses);
  console.log("Displayed Buses:", availableBuses);

  const renderInteractiveSeat = (bus, seatName) => {
    const isSleeper = seatName.startsWith("U-") || bus.isSleeper || seatName.startsWith("L-A");
    const seatState = getSeatState(bus.id, seatName);
    const seatsSelected = selectedSeatsMap[bus.id] || [];
    const isSelected = seatsSelected.includes(seatName);

    const isUpper = seatName.startsWith("U-");
    const isWindow =
      seatName.endsWith("A") ||
      seatName.endsWith("D") ||
      seatName.includes("A") ||
      seatName.includes("D");
    let seatPrice = bus.price;
    if (isWindow) seatPrice += 100;
    if (isUpper) seatPrice += 200;

    let seatClass = "";
    let content = null;

    if (seatState === "booked") {
      const globalBookings = getAllBookings();
      const targetDate = reschedulingOldBooking ? reschedulingOldBooking.date : searchParams.date;
      const cleanSeatName = seatName.replace(/-/g, "").toUpperCase();
      const cleanDisplay = getDisplaySeatLabel(seatName).replace(/-/g, "").toUpperCase();
      const booking = globalBookings.find(
        (b) => {
          if (!b) return false;
          const cleanBSeat = (b.seat || "").replace(/-/g, "").toUpperCase();
          const cleanBOriginal = (b.originalSeatName || "").replace(/-/g, "").toUpperCase();
          return b.status !== "Cancelled" &&
            b.status !== "AdminCancelled" &&
            b.busName === bus.name &&
            isSameDate(b.date, targetDate) &&
            b.from.toLowerCase() === bus.from.toLowerCase() &&
            b.to.toLowerCase() === bus.to.toLowerCase() &&
            (cleanBOriginal === cleanSeatName || cleanBSeat === cleanDisplay || cleanBSeat === cleanSeatName);
        }
      );
      const gender = booking ? booking.passengerGender : "general";
      
      let fontClass = "font-grey";
      if (gender === "female") fontClass = "font-pink";
      if (gender === "male") fontClass = "font-blue";

      seatClass = `booked ${gender}`;
      content = (
        <div className={`jt-seat-content ${fontClass}`}>
          {isSleeper ? (
            <div className={`jt-icon-sleeper bg-${gender === "female" ? "pink" : gender === "male" ? "blue" : "grey"}`} />
          ) : (
            <SeaterSVG gender={gender} status="booked" />
          )}
          <span className="jt-seat-label">Sold</span>
        </div>
      );
    } else if (isSelected) {
      seatClass = "selected";
      content = (
        <div
          className="jt-seat-content font-green clickable"
          onClick={() => handleToggleSeatSelection(bus.id, seatName)}
        >
          {isSleeper ? (
            <div className="jt-icon-sleeper bg-green" />
          ) : (
            <SeaterSVG gender={getSeatGender(bus.id, seatName)} status="selected" />
          )}
          <span className="jt-seat-label">₹{seatPrice}</span>
        </div>
      );
    } else if (seatState === "female-only") {
      seatClass = "female-only";
      content = (
        <div
          className="jt-seat-content font-pink clickable"
          onClick={() => handleToggleSeatSelection(bus.id, seatName)}
        >
          {isSleeper ? (
            <div className="jt-icon-sleeper outline-pink" />
          ) : (
            <SeaterSVG gender="female" status="available" />
          )}
          <span className="jt-seat-label">₹{seatPrice}</span>
        </div>
      );
    } else if (seatState === "female-reserved") {
      seatClass = "female-reserved";
      content = (
        <div
          className="jt-seat-content font-purple clickable"
          onClick={() => handleToggleSeatSelection(bus.id, seatName)}
          title="Reserved for female passenger (Lady Safety adjacent)"
        >
          {isSleeper ? (
            <div className="jt-icon-sleeper outline-purple" />
          ) : (
            <SeaterSVG gender="female-reserved" status="available" />
          )}
          <span className="jt-seat-label">₹{seatPrice}</span>
        </div>
      );
    } else if (seatState === "male-only") {
      seatClass = "male-only";
      content = (
        <div
          className="jt-seat-content font-blue clickable"
          onClick={() => handleToggleSeatSelection(bus.id, seatName)}
        >
          {isSleeper ? (
            <div className="jt-icon-sleeper outline-blue" />
          ) : (
            <SeaterSVG gender="male" status="available" />
          )}
          <span className="jt-seat-label">₹{seatPrice}</span>
        </div>
      );
    } else {
      seatClass = "available";
      content = (
        <div
          className="jt-seat-content font-green clickable"
          onClick={() => handleToggleSeatSelection(bus.id, seatName)}
        >
          {isSleeper ? (
            <div className="jt-icon-sleeper outline-green" />
          ) : (
            <SeaterSVG gender="general" status="available" />
          )}
          <span className="jt-seat-label">₹{seatPrice}</span>
        </div>
      );
    }

    return (
      <div key={seatName} className={`jt-seat-cell ${seatClass}`}>
        <div className="jt-seat-id-badge">{getDisplaySeatLabel(seatName)}</div>
        {content}
      </div>
    );
  };

  const renderBoardingDroppingSection = (bus) => {
    const boardingPoints = getBoardingPointsForCity(bus.from, bus.dep);
    const droppingPoints = getDroppingPointsForCity(bus.to, bus.arr);

    const preferredBoardingObj = preferredBoarding ? boardingPoints.find(p => p.name === preferredBoarding) : null;
    const preferredDroppingObj = preferredDropping ? droppingPoints.find(p => p.name === preferredDropping) : null;

    const normalBoardingPoints = preferredBoardingObj 
      ? boardingPoints.filter(p => p.name !== preferredBoarding)
      : boardingPoints;

    const normalDroppingPoints = preferredDroppingObj
      ? droppingPoints.filter(p => p.name !== preferredDropping)
      : droppingPoints;

    return (
      <div className="jt-boarding-dropping-container">
    
        <div className="jt-points-column">
          {preferredBoardingObj && (
            <div style={{ marginBottom: "24px" }}>
              <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#94a3b8", letterSpacing: "1px", textTransform: "uppercase", marginBottom: "12px", fontFamily: "'Montserrat', sans-serif" }}>
                Preferred Boarding Point
              </div>
              <div
                className={`jt-point-selection-row ${selectedBoardingPoint?.name === preferredBoardingObj.name ? "selected" : ""}`}
                onClick={() => {
                  setSelectedBoardingPoint(preferredBoardingObj);
                  if (selectedDroppingPoint) {
                    setCheckoutStep("passenger");
                  }
                }}
              >
                <div className="jt-point-time-col">
                  <span className="jt-point-time-large">{preferredBoardingObj.time}</span>
                  <span className="jt-point-date-small">
                    {calculatePointDate(searchParams.date, bus.dep, preferredBoardingObj.time)}
                  </span>
                </div>
                <div className="jt-point-details-col">
                  <span className="jt-point-name-large">{preferredBoardingObj.name}</span>
                  <span className="jt-point-desc-small">{preferredBoardingObj.details}</span>
                </div>
                <div className="jt-point-radio-col">
                  <div className="jt-custom-radio">
                    {selectedBoardingPoint?.name === preferredBoardingObj.name && <div className="jt-custom-radio-fill" />}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="jt-points-header">
            <h3>Boarding points - {bus.from}</h3>
            <span className="jt-points-subtitle">Select Boarding Point in {bus.from}</span>
          </div>
          <div className="jt-points-list">
            {normalBoardingPoints.map((point) => {
              const isSelected = selectedBoardingPoint?.name === point.name;
              return (
                <div
                  key={point.name}
                  className={`jt-point-selection-row ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedBoardingPoint(point);
                    if (selectedDroppingPoint) {
                      setCheckoutStep("passenger");
                    }
                  }}
                >
                  <div className="jt-point-time-col">
                    <span className="jt-point-time-large">{point.time}</span>
                    <span className="jt-point-date-small">
                      {calculatePointDate(searchParams.date, bus.dep, point.time)}
                    </span>
                  </div>
                  <div className="jt-point-details-col">
                    <span className="jt-point-name-large">{point.name}</span>
                    <span className="jt-point-desc-small">{point.details}</span>
                  </div>
                  <div className="jt-point-radio-col">
                    <div className="jt-custom-radio">
                      {isSelected && <div className="jt-custom-radio-fill" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="jt-points-column">
          {preferredDroppingObj && (
            <div style={{ marginBottom: "24px" }}>
              <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#94a3b8", letterSpacing: "1px", textTransform: "uppercase", marginBottom: "12px", fontFamily: "'Montserrat', sans-serif" }}>
                Preferred Dropping Point
              </div>
              <div
                className={`jt-point-selection-row ${selectedDroppingPoint?.name === preferredDroppingObj.name ? "selected" : ""}`}
                onClick={() => {
                  setSelectedDroppingPoint(preferredDroppingObj);
                  if (selectedBoardingPoint) {
                    setCheckoutStep("passenger");
                  }
                }}
              >
                <div className="jt-point-time-col">
                  <span className="jt-point-time-large">{preferredDroppingObj.time}</span>
                  <span className="jt-point-date-small">
                    {calculatePointDate(searchParams.date, bus.dep, preferredDroppingObj.time)}
                  </span>
                </div>
                <div className="jt-point-details-col">
                  <span className="jt-point-name-large">{preferredDroppingObj.name}</span>
                  <span className="jt-point-desc-small">{preferredDroppingObj.details}</span>
                </div>
                <div className="jt-point-radio-col">
                  <div className="jt-custom-radio">
                    {selectedDroppingPoint?.name === preferredDroppingObj.name && <div className="jt-custom-radio-fill" />}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="jt-points-header">
            <h3>Dropping points - {bus.to}</h3>
            <span className="jt-points-subtitle">Select Dropping Point in {bus.to}</span>
          </div>
          <div className="jt-points-list">
            {normalDroppingPoints.map((point) => {
              const isSelected = selectedDroppingPoint?.name === point.name;
              return (
                <div
                  key={point.name}
                  className={`jt-point-selection-row ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedDroppingPoint(point);
                    if (selectedBoardingPoint) {
                      setCheckoutStep("passenger");
                    }
                  }}
                >
                  <div className="jt-point-time-col">
                    <span className="jt-point-time-large">{point.time}</span>
                    <span className="jt-point-date-small">
                      {calculatePointDate(searchParams.date, bus.dep, point.time)}
                    </span>
                  </div>
                  <div className="jt-point-details-col">
                    <span className="jt-point-name-large">{point.name}</span>
                    <span className="jt-point-desc-small">{point.details}</span>
                  </div>
                  <div className="jt-point-radio-col">
                    <div className="jt-custom-radio">
                      {isSelected && <div className="jt-custom-radio-fill" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderPassengerInfoSection = (bus, seatsSelected) => {
    const nextAvailableSeat = seatsSelected.find(
      (seat) => !addedPassengers.some((p) => p.seat === seat)
    );

    const getSiblingGenderConstraint = (seatName) => {
      if (!seatName) return null;
      const siblingName = getSiblingSeatName(seatName);
      if (!siblingName) return null;
      
      const globalBookings = getAllBookings();
      const siblingBooking = globalBookings.find(
        (b) => {
          if (!b) return false;
          const cleanBSeat = (b.seat || "").replace(/-/g, "").toUpperCase();
          const cleanBOriginal = (b.originalSeatName || "").replace(/-/g, "").toUpperCase();
          const cleanSibling = siblingName.replace(/-/g, "").toUpperCase();
          const cleanDisplay = getDisplaySeatLabel(siblingName).replace(/-/g, "").toUpperCase();
          return b.busName === bus.name &&
            isSameDate(b.date, searchParams.date) &&
            b.from.toLowerCase() === bus.from.toLowerCase() &&
            b.to.toLowerCase() === bus.to.toLowerCase() &&
            (cleanBOriginal === cleanSibling || cleanBSeat === cleanDisplay || cleanBSeat === cleanSibling);
        }
      );
      if (siblingBooking && siblingBooking.passengerGender === "female" && siblingBooking.travellingAlone === "yes") {
        return "female";
      }

      const siblingSelected = addedPassengers.find((p) => p.seat === siblingName);
      if (siblingSelected && siblingSelected.gender === "female" && siblingSelected.travellingAlone === "yes") {
        return "female";
      }

      return null;
    };

    const siblingGender = nextAvailableSeat ? getSiblingGenderConstraint(nextAvailableSeat) : null;

    const handleAddPassengerClick = () => {
      const defaultGender = siblingGender || "male";
      if (addedPassengers.length === 0 && loggedInUser) {
        setTempPassengerForm({
          name: loggedInUser.fullName || "",
          age: "",
          gender: defaultGender,
          travellingAlone: "no"
        });
      } else {
        setTempPassengerForm({ name: "", age: "", gender: defaultGender, travellingAlone: "no" });
      }
      setShowInlineAddForm(true);
    };

    const handleSavePassenger = () => {
      if (!tempPassengerForm.name.trim() || !tempPassengerForm.age) {
        showAlert("Please fill in Name and Age.");
        return;
      }
      if (!nextAvailableSeat) {
        showAlert("All seats have already been assigned a passenger.");
        return;
      }

      const siblingSeatName = getSiblingSeatName(nextAvailableSeat);
      if (siblingSeatName && !seatsSelected.includes(siblingSeatName)) {
        const globalBookings = getAllBookings();
        const siblingBooking = globalBookings.find(
          (b) => {
            if (!b) return false;
            const cleanBSeat = (b.seat || "").replace(/-/g, "").toUpperCase();
            const cleanBOriginal = (b.originalSeatName || "").replace(/-/g, "").toUpperCase();
            const cleanSibling = siblingSeatName.replace(/-/g, "").toUpperCase();
            const cleanDisplay = getDisplaySeatLabel(siblingSeatName).replace(/-/g, "").toUpperCase();
            return b.busName === bus.name &&
              isSameDate(b.date, searchParams.date) &&
              b.from.toLowerCase() === bus.from.toLowerCase() &&
              b.to.toLowerCase() === bus.to.toLowerCase() &&
              (cleanBOriginal === cleanSibling || cleanBSeat === cleanDisplay || cleanBSeat === cleanSibling);
          }
        );
        if (siblingBooking && siblingBooking.passengerGender === "female" && siblingBooking.travellingAlone === "yes" && tempPassengerForm.gender === "male") {
          showAlert(`Seat ${getDisplaySeatLabel(nextAvailableSeat)} can only be booked by a female passenger because the adjacent seat ${getDisplaySeatLabel(siblingSeatName)} is booked by a female travelling alone.`);
          return;
        }
      }
      
      const newPassenger = {
        name: tempPassengerForm.name,
        age: tempPassengerForm.age,
        gender: tempPassengerForm.gender,
        seat: nextAvailableSeat,
        travellingAlone: tempPassengerForm.gender === "female" ? (tempPassengerForm.travellingAlone || "no") : "no"
      };

      setAddedPassengers((prev) => [...prev, newPassenger]);
      setTempPassengerForm({ name: "", age: "", gender: "male" });
      setShowInlineAddForm(false);
    };

    const handleRemovePassenger = (seatToRemove) => {
      setAddedPassengers((prev) => prev.filter((p) => p.seat !== seatToRemove));
    };

    return (
      <div className="jt-passenger-checkout-flow">
       
        <div className="jt-passenger-info-sub-header">
          <div className="jt-seat-pill-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '6px' }}>
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>{seatsSelected.length} {seatsSelected.length === 1 ? "seat" : "seats"}</span>
          </div>
          <span className="jt-view-details-link">View details</span>
        </div>

        <div className="jt-jagan-card">
          <div className="jt-card-header-row">
            <div>
              <h3 className="jt-card-title">Contact details</h3>
              <p className="jt-card-subtitle">Ticket details will be sent to</p>
            </div>
            <button className="jt-edit-card-link" type="button">Edit</button>
          </div>
          <div className="jt-contact-details-body">
            <div className="jt-contact-row">
              <svg className="jt-contact-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
              </svg>
              <span className="jt-contact-text">+91 {contactPhone || "9347274151"}</span>
            </div>
            <div className="jt-contact-row">
              <svg className="jt-contact-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                <polyline points="22,6 12,13 2,6"/>
              </svg>
              <span className="jt-contact-text">{contactEmail || "priya194805@gmail.com"}</span>
            </div>
            <div className="jt-contact-row">
              <svg className="jt-contact-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <span className="jt-contact-text">Telangana</span>
            </div>
            <div className="jt-whatsapp-communication-pill">
              <div className="jt-whatsapp-icon-bg">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.457L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.63-1.023-5.101-2.885-6.963C16.59 2.015 14.117 1.01 11.5 1.01c-5.436 0-9.861 4.372-9.865 9.8-.001 1.945.548 3.84 1.589 5.485L2.24 21.75l5.59-1.46c.01-.01.01-.01.01-.01z"/>
                </svg>
              </div>
              <span className="jt-whatsapp-text">WhatsApp communication enabled</span>
            </div>
          </div>
        </div>

        <div className="jt-jagan-card">
          <div className="jt-card-header-row">
            <div>
              <h3 className="jt-card-title">Passenger details</h3>
              <p className="jt-card-subtitle">{addedPassengers.length}/{seatsSelected.length} Added</p>
            </div>
          </div>

          <div className="jt-passenger-details-body">
            {nextAvailableSeat && !showInlineAddForm && (
              <button
                type="button"
                className="jt-add-new-passenger-btn-custom"
                onClick={handleAddPassengerClick}
                style={{ width: "100%", padding: "14px", border: "1px dashed #cf2e2e", background: "#fff5f5", borderRadius: "10px", color: "#cf2e2e", fontWeight: "700", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", cursor: "pointer", transition: "all 0.2s" }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Add Passenger {addedPassengers.length + 1} (for Seat {getDisplaySeatLabel(nextAvailableSeat)})
              </button>
            )}

            {showInlineAddForm && (
              <div className="jt-passenger-input-block jt-inline-form-block" style={{ border: "2px solid #cf2e2e", background: "#fefefe", padding: "20px", borderRadius: "10px" }}>
                <div className="jt-passenger-input-block-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px dashed #e0e0e0", paddingBottom: "12px", marginBottom: "16px" }}>
                  <span className="jt-passenger-index-title" style={{ color: "#cf2e2e", fontWeight: "700" }}>
                    👤 Enter Passenger {addedPassengers.length + 1} Details
                  </span>
                  <span className="jt-passenger-seat-subtitle" style={{ background: "#ffebeb", color: "#cf2e2e", padding: "4px 10px", borderRadius: "4px" }}>
                    Seat {getDisplaySeatLabel(nextAvailableSeat)}
                  </span>
                </div>

                <div className="jt-passenger-fields-row" style={{ display: "grid", gridTemplateColumns: "2fr 1fr 2fr", gap: "16px", marginBottom: "16px" }}>
                  <div className="jt-passenger-field-group">
                    <label className="jt-passenger-field-label" style={{ fontSize: "0.82rem", fontWeight: "600", color: "#666" }}>Name *</label>
                    <input
                      type="text"
                      className="jt-passenger-input-text"
                      placeholder="Name"
                      value={tempPassengerForm.name}
                      onChange={(e) => setTempPassengerForm({ ...tempPassengerForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="jt-passenger-field-group">
                    <label className="jt-passenger-field-label" style={{ fontSize: "0.82rem", fontWeight: "600", color: "#666" }}>Age *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="jt-passenger-input-text"
                      placeholder="Age"
                      value={tempPassengerForm.age}
                      onChange={(e) => setTempPassengerForm({ ...tempPassengerForm, age: e.target.value.replace(/\D/g, "") })}
                      required
                    />
                  </div>

                  <div className="jt-passenger-field-group">
                    <label className="jt-passenger-field-label" style={{ fontSize: "0.82rem", fontWeight: "600", color: "#666" }}>Gender</label>
                     <div className="jt-gender-toggle-row-inline">
                      <button
                        type="button"
                        className={`jt-gender-btn-inline ${tempPassengerForm.gender === "male" ? "male-active" : ""}`}
                        onClick={() => setTempPassengerForm({ ...tempPassengerForm, gender: "male" })}
                        disabled={siblingGender === "female"}
                        style={siblingGender === "female" ? { opacity: 0.5, cursor: "not-allowed" } : {}}
                      >
                        Male
                      </button>
                      <button
                        type="button"
                        className={`jt-gender-btn-inline ${tempPassengerForm.gender === "female" ? "female-active" : ""}`}
                        onClick={() => setTempPassengerForm({ ...tempPassengerForm, gender: "female" })}
                      >
                        Female
                      </button>
                    </div>
                    {siblingGender === "female" && (
                      <span style={{ fontSize: "0.72rem", color: "#cf2e2e", fontWeight: "700", marginTop: "4px", display: "block" }}>
                        Restricted to Female (adjacent seat is female)
                      </span>
                    )}
                  </div>
                </div>

                {tempPassengerForm.gender === "female" && getSiblingSeatName(nextAvailableSeat) && (
                  <div className="jt-travelling-alone-question-container" style={{ margin: "0 0 16px 0", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <label style={{ fontSize: "0.82rem", fontWeight: "600", color: "#666" }}>Are you travelling alone? *</label>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button
                        type="button"
                        className={`jt-gender-btn-inline ${tempPassengerForm.travellingAlone === "yes" ? "yes-active" : ""}`}
                        onClick={() => setTempPassengerForm({ ...tempPassengerForm, travellingAlone: "yes" })}
                        style={{
                          padding: "6px 16px",
                          borderRadius: "6px",
                          cursor: "pointer",
                          border: "1px solid " + (tempPassengerForm.travellingAlone === "yes" ? "#cf2e2e" : "#ccc"),
                          background: tempPassengerForm.travellingAlone === "yes" ? "#cf2e2e" : "#fff",
                          color: tempPassengerForm.travellingAlone === "yes" ? "#fff" : "#333",
                          fontWeight: "700",
                          transition: "all 0.2s"
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        className={`jt-gender-btn-inline ${tempPassengerForm.travellingAlone === "no" ? "no-active" : ""}`}
                        onClick={() => setTempPassengerForm({ ...tempPassengerForm, travellingAlone: "no" })}
                        style={{
                          padding: "6px 16px",
                          borderRadius: "6px",
                          cursor: "pointer",
                          border: "1px solid " + (tempPassengerForm.travellingAlone === "no" ? "#cf2e2e" : "#ccc"),
                          background: tempPassengerForm.travellingAlone === "no" ? "#cf2e2e" : "#fff",
                          color: tempPassengerForm.travellingAlone === "no" ? "#fff" : "#333",
                          fontWeight: "700",
                          transition: "all 0.2s"
                        }}
                      >
                        No
                      </button>
                    </div>
                    <span style={{ fontSize: "0.75rem", color: "#666", fontStyle: "italic" }}>
                      {tempPassengerForm.travellingAlone === "yes"
                        ? "Yes: Adjacent seat is restricted for female passengers only."
                        : "No: Adjacent seat is open to all genders (families & couples can sit together)."}
                    </span>
                  </div>
                )}

                <div className="jt-form-buttons-row" style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="jt-form-cancel-btn"
                    onClick={() => {
                      setShowInlineAddForm(false);
                      setTempPassengerForm({ name: "", age: "", gender: "female" });
                    }}
                    style={{ padding: "8px 16px", border: "1px solid #ccc", background: "#fff", color: "#666", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="jt-form-save-btn"
                    onClick={handleSavePassenger}
                    style={{ padding: "8px 16px", border: "none", background: "#cf2e2e", color: "#fff", borderRadius: "6px", cursor: "pointer", fontWeight: "700" }}
                  >
                    Save Details
                  </button>
                </div>
              </div>
            )}

            {addedPassengers.length > 0 && (
              <div className="jt-added-passengers-display-list" style={{ marginTop: "20px" }}>
                <h4 style={{ margin: "0 0 12px 0", color: "#444", fontSize: "0.95rem", fontWeight: "700" }}>Added Passengers</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {addedPassengers.map((p, idx) => (
                    <div
                      key={p.seat}
                      className="jt-passenger-display-row"
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", border: "1px solid #e0e0e0", borderRadius: "8px", background: "#fafafa" }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ background: "#ffebeb", color: "#cf2e2e", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "700", fontSize: "0.88rem" }}>
                          {idx + 1}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontWeight: "700", color: "#333", fontSize: "0.92rem" }}>{p.name}</span>
                          <span style={{ fontSize: "0.8rem", color: "#777", fontWeight: "500" }}>
                            {p.gender === "female" ? "Female" : "Male"}, {p.age} Years · <strong style={{ color: "#059669" }}>Seat {getDisplaySeatLabel(p.seat)}</strong>
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePassenger(p.seat)}
                        style={{ border: "none", background: "transparent", color: "#cf2e2e", cursor: "pointer", fontSize: "0.85rem", fontWeight: "700", textDecoration: "underline" }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderBookingSuccessPage = () => {
    const isRescheduled = justBookedTickets.length > 0 && justBookedTickets[0].isRescheduled;
    const diff = justBookedTickets.length > 0 ? justBookedTickets[0].diff : 0;

    return (
      <div className="jt-dashboard-page" style={{background: "#f8fafc", padding: "40px 20px", minHeight: "100vh"}}>
        <div style={{maxWidth: "860px", margin: "0 auto", width: "100%"}}>
          
          <div style={{
            background: "#ffffff",
            borderRadius: "24px",
            padding: "40px 30px",
            border: "1.5px solid #e2e8f0",
            boxShadow: "0 20px 40px rgba(0,0,0,0.06)",
            display: "flex",
            flexDirection: "column",
            gap: "32px",
            alignItems: "center"
          }}>
            
            <div style={{textAlign: "center", width: "100%"}}>
              <div style={{width: "64px", height: "64px", borderRadius: "50%", background: "#ecfdf5", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2rem", margin: "0 auto 16px auto", border: "1.5px solid #a7f3d0"}}>
                ✓
              </div>
              <h2 style={{fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "2rem", color: "#1e293b", margin: "0 0 8px 0"}}>
                {isRescheduled ? "Rescheduled Successfully!" : "Booking Confirmed!"}
              </h2>
              <p style={{fontSize: "1.05rem", color: "#64748b", margin: 0, fontWeight: 500}}>
                {isRescheduled 
                  ? (diff > 0 ? `Payment of ₹${diff} successful. Your trip has been rescheduled.` : "No additional payment required.")
                  : "Congratulations! Your ticket has been booked successfully."}
              </p>
            </div>

            <div style={{width: "100%", height: "1px", background: "#e2e8f0"}} />

            <div style={{width: "100%"}}>
              <h3 style={{fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.2rem", color: "#475569", margin: "0 0 20px 0", display: "flex", alignItems: "center", gap: "8px", textAlign: "left"}}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5">
                  <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
                </svg>
                Your Boarding Pass{justBookedTickets.length > 1 ? "es" : ""}
              </h3>

              <div style={{display: "flex", flexDirection: "column", gap: "20px", width: "100%"}}>
                {justBookedTickets.map((b) => (
                  <div key={b.bookingId} className="jt-detailed-ticket" style={{position: "relative", boxShadow: "0 10px 30px rgba(0,0,0,0.08)", margin: "0 auto", display: "flex", width: "100%"}}>
                    
                    <div className="jt-ticket-cut jt-ticket-cut-top" />
                    <div className="jt-ticket-cut jt-ticket-cut-bottom" />
                    
                    <div className="jt-ticket-main-section" style={{flex: 1}}>
                      <div className="jt-ticket-brand-header">
                        <span className="jt-ticket-brand-logo">JAGAN TRAVELS</span>
                        <span className="jt-ticket-badge" style={{background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0"}}>CONFIRMED PASS</span>
                      </div>
                      
                      <div className="jt-ticket-route-row">
                        <div className="jt-route-station">
                          <span className="jt-station-code">{b.from.substring(0, 3).toUpperCase()}</span>
                          <span className="jt-station-name">{b.from}</span>
                        </div>
                        <div className="jt-route-arrow-connector">
                          <span className="jt-route-duration">{b.duration}</span>
                          <div className="jt-route-connector-line" />
                          <span className="jt-route-rating">★ {b.rating}</span>
                        </div>
                        <div className="jt-route-station">
                          <span className="jt-station-code">{b.to.substring(0, 3).toUpperCase()}</span>
                          <span className="jt-station-name">{b.to}</span>
                        </div>
                      </div>
                      
                      <div className="jt-ticket-info-grid">
                        <div className="jt-info-item">
                          <span className="jt-info-lbl">BUS SERVICE</span>
                          <span className="jt-info-val">{b.busName}</span>
                        </div>
                        <div className="jt-info-item">
                          <span className="jt-info-lbl">BOARDING POINT</span>
                          <span className="jt-info-val">{b.boardingPoint || b.from}</span>
                          <span className="jt-info-subval">Time: {b.boardingTime || b.dep} · Date: {b.date}</span>
                        </div>
                        <div className="jt-info-item">
                          <span className="jt-info-lbl">DROPPING POINT</span>
                          <span className="jt-info-val">{b.droppingPoint || b.to}</span>
                          <span className="jt-info-subval">Time: {b.droppingTime || b.arr} · Date: {b.date}</span>
                        </div>
                        <div className="jt-info-item">
                          <span className="jt-info-lbl">PASSENGER NAME</span>
                          <span className="jt-info-val">{b.passengerName}</span>
                          <span className="jt-info-subval">Age: {b.passengerAge || b.age || "--"} · Gender: {(b.passengerGender || b.gender || "--").toUpperCase()}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="jt-ticket-stub-section">
                      <div className="jt-stub-header">
                        <span className="jt-stub-lbl-small">SEAT NUMBER</span>
                        <span className="jt-stub-seat-number" style={{color: "#10b981"}}>{b.seat}</span>
                      </div>
                      
                      <div className="jt-stub-details">
                        <div className="jt-stub-detail-item">
                          <span className="jt-stub-lbl">FARE PAID</span>
                          <span className="jt-stub-val font-red">₹{b.price}</span>
                        </div>
                        <div className="jt-stub-detail-item">
                          <span className="jt-stub-lbl">GATE/PLATFORM</span>
                          <span className="jt-stub-val">PF-4</span>
                        </div>
                      </div>
                      
                      <div className="jt-stub-barcode-area">
                        <div className="jt-stub-barcode-lines">
                          <div className="barcode-line w-2" />
                          <div className="barcode-line w-4" />
                          <div className="barcode-line w-1" />
                          <div className="barcode-line w-3" />
                          <div className="barcode-line w-1" />
                          <div className="barcode-line w-2" />
                          <div className="barcode-line w-4" />
                          <div className="barcode-line w-1" />
                          <div className="barcode-line w-2" />
                        </div>
                        <span className="jt-stub-ticket-id">{b.bookingId}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{width: "100%", height: "1px", background: "#e2e8f0"}} />

            <div style={{display: "flex", gap: "16px", width: "100%", justifyContent: "center"}}>
              <button
                type="button"
                style={{padding: "14px 28px", border: "1.5px solid #cbd5e1", background: "#ffffff", color: "#334155", borderRadius: "12px", fontWeight: "700", cursor: "pointer", transition: "0.2s", fontFamily: "'Montserrat', sans-serif"}}
                onClick={() => {
                  setJustBookedTickets([]);
                  setShowSuccessScreen(false);
                  setSelectedBusForSeats(null);
                  setReschedulingOldBooking(null);
                  setCheckoutStep("seats");
                  setShowBookingsPage(true);
                  setSearchBookingId("");
                  setSearchBookingEmail("");
                  setSearchedBookingTicket(null);
                }}
              >
                Go to Manage Bookings
              </button>
              <button
                type="button"
                style={{padding: "14px 28px", border: "none", background: "#cf2e2e", color: "#ffffff", borderRadius: "12px", fontWeight: "700", cursor: "pointer", transition: "0.2s", fontFamily: "'Montserrat', sans-serif", boxShadow: "0 4px 14px rgba(207,46,46,0.3)"}}
                onClick={() => {
                  setJustBookedTickets([]);
                  setShowSuccessScreen(false);
                  setSelectedBusForSeats(null);
                  setReschedulingOldBooking(null);
                  setCheckoutStep("seats");
                }}
              >
                Book Another Ticket
              </button>
            </div>

          </div>
        </div>
      </div>
    );
  };

  const renderSeatSelectionPage = (bus) => {
    if (showSuccessScreen) {
      return renderBookingSuccessPage();
    }
    const seatsSelected = selectedSeatsMap[bus.id] || [];
    const totalSelectedPrice = seatsSelected.reduce((sum, seatName) => {
      const isUpper = seatName.startsWith("U-");
      const isWindow =
        seatName.endsWith("A") ||
        seatName.endsWith("D") ||
        seatName.includes("A") ||
        seatName.includes("D");
      let p = bus.price;
      if (isWindow) p += 100;
      if (isUpper) p += 200;
      return sum + p;
    }, 0);

    return (
      <div className="jt-dashboard-page">
        <div className={`jt-checkout-page${seatsSelected.length > 0 ? " has-sticky-bar" : ""}`}>
          {/* Checkout Header */}
          <div className="jt-checkout-header">
            <div className="jt-checkout-header-left">
              <button
                type="button"
                className="jt-checkout-back-btn"
                onClick={() => {
                  setSelectedBusForSeats(null);
                  setReschedulingOldBooking(null);
                }}
                title="Back to buses"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </button>
              <span className="jt-checkout-route-title">
                {activeSearch.from || bus.from} → {activeSearch.to || bus.to}
              </span>
              <button
                type="button"
                className="jt-checkout-close-btn"
                onClick={() => {
                  setSelectedBusForSeats(null);
                  setReschedulingOldBooking(null);
                }}
                title="Close"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="jt-checkout-header-right">
              <div 
                className="jt-promo-badge" 
                style={{ cursor: "pointer" }}
                onClick={() => {
                  setAppliedCoupon({ code: "WOMEN100", discount: 100 });
                  setCouponCode("WOMEN");
                  setExpandedCoupon(true);
                  showAlert("Coupon 'WOMEN100' applied successfully! ₹100 Discount added.");
                }}
              >
                <span className="jt-promo-lbl-top">Women</span>
                <span className="jt-promo-val-top">₹100 OFF</span>
              </div>
            </div>
          </div>

          <div className="jt-checkout-sub-tabs">
            <span
              className={`jt-checkout-sub-tab ${checkoutStep === "seats" ? "active" : ""}`}
              onClick={() => setCheckoutStep("seats")}
            >
              Select seats
            </span>
            <span
              className={`jt-checkout-sub-tab ${checkoutStep === "boarding-dropping" ? "active" : ""}`}
              onClick={() => {
                if (seatsSelected.length > 0) setCheckoutStep("boarding-dropping");
                else showAlert("Please select seats first.");
              }}
            >
              Board/Drop point
            </span>
            <span
              className={`jt-checkout-sub-tab ${checkoutStep === "passenger" ? "active" : ""}`}
              onClick={() => {
                if (seatsSelected.length === 0) {
                  showAlert("Please select seats first.");
                } else if (!selectedBoardingPoint || !selectedDroppingPoint) {
                  showAlert("Please select boarding & dropping points first.");
                } else {
                  setCheckoutStep("passenger");
                }
              }}
            >
              Passenger Info
            </span>
            <span
              className={`jt-checkout-sub-tab ${checkoutStep === "payment" ? "active" : ""}`}
              onClick={() => {
                if (seatsSelected.length === 0) {
                  showAlert("Please select seats first.");
                } else if (!selectedBoardingPoint || !selectedDroppingPoint) {
                  showAlert("Please select boarding & dropping points first.");
                } else if (addedPassengers.length !== seatsSelected.length) {
                  showAlert("Please save the passenger details.");
                } else {
                  setCheckoutStep("payment");
                }
              }}
            >
              Payment
            </span>
          </div>

          <div className="jt-checkout-content-grid">
            {checkoutStep === "seats" && (
              <div className="jt-checkout-left-col">
                <div className="jt-checkout-decks-card">
                  <div className="jt-decks-container">
                    {/* Lower Deck */}
                    <div className="jt-deck-column">
                      <div className="jt-deck-title">
                        Lower deck
                        <div className="jt-steering-wheel" title="Front of bus">
                          <div className="jt-wheel-rim">
                            <div className="jt-wheel-hub" />
                            <div className="jt-wheel-spoke spoke-v" />
                            <div className="jt-wheel-spoke spoke-h" />
                          </div>
                        </div>
                      </div>
                      <div className="jt-deck-grid">
                        {Array.from({ length: 6 }).map((_, rowIndex) => {
                          const row = rowIndex + 1;
                          const leftSeatName = `L-A${row}`;
                          const rightAisleName = `L-C${row}`;
                          const rightWindowName = `L-D${row}`;

                          return (
                            <div key={`L-row-${row}`} className="jt-deck-row">
                              <div className="jt-seat-col-left">
                                {renderInteractiveSeat(bus, leftSeatName)}
                              </div>
                              <div className="jt-seat-col-right">
                                {renderInteractiveSeat(bus, rightAisleName)}
                                <div className="jt-seat-side-gap" />
                                {renderInteractiveSeat(bus, rightWindowName)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="jt-deck-column">
                      <div className="jt-deck-title">Upper deck</div>
                      <div className="jt-deck-grid">
                        {Array.from({ length: 6 }).map((_, rowIndex) => {
                          const row = rowIndex + 1;
                          const leftSeatName = `U-A${row}`;
                          const rightAisleName = `U-C${row}`;
                          const rightWindowName = `U-D${row}`;

                          return (
                            <div key={`U-row-${row}`} className="jt-deck-row">
                              <div className="jt-seat-col-left">
                                {renderInteractiveSeat(bus, leftSeatName)}
                              </div>
                              <div className="jt-seat-col-right">
                                {renderInteractiveSeat(bus, rightAisleName)}
                                <div className="jt-seat-side-gap" />
                                {renderInteractiveSeat(bus, rightWindowName)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="jt-seat-legend-section border-legend-left">
                  <div className="jt-legend-title">Know your seat types</div>
                  <table className="jt-legend-table">
                    <thead>
                      <tr>
                        <th className="text-left">Seat Types</th>
                        <th>Seater</th>
                        <th>Sleeper</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="text-left">Available</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="general" status="available" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper outline-green" />
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="text-left">Available only for male passenger</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="male" status="available" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper outline-blue" />
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="text-left">Available only for female passenger</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="female" status="available" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper outline-pink" />
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="text-left">Female-Reserved (Lady Safety adjacent)</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="female-reserved" status="available" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper outline-purple" />
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="text-left">Already booked / Sold</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="general" status="booked" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper bg-grey" />
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="text-left">Selected by you</td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <SeaterSVG gender="general" status="selected" />
                          </div>
                        </td>
                        <td>
                          <div className="jt-legend-icon-container">
                            <div className="jt-icon-sleeper bg-green" />
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {checkoutStep === "boarding-dropping" && (
              <div className="jt-checkout-left-col">
                {renderBoardingDroppingSection(bus)}
              </div>
            )}

            {checkoutStep === "passenger" && (
              <div className="jt-checkout-left-col">
                {renderPassengerInfoSection(bus, seatsSelected)}
              </div>
            )}

            {checkoutStep === "payment" && (() => {
              const baseFare = totalSelectedPrice;

              // 1. Group booking discount
              let groupPct = 0;
              const count = seatsSelected.length;
              if (count >= 10) groupPct = 15;
              else if (count >= 6) groupPct = 10;
              else if (count >= 4) groupPct = 5;

              // 2. Loyalty level discount
              let loyaltyPct = 0;
              const loyaltyLevel = loggedInUser?.loyaltyLevel || "Bronze";
              if (loyaltyLevel.toLowerCase() === "platinum") loyaltyPct = 15;
              else if (loyaltyLevel.toLowerCase() === "gold") loyaltyPct = 10;
              else if (loyaltyLevel.toLowerCase() === "silver") loyaltyPct = 5;

              // 3. Early Bird discount
              const ymdDate = searchParams.date;
              const journeyDate = new Date(ymdDate);
              const todayDate = new Date();
              const diffDays = Math.ceil((journeyDate - todayDate) / (1000 * 60 * 60 * 24));
              let earlyBirdPct = 0;
              if (diffDays >= 60) earlyBirdPct = 20;
              else if (diffDays >= 45) earlyBirdPct = 15;
              else if (diffDays >= 30) earlyBirdPct = 10;
              else if (diffDays >= 15) earlyBirdPct = 5;

              // 4. Flash Sale discount
              let flashPct = 0;
              const depParts = (bus.departureTime || "22:00").split(":");
              const depHour = parseInt(depParts[0]) || 20;
              const depMin = parseInt(depParts[1]) || 0;
              const now = new Date();
              const depToday = new Date();
              depToday.setHours(depHour, depMin, 0, 0);
              const diffHrs = (depToday - now) / (1000 * 60 * 60);
              const isToday = new Date(ymdDate).toDateString() === new Date().toDateString();
              const occupancyPct = ((bus.totalSeats - bus.availableSeats) / bus.totalSeats) * 100;

              if (isToday && diffHrs > 0 && diffHrs <= 3 && occupancyPct < 20) {
                flashPct = 25;
              }

              // Apply 40% cap on passenger discounts
              const combinedDiscountPct = Math.min(40, groupPct + loyaltyPct + earlyBirdPct + flashPct);
              const totalSeatDiscount = Math.round(baseFare * combinedDiscountPct / 100.0);

              const gst = Math.round((baseFare - totalSeatDiscount) * 0.18);
              const discount = appliedCoupon ? appliedCoupon.discount : 0;
              const grandTotal = baseFare - totalSeatDiscount + gst - discount;

              return (
                <div className="jt-payment-fullpage">
                  <div className="jt-payment-left">

                    <div className="jt-pay-trust-row" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                      <span className="jt-pay-trust-item" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", fontWeight: "600", color: "#475569" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        Secure Payment
                      </span>
                      <span className="jt-pay-trust-item" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", fontWeight: "600", color: "#475569" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                        Superfast Refunds
                      </span>
                      <span className="jt-pay-trust-item" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", fontWeight: "600", color: "#475569" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 11 11 13 15 9"/></svg>
                        Jagan Travels Assured
                      </span>
                    </div>

                    <div className="jt-pay-section-card">
                      <div
                        className="jt-pay-accordion-header"
                        onClick={() => setExpandedCoupon(!expandedCoupon)}
                      >
                        <span className="jt-pay-acc-label">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="6" width="22" height="13" rx="2"/><path d="M1 10h22"/></svg>
                          &nbsp; Have a coupon code?
                          {appliedCoupon && <span className="jt-pay-coupon-applied-tag">✓ Applied</span>}
                        </span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: expandedCoupon ? "rotate(180deg)" : "rotate(0deg)", transition: "0.2s" }}><path d="M6 9l6 6 6-6"/></svg>
                      </div>
                      {expandedCoupon && (
                        <div className="jt-pay-coupon-body">
                          {appliedCoupon ? (
                            <div className="jt-pay-coupon-applied-row">
                              <span className="jt-pay-coupon-code-tag" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                                {appliedCoupon.code} — ₹{appliedCoupon.discount} OFF
                              </span>
                              <button className="jt-pay-remove-coupon" onClick={handleRemoveCoupon}>Remove</button>
                            </div>
                          ) : (
                            <>
                              <form onSubmit={(e) => handleApplyCoupon(e, null, baseFare, { from: bus.from, to: bus.to })} className="jt-pay-coupon-form">
                                <input
                                  type="text"
                                  className="jt-pay-coupon-input"
                                  placeholder="Enter coupon code (e.g. WELCOME100)"
                                  value={couponCode}
                                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                />
                                <button type="submit" className="jt-pay-coupon-apply-btn">Apply</button>
                              </form>
                              {couponError && <p className="jt-pay-coupon-error">{couponError}</p>}
                              <div style={{ marginTop: "8px" }}>
                                <div style={{ fontSize: "0.72rem", fontWeight: "700", color: "#065f46", marginBottom: "6px" }}>
                                  Unlocked for you ({userOffersData?.userStats?.totalTrips ?? 0} total trips · {userOffersData?.userStats?.recentTrips30d ?? 0} in last 30 days):
                                </div>
                                <div className="jt-pay-coupon-chips">
                                  {(Array.isArray(userOffersData?.unlockedOffers) && userOffersData.unlockedOffers.length > 0
                                    ? userOffersData.unlockedOffers
                                    : [{ offerCode: "JAGAN50", discountLabel: "₹50 OFF" }]
                                  ).map((o) => (
                                    <span
                                      key={o.offerCode}
                                      className="jt-pay-coupon-chip"
                                      title={o.reason || o.description}
                                      onClick={() => handleApplyCoupon(null, o.offerCode, baseFare, { from: bus.from, to: bus.to })}
                                    >
                                      {o.offerCode} ({o.discountLabel})
                                    </span>
                                  ))}
                                </div>
                                {Array.isArray(userOffersData?.lockedOffers) && userOffersData.lockedOffers.length > 0 && (
                                  <div style={{ marginTop: "8px", fontSize: "0.7rem", color: "#64748b", display: "flex", flexDirection: "column", gap: "3px" }}>
                                    {userOffersData.lockedOffers.slice(0, 2).map((o) => (
                                      <div key={o.offerCode}>
                                        <strong>{o.offerCode} ({o.discountLabel}):</strong> {o.reason}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="jt-pay-section-card">
                      <div
                        className={`jt-pay-mode-header${selectedPaymentMode === "upi" ? " active" : ""}`}
                        onClick={() => setSelectedPaymentMode(selectedPaymentMode === "upi" ? null : "upi")}
                      >
                        <span className="jt-pay-mode-label">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3M17 14h3v3M14 17h3v3"/></svg>
                          &nbsp; UPI
                        </span>
                        <div className="jt-pay-mode-radio" style={{ background: selectedPaymentMode === "upi" ? "#cf2e2e" : "transparent", borderColor: selectedPaymentMode === "upi" ? "#cf2e2e" : "#ccc" }} />
                      </div>
                      {selectedPaymentMode === "upi" && (
                        <div className="jt-pay-upi-body" style={{ padding: "0" }}>
                          {!selectedUpiApp ? (
                            <div style={{ background: "#eef2ff", padding: "30px 40px", borderRadius: "12px", display: "flex", justifyContent: "space-around", alignItems: "center", gap: "30px", border: "1px solid #e0e7ff" }}>
                              
                              <div 
                                onClick={() => setSelectedUpiApp("gpay")}
                                style={{ cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "transform 0.2s" }}
                                onMouseOver={e => e.currentTarget.style.transform = "scale(1.1)"}
                                onMouseOut={e => e.currentTarget.style.transform = "scale(1.0)"}
                              >
                                <svg width="75" height="50" viewBox="0 0 100 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                                  <path d="M46.7 14.5C40.3 8.1 29.9 8.1 23.5 14.5L6.3 31.7C-0.1 38.1-0.1 48.5 6.3 54.9C12.7 61.3 23.1 61.3 29.5 54.9L46.7 37.7C53.1 31.3 53.1 20.9 46.7 14.5ZM24.4 49.8C21.2 53 16 53 12.8 49.8C9.6 46.6 9.6 41.4 12.8 38.2L24.4 26.6C27.6 23.4 32.8 23.4 36 26.6C39.2 29.8 39.2 35 36 38.2L24.4 49.8Z" fill="#1A73E8"/>
                                  <path d="M53.3 49.5C59.7 55.9 70.1 55.9 76.5 49.5L93.7 32.3C100.1 25.9 100.1 15.5 93.7 9.1C87.3 2.7 76.9 2.7 70.5 9.1L53.3 26.3C46.9 32.7 46.9 43.1 53.3 49.5ZM75.6 14.2C78.8 11 84 11 87.2 14.2C90.4 17.4 90.4 22.6 87.2 25.8L75.6 37.4C72.4 40.6 67.2 40.6 64 37.4C60.8 34.2 60.8 29 64 25.8L75.6 14.2Z" fill="#34A853"/>
                                  <path d="M53.3 26.3C46.9 32.7 46.9 43.1 53.3 49.5C59.7 55.9 70.1 55.9 76.5 49.5L70.5 43.5C67.3 46.7 62.1 46.7 58.9 43.5C55.7 40.3 55.7 35.1 58.9 31.9L70.5 20.3C73.7 17.1 78.9 17.1 82.1 20.3L88.1 14.3C81.7 7.9 71.3 7.9 64.9 14.3L53.3 26.3Z" fill="#EA4335"/>
                                  <path d="M46.7 37.7C53.1 31.3 53.1 20.9 46.7 14.5C40.3 8.1 29.9 8.1 23.5 14.5L29.5 20.5C32.7 17.3 37.9 17.3 41.1 20.5C44.3 23.7 44.3 28.9 41.1 32.1L29.5 43.7C26.3 46.9 21.1 46.9 17.9 43.7L11.9 49.7C18.3 56.1 28.7 56.1 35.1 49.7L46.7 37.7Z" fill="#FBBC05"/>
                                </svg>
                              </div>

                              <div 
                                onClick={() => setSelectedUpiApp("phonepe")}
                                style={{ cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "transform 0.2s" }}
                                onMouseOver={e => e.currentTarget.style.transform = "scale(1.1)"}
                                onMouseOut={e => e.currentTarget.style.transform = "scale(1.0)"}
                              >
                                <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "#5f259f", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 12px rgba(95, 37, 159, 0.3)" }}>
                                  <span style={{ color: "#ffffff", fontSize: "2rem", fontWeight: "900", fontFamily: "sans-serif" }}>पे</span>
                                </div>
                              </div>

                              <div 
                                onClick={() => setSelectedUpiApp("amazonpay")}
                                style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transition: "transform 0.2s" }}
                                onMouseOver={e => e.currentTarget.style.transform = "scale(1.1)"}
                                onMouseOut={e => e.currentTarget.style.transform = "scale(1.0)"}
                              >
                                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "55px", width: "65px" }}>
                                  <span style={{ fontFamily: "Outfit, sans-serif", fontWeight: "800", fontSize: "1.8rem", color: "#232f3e", lineHeight: "1" }}>pay</span>
                                  <svg width="48" height="12" viewBox="0 0 100 20" fill="none">
                                    <path d="M5 2c30 18 60 18 90 0c5-3 3-5 0-2c-30 15-60 15-90 0c-3-3-5 0 0 2z" fill="#ff9900"/>
                                  </svg>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div style={{ background: "#f8fafc", padding: "16px 20px", borderRadius: "12px", border: "1px solid #e2e8f0", boxSizing: "border-box" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", width: "100%" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "16px", minWidth: 0 }}>
                                  {selectedUpiApp === "phonepe" && (
                                    <div style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#5f259f", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: "12px" }}>
                                      <span style={{ color: "#ffffff", fontSize: "0.85rem", fontWeight: "900" }}>पे</span>
                                    </div>
                                  )}
                                  {selectedUpiApp === "gpay" && (
                                    <div style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#ffffff", border: "1px solid #cbd5e1", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: "12px" }}>
                                      <svg width="18" height="11" viewBox="0 0 100 64" fill="none" style={{ display: "block" }}>
                                        <path d="M46.7 14.5C40.3 8.1 29.9 8.1 23.5 14.5L6.3 31.7C-0.1 38.1-0.1 48.5 6.3 54.9C12.7 61.3 23.1 61.3 29.5 54.9L46.7 37.7C53.1 31.3 53.1 20.9 46.7 14.5ZM24.4 49.8C21.2 53 16 53 12.8 49.8C9.6 46.6 9.6 41.4 12.8 38.2L24.4 26.6C27.6 23.4 32.8 23.4 36 26.6C39.2 29.8 39.2 35 36 38.2L24.4 49.8Z" fill="#1A73E8"/>
                                        <path d="M53.3 49.5C59.7 55.9 70.1 55.9 76.5 49.5L93.7 32.3C100.1 25.9 100.1 15.5 93.7 9.1C87.3 2.7 76.9 2.7 70.5 9.1L53.3 26.3C46.9 32.7 46.9 43.1 53.3 49.5ZM75.6 14.2C78.8 11 84 11 87.2 14.2C90.4 17.4 90.4 22.6 87.2 25.8L75.6 37.4C72.4 40.6 67.2 40.6 64 37.4C60.8 34.2 60.8 29 64 25.8L75.6 14.2Z" fill="#34A853"/>
                                        <path d="M53.3 26.3C46.9 32.7 46.9 43.1 53.3 49.5C59.7 55.9 70.1 55.9 76.5 49.5L70.5 43.5C67.3 46.7 62.1 46.7 58.9 43.5C55.7 40.3 55.7 35.1 58.9 31.9L70.5 20.3C73.7 17.1 78.9 17.1 82.1 20.3L88.1 14.3C81.7 7.9 71.3 7.9 64.9 14.3L53.3 26.3Z" fill="#EA4335"/>
                                        <path d="M46.7 37.7C53.1 31.3 53.1 20.9 46.7 14.5C40.3 8.1 29.9 8.1 23.5 14.5L29.5 20.5C32.7 17.3 37.9 17.3 41.1 20.5C44.3 23.7 44.3 28.9 41.1 32.1L29.5 43.7C26.3 46.9 21.1 46.9 17.9 43.7L11.9 49.7C18.3 56.1 28.7 56.1 35.1 49.7L46.7 37.7Z" fill="#FBBC05"/>
                                      </svg>
                                    </div>
                                  )}
                                  {selectedUpiApp === "amazonpay" && (
                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "26px", width: "32px", flexShrink: 0, marginLeft: "12px" }}>
                                      <span style={{ fontFamily: "Outfit, sans-serif", fontWeight: "800", fontSize: "0.85rem", color: "#232f3e", lineHeight: "1" }}>pay</span>
                                    </div>
                                  )}
                                  <span style={{ fontWeight: "700", fontSize: "0.9rem", color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {selectedUpiApp === "phonepe" ? "PhonePe Transaction" :
                                     selectedUpiApp === "gpay" ? "Google Pay Transaction" : "Amazon Pay Transaction"}
                                  </span>
                                </div>
                                <button 
                                  type="button"
                                  onClick={() => setSelectedUpiApp(null)}
                                  style={{ background: "transparent", border: "none", color: "#cf2e2e", fontSize: "0.78rem", fontWeight: "700", cursor: "pointer", textDecoration: "underline", flexShrink: 0, padding: "2px 6px", marginRight: "12px" }}
                                >
                                  Change
                                </button>
                              </div>

                              <div style={{ background: "#ffffff", padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "14px" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "8px" }}>
                                  <span style={{ color: "#64748b", fontWeight: "500" }}>Booking Amount:</span>
                                  <span style={{ fontWeight: "700", color: "#1e293b" }}>₹{grandTotal.toLocaleString("en-IN")}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                                  <span style={{ color: "#64748b", fontWeight: "500" }}>Bus Service:</span>
                                  <span style={{ fontWeight: "600", color: "#1e293b", maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{bus.name}</span>
                                </div>
                              </div>

                              <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "14px" }}>
                                <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "#64748b" }}>ENTER UPI ID / VPA *</span>
                                <input 
                                  className="jt-pay-card-input" 
                                  placeholder="e.g. 9876543210@ybl or 9876543210@ibh" 
                                  value={upiId}
                                  onChange={(e) => setUpiId(e.target.value)}
                                  style={{ background: "#ffffff", padding: "10px 14px", fontSize: "0.85rem", marginBottom: "0" }}
                                />
                              </div>

                              <button
                                type="button"
                                className="jt-pay-now-btn"
                                style={{ marginTop: "0", width: "100%", padding: "12px" }}
                                onClick={() => {
                                  if (!upiId.trim()) {
                                    showAlert("Please enter your UPI ID.");
                                    return;
                                  }

                                  const parts = upiId.trim().split('@');
                                  if (parts.length !== 2) {
                                    showAlert("Invalid UPI ID. It must be in the format: mobile-number@handle (e.g., 9876543210@ybl).");
                                    return;
                                  }

                                  const [mobilePart, handlePart] = parts;

                                 
                                  if (!/^\d+$/.test(mobilePart)) {
                                    showAlert("Invalid UPI ID. The mobile number portion must contain digits only.");
                                    return;
                                  }

                                  if (mobilePart.length !== 10) {
                                    showAlert("Invalid UPI ID. The mobile number must be exactly 10 digits.");
                                    return;
                                  }

                                  const firstDigit = parseInt(mobilePart.charAt(0), 10);
                                  if (firstDigit < 6) {
                                    showAlert("Invalid mobile number. Mobile numbers must start with 6, 7, 8, or 9 (numbers starting with 5 or below are not allowed).");
                                    return;
                                  }

                                   if (!/^[a-zA-Z]{2,15}$/.test(handlePart)) {
                                    showAlert("Invalid UPI handle. Please enter a valid handle after the @ symbol (e.g., ybl, okaxis, ibh).");
                                    return;
                                  }

                                  handleConfirmBooking(bus.id);
                                  setSelectedPaymentMode(null);
                                  setSelectedUpiApp(null);
                                  setExpandedCoupon(false);
                                  setUpiId("");
                                }}
                              >
                                Pay ₹{grandTotal.toLocaleString("en-IN")} via {selectedUpiApp === "phonepe" ? "PhonePe" : selectedUpiApp === "gpay" ? "Google Pay" : "Amazon Pay"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="jt-pay-section-card">
                      <div
                        className={`jt-pay-mode-header${selectedPaymentMode === "card" ? " active" : ""}`}
                        onClick={() => setSelectedPaymentMode(selectedPaymentMode === "card" ? null : "card")}
                      >
                        <span className="jt-pay-mode-label">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
                          &nbsp; Credit / Debit Card
                        </span>
                        <div className="jt-pay-mode-radio" style={{ background: selectedPaymentMode === "card" ? "#cf2e2e" : "transparent", borderColor: selectedPaymentMode === "card" ? "#cf2e2e" : "#ccc" }} />
                      </div>
      {selectedPaymentMode === "card" && (
  <div className="jt-pay-card-body">
    <p className="jt-pay-card-sub">VISA, MasterCard and more</p>
    <div className="jt-pay-card-form">
      <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
        <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>Card Number *</label>
        <input className="jt-pay-card-input" placeholder="1234 5678 9012 3456" maxLength={19} value={cardForm.number} onChange={e => setCardForm({...cardForm, number: e.target.value.replace(/[^\d]/g,"").replace(/(.{4})/g,"$1 ").trim()})} />
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
        <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>Name on Card *</label>
        <input className="jt-pay-card-input" placeholder="As printed on card" value={cardForm.name} onChange={e => setCardForm({...cardForm, name: e.target.value})} />
      </div>
      <div style={{display:"flex",gap:"14px"}}>
        <div style={{flex:1,display:"flex",flexDirection:"column",gap:"6px"}}>
          <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>Expiry Date *</label>
          <input className="jt-pay-card-input" placeholder="MM/YY" maxLength={5} value={cardForm.expiry} onChange={e => {
            let v = e.target.value.replace(/\D/g,"");
            if(v.length>=3) v = v.slice(0,2)+"/"+v.slice(2);
            setCardForm({...cardForm, expiry: v});
          }} />
        </div>
        <div style={{flex:1,display:"flex",flexDirection:"column",gap:"6px"}}>
          <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>CVV *</label>
          <input className="jt-pay-card-input" placeholder="123" maxLength={4} type="text" value={cardForm.cvv} onChange={e => setCardForm({...cardForm, cvv: e.target.value.replace(/\D/g,"")})} />
        </div>
      </div>
    </div>
  </div>
)}               
                    </div>

                     <div className="jt-pay-section-card">
                      <div
                        className={`jt-pay-mode-header${selectedPaymentMode === "netbanking" ? " active" : ""}`}
                        onClick={() => setSelectedPaymentMode(selectedPaymentMode === "netbanking" ? null : "netbanking")}
                      >
                        <span className="jt-pay-mode-label">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                          &nbsp; Net Banking
                        </span>
                        <div className="jt-pay-mode-radio" style={{ background: selectedPaymentMode === "netbanking" ? "#cf2e2e" : "transparent", borderColor: selectedPaymentMode === "netbanking" ? "#cf2e2e" : "#ccc" }} />
                      </div>
                      {selectedPaymentMode === "netbanking" && (
  <div className="jt-pay-nb-body">
    <p className="jt-pay-card-sub">All major banks available</p>
    <div className="jt-pay-bank-grid">
      {["SBI","HDFC","ICICI","Axis","Kotak","BOB","PNB","Canara"].map(bank => (
        <div
          key={bank}
          className={`jt-pay-bank-chip${selectedBank === bank ? " selected" : ""}`}
          onClick={() => setSelectedBank(bank)}
        >
          {bank}
        </div>
      ))}
    </div>

    {selectedBank && (
      <div style={{marginTop:"20px",display:"flex",flexDirection:"column",gap:"14px",padding:"20px",background:"#fafafa",borderRadius:"12px",border:"1px solid #e5e7eb"}}>
        <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:"4px"}}>
          <span style={{background:"#fff5f5",color:"#cf2e2e",fontWeight:"800",fontSize:"0.85rem",padding:"4px 12px",borderRadius:"20px",border:"1px solid #fde8e8"}}>{selectedBank}</span>
          <span style={{fontSize:"0.82rem",color:"#6b7280",fontWeight:"500"}}>Net Banking</span>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
          <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>
            {selectedBank === "SBI" ? "SBI Net Banking User ID *" :
             selectedBank === "HDFC" ? "HDFC Customer ID *" :
             selectedBank === "ICICI" ? "ICICI User ID *" :
             selectedBank === "Axis" ? "Axis Login ID *" :
             selectedBank === "Kotak" ? "Kotak CRN Number *" :
             selectedBank === "BOB" ? "BOB User ID *" :
             selectedBank === "PNB" ? "PNB User ID *" :
             "Canara User ID *"}
          </label>
          <input
            className="jt-pay-card-input"
            placeholder={
              selectedBank === "SBI" ? "Enter your SBI Net Banking User ID" :
              selectedBank === "HDFC" ? "Enter your 8-digit Customer ID" :
              selectedBank === "ICICI" ? "Enter your ICICI Net Banking User ID" :
              selectedBank === "Kotak" ? "Enter your 10-digit CRN" :
              "Enter your User ID"
            }
            style={{background:"#fff"}}
          />
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
          <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>Net Banking Password *</label>
          <input
            className="jt-pay-card-input"
            type="password"
            placeholder="Enter your net banking password"
            style={{background:"#fff"}}
          />
        </div>

        {["SBI","BOB","PNB","Canara"].includes(selectedBank) && (
          <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
            <label style={{fontSize:"0.78rem",fontWeight:"700",color:"#6b7280",textTransform:"uppercase",letterSpacing:"0.5px"}}>Account Number *</label>
            <input
              className="jt-pay-card-input"
              placeholder="Enter your bank account number"
              style={{background:"#fff"}}
            />
          </div>
        )}

        <div style={{display:"flex",alignItems:"flex-start",gap:"8px",padding:"10px 14px",background:"#fffbeb",borderRadius:"8px",border:"1px solid #fde68a"}}>
          <span style={{fontSize:"1rem"}}>ℹ️</span>
          <p style={{margin:0,fontSize:"0.78rem",color:"#92400e",fontWeight:"600",lineHeight:"1.4"}}>
            You will be redirected to {selectedBank} secure net banking portal. An OTP will be sent to your registered mobile number to complete the transaction.
          </p>
        </div>
      </div>
    )}
  </div>
)}
                    </div>

                   
                    <button
                      type="button"
                      className="jt-pay-now-btn"
                      onClick={() => {
                        if (!selectedPaymentMode) {
                          showAlert("Please select a payment method.");
                          return;
                        }
                        if (selectedPaymentMode === "upi") {
                          if (!selectedUpiApp) {
                            showAlert("Please select a UPI app (Google Pay, PhonePe, or Amazon Pay).");
                            return;
                          }
                          if (!upiId.trim()) {
                            showAlert("Please enter your UPI ID.");
                            return;
                          }
                          const parts = upiId.trim().split('@');
                          if (parts.length !== 2) {
                            showAlert("Invalid UPI ID. It must be in the format: mobile-number@handle (e.g., 9876543210@ybl).");
                            return;
                          }
                          const [mobilePart, handlePart] = parts;
                          if (!/^\d+$/.test(mobilePart)) {
                            showAlert("Invalid UPI ID. The mobile number portion must contain digits only.");
                            return;
                          }
                          if (mobilePart.length !== 10) {
                            showAlert("Invalid UPI ID. The mobile number must be exactly 10 digits.");
                            return;
                          }
                          const firstDigit = parseInt(mobilePart.charAt(0), 10);
                          if (firstDigit < 6) {
                            showAlert("Invalid mobile number. Mobile numbers must start with 6, 7, 8, or 9 (numbers starting with 5 or below are not allowed).");
                            return;
                          }
                          if (!/^[a-zA-Z]{2,15}$/.test(handlePart)) {
                            showAlert("Invalid UPI handle. Please enter a valid handle after the @ symbol (e.g., ybl, okaxis, ibh).");
                            return;
                          }
                        }
                        if (selectedPaymentMode === "card" && (!cardForm.number || !cardForm.name || !cardForm.expiry || !cardForm.cvv)) {
                          showAlert("Please fill in all card details.");
                          return;
                        }
                        if (selectedPaymentMode === "netbanking" && !selectedBank) {
                          showAlert("Please select a bank.");
                          return;
                        }
                        handleConfirmBooking(bus.id);
                        setSelectedPaymentMode(null);
                        setSelectedUpiApp(null);
                        setExpandedCoupon(false);
                        setCardForm({ number: "", name: "", expiry: "", cvv: "" });
                        setSelectedBank("");
                        setUpiId("");
                      }}
                    >
                      Pay ₹{grandTotal.toLocaleString("en-IN")}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    </button>
                  </div>
                  <div className="jt-payment-right">

                    {appliedCoupon && (
                      <div className="jt-pay-deal-banner">
                          Coupon applied · ₹{appliedCoupon.discount} Saved
                      </div>
                    )}

                    {flashPct > 0 && (
                      <div style={{ background: "#fef2f2", color: "#991b1b", border: "1px solid #fee2e2", padding: "10px 14px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "0.85rem", marginBottom: "16px" }}>
                        <span>⏳ FLASH SALE ACTIVE (25% OFF) — ENDS IN: {Math.floor(diffHrs)}h {Math.round((diffHrs % 1) * 60)}m</span>
                      </div>
                    )}

                    <div className="jt-pay-fare-card">
                      <p className="jt-pay-fare-heading">Fare breakup</p>
                      <p className="jt-pay-fare-sub">{seatsSelected.length} {seatsSelected.length === 1 ? "Seat" : "Seats"}</p>
                      <div className="jt-pay-fare-row">
                        <span>Base Fare</span>
                        <span>₹{baseFare.toLocaleString("en-IN")}</span>
                      </div>
                      {earlyBirdPct > 0 && (
                        <div className="jt-pay-fare-row jt-pay-fare-discount" style={{ color: "#059669", fontWeight: "600" }}>
                          <span>Early Bird Discount ({earlyBirdPct}%)</span>
                          <span>− ₹{Math.round(baseFare * earlyBirdPct / 100.0).toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {groupPct > 0 && (
                        <div className="jt-pay-fare-row jt-pay-fare-discount" style={{ color: "#059669", fontWeight: "600" }}>
                          <span>Group Discount ({groupPct}%)</span>
                          <span>− ₹{Math.round(baseFare * groupPct / 100.0).toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {loyaltyPct > 0 && (
                        <div className="jt-pay-fare-row jt-pay-fare-discount" style={{ color: "#059669", fontWeight: "600" }}>
                          <span>Loyalty ({loyaltyLevel} - {loyaltyPct}%)</span>
                          <span>− ₹{Math.round(baseFare * loyaltyPct / 100.0).toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {flashPct > 0 && (
                        <div className="jt-pay-fare-row jt-pay-fare-discount" style={{ color: "#cf2e2e", fontWeight: "700" }}>
                          <span>⚡ Flash Sale Discount (25%)</span>
                          <span>− ₹{Math.round(baseFare * 0.25).toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      {totalSeatDiscount > Math.round(baseFare * combinedDiscountPct / 100.0) && (
                        <div className="jt-pay-fare-row" style={{ fontStyle: "italic", fontSize: "0.75rem", color: "#64748b" }}>
                          <span>(Savings capped at 40% maximum discount)</span>
                          <span></span>
                        </div>
                      )}
                      <div className="jt-pay-fare-row">
                        <span>GST (18%)</span>
                        <span>₹{gst.toLocaleString("en-IN")}</span>
                      </div>
                      {appliedCoupon && (
                        <div className="jt-pay-fare-row jt-pay-fare-discount">
                          <span>Coupon Discount ({appliedCoupon.code})</span>
                          <span>− ₹{appliedCoupon.discount}</span>
                        </div>
                      )}
                      <div className="jt-pay-fare-total-row">
                        <span>Total</span>
                        <span>₹{grandTotal.toLocaleString("en-IN")}</span>
                      </div>
                    </div>

                    <div className="jt-pay-bus-card">
                      <p className="jt-pay-bus-name">{bus.name}</p>
                      <p className="jt-pay-bus-type">{seatsSelected.length} Seat · {bus.isSleeper ? "Volvo Multi-Axle A/C Sleeper (2+1)" : "Scania AC Seater (2+2)"}</p>

                      <div className="jt-pay-timeline">
                       
                        <div className="jt-pay-timeline-row">
                          <div className="jt-pay-time-col">
                            <span className="jt-pay-time">{selectedBoardingPoint?.time || bus.dep}</span>
                            <span className="jt-pay-date">{calculatePointDate(searchParams.date, bus.dep, selectedBoardingPoint?.time || bus.dep)}</span>
                          </div>
                          <div className="jt-pay-tl-connector">
                            <div className="jt-pay-tl-dot" />
                            <div className="jt-pay-tl-line" />
                          </div>
                          <div className="jt-pay-point-col">
                            <span className="jt-pay-point-name">{selectedBoardingPoint?.name || `${bus.from} Boarding`}</span>
                            <span className="jt-pay-point-detail">{selectedBoardingPoint?.details || bus.from}</span>
                          </div>
                        </div>
                       
                        <div className="jt-pay-duration-row">
                          <span className="jt-pay-duration">{bus.duration}</span>
                        </div>
                      
                        <div className="jt-pay-timeline-row">
                          <div className="jt-pay-time-col">
                            <span className="jt-pay-time">{selectedDroppingPoint?.time || bus.arr}</span>
                            <span className="jt-pay-date">{calculatePointDate(searchParams.date, bus.dep, selectedDroppingPoint?.time || bus.arr)}</span>
                          </div>
                          <div className="jt-pay-tl-connector">
                            <div className="jt-pay-tl-dot" />
                          </div>
                          <div className="jt-pay-point-col">
                            <span className="jt-pay-point-name">{selectedDroppingPoint?.name || `${bus.to} Dropping`}</span>
                            <span className="jt-pay-point-detail">{selectedDroppingPoint?.details || bus.to}</span>
                          </div>
                        </div>
                      </div>

                    
                      <div className="jt-pay-passengers-section">
                        <p className="jt-pay-passengers-title">Passengers</p>
                        {addedPassengers.map((p, i) => (
                          <div key={i} className="jt-pay-passenger-row">
                            <div>
                              <span className="jt-pay-pax-name">{p.name}</span>
                              <span className="jt-pay-pax-info">{p.gender.toUpperCase()} · {p.age} years</span>
                            </div>
                            <span className="jt-pay-pax-seat">Seat {getDisplaySeatLabel(p.seat)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="jt-pay-ticket-to">
                        <p className="jt-pay-ticket-to-title">Your ticket will be sent to</p>
                        {contactEmail && <p className="jt-pay-ticket-to-val">{contactEmail}</p>}
                       <p className="jt-pay-ticket-to-val">91{contactPhone || loggedInUser?.mobile}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

            {checkoutStep !== "payment" && <div className="jt-checkout-right-col">
              {checkoutStep === "seats" ? (
                <div className="jt-checkout-bus-card-details">
                  <div className="jt-checkout-bus-brand-header">
                    <div className="jt-checkout-bus-title-row">
                      {bus.isPrimo && <span className="jt-primo-label-badge">Primo</span>}
                      <span className="jt-checkout-bus-brand-name">{bus.name}</span>
                      <span className="jt-checkout-bus-rating-badge">★ {bus.rating}</span>
                      <span className="jt-checkout-bus-reviews-count">1,231</span>
                    </div>
                    <div className="jt-checkout-bus-time-row">
                      <span className="jt-checkout-bus-time">{bus.dep}</span>
                      <span className="jt-checkout-bus-arrow">→</span>
                      <span className="jt-checkout-bus-time">{bus.arr}</span>
                      <span className="jt-checkout-bus-date">· {searchParams.date}</span>
                    </div>
                  </div>

                  <div className="jt-checkout-bus-images-carousel">
                    <div className="jt-carousel-track">
                      {MOCK_BUS_IMAGES.map((img, index) => (
                        <div key={index} className="jt-carousel-slide">
                          <img src={img.src} alt={img.title} className="jt-carousel-image" />
                          <span className="jt-carousel-tag">{img.tag}</span>
                          <div className="jt-carousel-caption">{img.title}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {(() => {
                    const globalBookings = getAllBookings();
                    const bookedCount = globalBookings.filter(
                      (bk) =>
                        bk.busName === bus.name &&
                        isSameDate(bk.date, reschedulingOldBooking ? reschedulingOldBooking.date : searchParams.date) &&
                        bk.from.toLowerCase() === bus.from.toLowerCase() &&
                        bk.to.toLowerCase() === bus.to.toLowerCase() &&
                        bk.status !== "Cancelled" &&
                        bk.status !== "AdminCancelled"
                    ).length;
                    const totalSeats = bus.seats || 36;
                    const occupancyPct = Math.min(100, Math.round((bookedCount / totalSeats) * 100));
                    const seatsLeft = Math.max(0, totalSeats - bookedCount);

                    let statusLabel = "🟢 Available";
                    let barColor = "#059669"; // Green
                    if (occupancyPct > 80) {
                      statusLabel = "🔴 Almost Full";
                      barColor = "#dc2626"; // Red
                    } else if (occupancyPct > 40) {
                      statusLabel = "🟡 Filling Fast";
                      barColor = "#d97706"; // Orange
                    }

                    return (
                      <div className="jt-occupancy-seat-selector-card" style={{
                        background: "#f8fafc",
                        border: "1.5px solid #e2e8f0",
                        borderRadius: "14px",
                        padding: "16px",
                        margin: "16px 0",
                        boxSizing: "border-box"
                      }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                          <span style={{ fontSize: "0.85rem", fontWeight: "800", color: "#1e293b" }}>Bus Occupancy Status</span>
                          <span style={{ fontSize: "0.85rem", fontWeight: "800", color: barColor }}>{occupancyPct}% Booked</span>
                        </div>
                        {/* Progress Bar Container */}
                        <div style={{ height: "10px", width: "100%", background: "#e2e8f0", borderRadius: "5px", overflow: "hidden", display: "flex", alignItems: "center", marginBottom: "12px" }}>
                          <div style={{ 
                            height: "100%", 
                            width: `${occupancyPct}%`, 
                            background: barColor, 
                            borderRadius: "5px",
                            transition: "width 0.8s cubic-bezier(0.4, 0, 0.2, 1)" 
                          }} />
                        </div>
                        {/* 4 Stats Grid */}
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 16px", fontSize: "0.8rem", color: "#475569", fontWeight: "600" }}>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Total Seats:</span>
                            <strong style={{ color: "#1e293b" }}>{totalSeats}</strong>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Booked Seats:</span>
                            <strong style={{ color: "#1e293b" }}>{bookedCount}</strong>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Available Seats:</span>
                            <strong style={{ color: seatsLeft <= 3 ? "#dc2626" : "#059669" }}>{seatsLeft}</strong>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Status:</span>
                            <strong>{statusLabel}</strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {(() => {
                    const targetDate = reschedulingOldBooking ? reschedulingOldBooking.date : searchParams.date;
                    const assignmentsData = JSON.parse(localStorage.getItem("jt_driver_assignments") || "[]");
                    const driversData = JSON.parse(localStorage.getItem("jt_drivers") || "[]");
                    
                    const activeAssignment = assignmentsData.find(
                      asg => Number(asg.busId) === Number(bus.id) && isSameDate(asg.date, targetDate)
                    );
                    
                    const driver = activeAssignment 
                      ? driversData.find(drv => drv.id === activeAssignment.driverId) || {
                          name: activeAssignment.driverName,
                          experience: "N/A",
                          status: "On Duty"
                        }
                      : null;

                    const statusColors = {
                      "Available": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
                      "On Duty": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
                      "Leave": { bg: "#fef2f2", text: "#b91c1c", border: "#fca5a5" }
                    };

                    const statusStyle = driver ? (statusColors[driver.status] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" }) : {};

                    return (
                      <div className="jt-driver-details-card" style={{
                        background: "#ffffff",
                        border: "1.5px solid #e2e8f0",
                        borderRadius: "14px",
                        padding: "16px",
                        margin: "0 0 16px 0",
                        boxSizing: "border-box",
                        boxShadow: "0 2px 4px rgba(0,0,0,0.02)"
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          <span style={{ fontSize: "0.85rem", fontWeight: "800", color: "#1e293b" }}>Assigned Driver Details</span>
                        </div>
                        {driver ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", fontWeight: "600" }}>
                              <span style={{ color: "#64748b" }}>Driver Name:</span>
                              <span style={{ color: "#1e293b", fontWeight: "700" }}>{driver.name}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", fontWeight: "600" }}>
                              <span style={{ color: "#64748b" }}>Experience:</span>
                              <span style={{ color: "#1e293b", fontWeight: "700" }}>{driver.experience} Years</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem", fontWeight: "600" }}>
                              <span style={{ color: "#64748b" }}>Driver Status:</span>
                              <span style={{
                                backgroundColor: statusStyle.bg,
                                color: statusStyle.text,
                                border: `1px solid ${statusStyle.border}`,
                                padding: "2px 8px",
                                borderRadius: "12px",
                                fontSize: "0.75rem",
                                fontWeight: "700"
                              }}>{driver.status}</span>
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: "0.8rem", fontWeight: "600", color: "#64748b", textAlign: "center", padding: "8px 0" }}>
                            Driver assignment pending for this trip.
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="jt-policy-tabs-header">
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "highlights" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("highlights");
                        document.getElementById("policy-sec-highlights")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Highlights
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "cancellation" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("cancellation");
                        document.getElementById("policy-sec-cancellation")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Cancellation Policy
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "boarding" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("boarding");
                        document.getElementById("policy-sec-boarding")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Boarding Point
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "dropping" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("dropping");
                        document.getElementById("policy-sec-dropping")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Dropping Point
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "route" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("route");
                        document.getElementById("policy-sec-route")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Bus Route
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "reststop" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("reststop");
                        document.getElementById("policy-sec-reststop")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Rest Stop
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "reviews" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("reviews");
                        document.getElementById("policy-sec-reviews")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Rating & Reviews
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "safety" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("safety");
                        document.getElementById("policy-sec-safety")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Bus Safety
                    </button>
                    <button
                      type="button"
                      className={`jt-policy-tab-btn${activeRightTab === "other" ? " active" : ""}`}
                      onClick={() => {
                        setActiveRightTab("other");
                        document.getElementById("policy-sec-other")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                    >
                      Other Policies
                    </button>
                  </div>

                  <div className="jt-policy-tabs-content" onScroll={handlePolicyScroll} style={{ maxHeight: "360px", overflowY: "auto", paddingRight: "5px" }}>
                    <div id="policy-sec-highlights" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Highlights</h4>
                      <div className="jt-policy-highlights">
                        <div className="jt-highlight-item">
                          <span className="jt-highlight-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <circle cx="12" cy="12" r="10"/>
                              <polyline points="12 6 12 12 16 14"/>
                            </svg>
                          </span>
                          <div className="jt-highlight-details">
                            <div className="jt-hl-title">Highly On Time</div>
                            <div className="jt-hl-desc">100% of past trips on this route were on schedule.</div>
                          </div>
                        </div>
                        <div className="jt-highlight-item">
                          <span className="jt-highlight-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="3" y="4" width="18" height="12" rx="2"/>
                              <circle cx="7" cy="19" r="2"/>
                              <circle cx="17" cy="19" r="2"/>
                              <path d="M6 16v1h12v-1"/>
                              <path d="M12 4v4"/>
                              <path d="M7 8h10"/>
                            </svg>
                          </span>
                          <div className="jt-highlight-details">
                            <div className="jt-hl-title">New Bus</div>
                            <div className="jt-hl-desc">This vehicle was commissioned 8 months ago.</div>
                          </div>
                        </div>
                        <div className="jt-highlight-item">
                          <span className="jt-highlight-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                            </svg>
                          </span>
                          <div className="jt-highlight-details">
                            <div className="jt-hl-title">Bus Safety</div>
                            <div className="jt-hl-desc">Emergency exit, fire extinguishers, first aid kit, GPS tracking.</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div id="policy-sec-cancellation" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Cancellation Policy</h4>
                      <div className="jt-policy-cancellation">
                        <table className="jt-policy-table">
                          <thead>
                            <tr>
                              <th>Time Before Departure</th>
                              <th>Refund %</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>More than 24 hours</td>
                              <td>90%</td>
                            </tr>
                            <tr>
                              <td>12 to 24 hours</td>
                              <td>50%</td>
                            </tr>
                            <tr>
                              <td>Less than 12 hours</td>
                              <td>No Refund</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div id="policy-sec-boarding" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Boarding Point</h4>
                      <div className="jt-policy-points">
                        {getBoardingPointsForCity(bus.from, bus.dep).map(point => (
                          <div key={point.name} className="jt-point-row" style={{ display: "flex", gap: "10px", padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                            <span className="jt-point-time" style={{ fontWeight: "700", color: "#cf2e2e", minWidth: "50px" }}>{point.time}</span>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                              <span className="jt-point-name" style={{ fontWeight: "600", color: "#1e293b", fontSize: "0.85rem" }}>{point.name}</span>
                              <span className="jt-point-details" style={{ fontSize: "0.75rem", color: "#64748b" }}>{point.details}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div id="policy-sec-dropping" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Dropping Point</h4>
                      <div className="jt-policy-points">
                        {getDroppingPointsForCity(bus.to, bus.arr).map(point => (
                          <div key={point.name} className="jt-point-row" style={{ display: "flex", gap: "10px", padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                            <span className="jt-point-time" style={{ fontWeight: "700", color: "#059669", minWidth: "50px" }}>{point.time}</span>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                              <span className="jt-point-name" style={{ fontWeight: "600", color: "#1e293b", fontSize: "0.85rem" }}>{point.name}</span>
                              <span className="jt-point-details" style={{ fontSize: "0.75rem", color: "#64748b" }}>{point.details}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div id="policy-sec-route" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Bus Route</h4>
                      <div className="jt-policy-route" style={{ padding: "10px 0" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "16px", position: "relative", paddingLeft: "20px" }}>
                          <div style={{ position: "absolute", left: "4px", top: "8px", bottom: "8px", width: "2px", background: "#cbd5e1" }} />
                          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", position: "relative" }}>
                            <div style={{ position: "absolute", left: "-20px", top: "4px", width: "10px", height: "10px", borderRadius: "50%", background: "#cf2e2e", border: "2px solid #fff" }} />
                            <div>
                              <div style={{ fontWeight: "700", fontSize: "0.85rem" }}>{bus.from}</div>
                              <div style={{ fontSize: "0.75rem", color: "#64748b" }}>Start point · {bus.dep}</div>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", position: "relative" }}>
                            <div style={{ position: "absolute", left: "-20px", top: "4px", width: "10px", height: "10px", borderRadius: "50%", background: "#f59e0b", border: "2px solid #fff" }} />
                            <div>
                              <div style={{ fontWeight: "700", fontSize: "0.85rem" }}>highway Food Stop</div>
                              <div style={{ fontSize: "0.75rem", color: "#64748b" }}>Rest break (20 mins)</div>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", position: "relative" }}>
                            <div style={{ position: "absolute", left: "-20px", top: "4px", width: "10px", height: "10px", borderRadius: "50%", background: "#059669", border: "2px solid #fff" }} />
                            <div>
                              <div style={{ fontWeight: "700", fontSize: "0.85rem" }}>{bus.to}</div>
                              <div style={{ fontSize: "0.75rem", color: "#64748b" }}>Destination · {bus.arr}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div id="policy-sec-reststop" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Rest Stop</h4>
                      <div className="jt-policy-reststop" style={{ padding: "10px 0" }}>
                        <div style={{ background: "#f8fafc", padding: "12px 16px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                          <div style={{ fontWeight: "700", color: "#cf2e2e", fontSize: "0.85rem", marginBottom: "4px" }}>Food & Washroom Stop</div>
                          <div style={{ fontWeight: "600", fontSize: "0.8rem", color: "#1e293b" }}>highway Food Plaza, Krishnagiri Bypass</div>
                          <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>Duration: 20 Minutes | Clean washrooms and food stalls are available.</div>
                        </div>
                      </div>
                    </div>

                    <div id="policy-sec-reviews" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Rating & Reviews</h4>
                      <div className="jt-policy-reviews" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                          <span style={{ fontWeight: "800", color: "#f59e0b", fontSize: "1rem" }}>★ {bus.rating} / 5</span>
                          <span style={{ fontSize: "0.75rem", color: "#64748b" }}>1,231 verified reviews</span>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: "700", color: "#1e293b", marginBottom: "4px" }}>
                              <span>Ramesh K.</span>
                              <span style={{ color: "#f59e0b" }}>★ 5.0</span>
                            </div>
                            <p style={{ margin: 0, fontSize: "0.75rem", color: "#475569" }}>Very clean sleeper berths and highly punctual service.</p>
                          </div>
                          <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: "700", color: "#1e293b", marginBottom: "4px" }}>
                              <span>Sneha M.</span>
                              <span style={{ color: "#f59e0b" }}>★ 4.5</span>
                            </div>
                            <p style={{ margin: 0, fontSize: "0.75rem", color: "#475569" }}>Comfortable blankets, clean pillows, charging ports worked perfectly.</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div id="policy-sec-safety" style={{ scrollMarginTop: "10px", marginBottom: "24px", borderBottom: "1px dashed #e2e8f0", paddingBottom: "16px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Bus Safety</h4>
                      <div className="jt-policy-safety" style={{ padding: "10px 0" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.5" style={{marginRight:"2px"}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                            Emergency Exit
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.5" style={{marginRight:"2px"}}><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>
                            Fire Extinguisher
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.5" style={{marginRight:"2px"}}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                            First Aid Kit
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" style={{marginRight:"2px"}}><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
                            Live GPS Tracking
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2.5" style={{marginRight:"2px"}}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            Jagan Assured Safety
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #f1f5f9", fontSize: "0.75rem", fontWeight: "600" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5" style={{marginRight:"2px"}}><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
                            CCTV Monitoring
                          </div>
                        </div>
                      </div>
                    </div>

                    <div id="policy-sec-other" style={{ scrollMarginTop: "10px", marginBottom: "12px" }}>
                      <h4 style={{ margin: "0 0 12px 0", color: "#1e293b", fontSize: "0.85rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px" }}>Other Policies</h4>
                      <div className="jt-policy-other" style={{ padding: "10px 0" }}>
                        <ul style={{ listStyleType: "none", margin: 0, padding: 0, fontSize: "0.75rem", color: "#475569", display: "flex", flexDirection: "column", gap: "10px" }}>
                          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
                            <span><strong>Luggage limit:</strong> Up to 20kg per passenger bag.</span>
                          </li>
                          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                            <span><strong>Pets policy:</strong> Pets are not allowed on board.</span>
                          </li>
                          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                            <span><strong>Smoking / Alcohol:</strong> Strictly prohibited inside the bus.</span>
                          </li>
                          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
                            <span><strong>Decorum:</strong> Please use headphones to maintain silence.</span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="jt-checkout-summary-card">
                  <div className="jt-summary-bus-header">
                    <h3 className="jt-summary-bus-name">{bus.name}</h3>
                    <p className="jt-summary-bus-desc">
                      {seatsSelected.length} {seatsSelected.length === 1 ? "seat" : "seats"} · {bus.isSleeper ? "Volvo Multi-Axle A/C Sleeper (2+1)" : "Scania AC Seater (2+2)"}
                    </p>
                  </div>

                  <div className="jt-summary-route-timeline">
                   
                    <div className="jt-summary-timeline-row">
                      <div className="jt-summary-time-col">
                        <span className="jt-summary-time-bold">{selectedBoardingPoint?.time || bus.dep}</span>
                        <span className="jt-summary-date-small">
                          {calculatePointDate(searchParams.date, bus.dep, selectedBoardingPoint?.time || bus.dep)}
                        </span>
                      </div>
                      <div className="jt-summary-timeline-connector">
                        <div className="jt-timeline-dot" />
                        <div className="jt-timeline-line" />
                      </div>
                      <div className="jt-summary-details-col">
                        <span className="jt-summary-point-title">{selectedBoardingPoint?.name || `${bus.from} Boarding Point`}</span>
                        <span className="jt-summary-point-desc">{selectedBoardingPoint?.details || "Details will be shown once selected"}</span>
                      </div>
                    </div>

                    <div className="jt-summary-timeline-row jt-timeline-duration-row">
                      <div className="jt-summary-time-col" />
                      <div className="jt-summary-timeline-connector">
                        <div className="jt-timeline-line" />
                      </div>
                      <div className="jt-summary-details-col">
                        <span className="jt-summary-duration-text">{bus.duration}</span>
                      </div>
                    </div>

                    <div className="jt-summary-timeline-row">
                      <div className="jt-summary-time-col">
                        <span className="jt-summary-time-bold">{selectedDroppingPoint?.time || bus.arr}</span>
                        <span className="jt-summary-date-small">
                          {calculatePointDate(searchParams.date, bus.dep, selectedDroppingPoint?.time || bus.arr)}
                        </span>
                      </div>
                      <div className="jt-summary-timeline-connector">
                        <div className="jt-timeline-dot" />
                      </div>
                      <div className="jt-summary-details-col">
                        <span className="jt-summary-point-title">{selectedDroppingPoint?.name || `${bus.to} Dropping Point`}</span>
                        <span className="jt-summary-point-desc">{selectedDroppingPoint?.details || "Details will be shown once selected"}</span>
                      </div>
                    </div>
                  </div>

                  <hr className="jt-summary-divider" />

                  <div className="jt-summary-seat-details">
                    <span className="jt-summary-seat-title">Seat details</span>
                    <div className="jt-summary-seat-info-row">
                      <span className="jt-summary-seat-count">{seatsSelected.length} {seatsSelected.length === 1 ? "seat" : "seats"}</span>
                      <div className="jt-summary-seat-badges">
                        {seatsSelected.map(seat => (
                          <span key={seat} className="jt-summary-seat-badge">
                            {getDisplaySeatLabel(seat)} · {seat.startsWith("U-") ? "Upper deck" : "Lower deck"}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>}

          </div>
        </div>

        {seatsSelected.length > 0 && checkoutStep !== "payment" && (
          <div className="jt-sticky-booking-bar">
            <div className="jt-sticky-middle-group-horizontal" style={{ gridColumn: "2", justifySelf: "center", display: "flex", alignItems: "center", gap: "24px" }}>
              <span className="jt-sticky-seat-count" style={{ borderRight: "none", paddingRight: 0, fontSize: "1.05rem" }}>
                Selected: <strong>{seatsSelected.length} {seatsSelected.length === 1 ? "seat" : "seats"}</strong> ({seatsSelected.map(getDisplaySeatLabel).join(", ")})
              </span>
              <div className="jt-sticky-price-group">
                <span className="jt-sticky-final-price" style={{ fontSize: "1.6rem" }}>₹{totalSelectedPrice}</span>
              </div>
              
              {reschedulingOldBooking ? (
                <button
                  type="button"
                  className="jt-sticky-confirm-btn"
                  style={{ margin: 0 }}
                  onClick={handleFinalizeReschedule}
                >
                  Confirm Reschedule
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </button>
              ) : (
                <button
                  type="button"
                  className="jt-sticky-confirm-btn"
                  style={{ margin: 0 }}
                  onClick={() => {
                    if (checkoutStep === "seats") {
                      setCheckoutStep("boarding-dropping");
                    } else if (checkoutStep === "boarding-dropping") {
                      if (!selectedBoardingPoint || !selectedDroppingPoint) {
                        showAlert("Please select boarding and dropping points.");
                      } else {
                        setCheckoutStep("passenger");
                      }
                    } else if (checkoutStep === "passenger") {
                      if (addedPassengers.length !== seatsSelected.length) {
                        showAlert("Please save the passenger details.");
                      } else {
                        setCheckoutStep("payment");
                      }
                    }
                  }}
                >
                  {checkoutStep === "seats" && "Select Boarding & Dropping Points"}
                  {checkoutStep === "boarding-dropping" && "Proceed to Passenger Info"}
                  {checkoutStep === "passenger" && "Proceed to Payment"}
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}
        {renderFooter()}
        {renderDetailedTicketModal()}
        {customAlert.show && (
          <div style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}>
            <div style={{
              background: "#ffffff",
              padding: "30px 40px",
              borderRadius: "20px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              maxWidth: "400px",
              width: "90%",
              textAlign: "center",
              border: "1.5px solid #e2e8f0",
            }}>
              <div style={{
                background: "#fef3c7",
                color: "#d97706",
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 20px auto",
                fontSize: "1.6rem",
                fontWeight: "700"
              }}>
                ★
              </div>
              <h4 style={{ margin: "0 0 10px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.15rem", color: "#1e293b" }}>Notification</h4>
              <p style={{ margin: "0 0 24px 0", fontSize: "0.92rem", color: "#475569", lineHeight: "1.6", fontWeight: 500 }}>
                {customAlert.message}
              </p>
              <button
                type="button"
                onClick={() => {
                  const cb = customAlert.onClose;
                  setCustomAlert({ show: false, message: "", onClose: null });
                  if (cb) cb();
                }}
                style={{
                  padding: "10px 24px",
                  background: "#cf2e2e",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "10px",
                  fontWeight: "700",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                  width: "100%"
                }}
              >
                OK
              </button>
            </div>
          </div>
        )}
        
        {reschedulePaymentData && (
          <div className="jt-modal-overlay" style={{
            position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999
          }}>
            <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "90%", maxWidth: "420px", border: "1.5px solid #e2e8f0", textAlign: "left" }}>
              <h3 style={{ margin: "0 0 20px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.3rem", fontWeight: "800", textAlign: "center" }}>
                {reschedulePaymentData.isGreater ? "Additional Fare Required" : reschedulePaymentData.isLess ? "Fare Difference Refundable" : "Confirm Reschedule"}
              </h3>
              
              <div style={{ background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem" }}>
                  <span style={{ color: "#64748b", fontWeight: "600" }}>Previous Bus Fare:</span>
                  <span style={{ color: "#1e293b", fontWeight: "700" }}>₹{reschedulePaymentData.oldPrice}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem" }}>
                  <span style={{ color: "#64748b", fontWeight: "600" }}>New Bus Fare:</span>
                  <span style={{ color: "#1e293b", fontWeight: "700" }}>₹{reschedulePaymentData.newPrice}</span>
                </div>
                <div style={{ borderTop: "1.5px dashed #cbd5e1", margin: "4px 0" }} />
                
                {reschedulePaymentData.isGreater && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                    <span style={{ color: "#cf2e2e", fontWeight: "800" }}>Remaining to Pay:</span>
                    <span style={{ color: "#cf2e2e", fontWeight: "800" }}>₹{reschedulePaymentData.diff}</span>
                  </div>
                )}
                
                {reschedulePaymentData.isLess && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                    <span style={{ color: "#059669", fontWeight: "800" }}>Remaining to Claim:</span>
                    <span style={{ color: "#059669", fontWeight: "800" }}>₹{reschedulePaymentData.diff}</span>
                  </div>
                )}
                
                {!reschedulePaymentData.isGreater && !reschedulePaymentData.isLess && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                    <span style={{ color: "#64748b", fontWeight: "800" }}>Fare Difference:</span>
                    <span style={{ color: "#475569", fontWeight: "800" }}>₹0</span>
                  </div>
                )}
              </div>
              
              <p style={{ margin: "0 0 20px 0", fontSize: "0.82rem", color: "#64748b", lineHeight: "1.5", textAlign: "center" }}>
                {reschedulePaymentData.isGreater 
                  ? "You need to pay the remaining balance to confirm this reschedule." 
                  : reschedulePaymentData.isLess 
                    ? "The remaining balance will be claimed and refunded back to your source account/wallet."
                    : "Both fares are equal. No additional payment or refund is required."}
              </p>
              
              <div style={{ display: "flex", gap: "12px" }}>
                <button type="button" onClick={() => setReschedulePaymentData(null)} style={{ flex: 1, padding: "12px", background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "10px", fontWeight: "700", color: "#475569", cursor: "pointer" }}>Cancel</button>
                <button 
                  type="button" 
                  onClick={() => executeFinalizeReschedule(reschedulePaymentData.newSeat, reschedulePaymentData.newBus, reschedulePaymentData.newPrice, reschedulePaymentData.oldPrice)} 
                  style={{ 
                    flex: 1, 
                    padding: "12px", 
                    background: reschedulePaymentData.isLess ? "#059669" : "#cf2e2e", 
                    color: "#ffffff", 
                    border: "none", 
                    borderRadius: "10px", 
                    fontWeight: "700", 
                    cursor: "pointer", 
                    boxShadow: reschedulePaymentData.isLess ? "0 4px 12px rgba(5, 150, 105, 0.2)" : "0 4px 12px rgba(207, 46, 46, 0.2)" 
                  }}
                >
                  {reschedulePaymentData.isGreater ? "Pay & Confirm" : reschedulePaymentData.isLess ? "Claim & Confirm" : "Confirm Reschedule"}
                </button>
              </div>
            </div>
          </div>
        )}

        {isProcessingBooking && (
          <div className="jt-booking-loader-overlay">
            <div className="jt-loader-content">
              <div className="jt-bus-animation-container">
                <div className="jt-speed-line jt-speed-line-1"></div>
                <div className="jt-speed-line jt-speed-line-2"></div>
                <div className="jt-speed-line jt-speed-line-3"></div>
                <div className="jt-exhaust-smoke jt-exhaust-smoke-1"></div>
                <div className="jt-exhaust-smoke jt-exhaust-smoke-2"></div>
                <div className="jt-exhaust-smoke jt-exhaust-smoke-3"></div>
                
                <svg className="jt-animated-bus" viewBox="0 0 130 60" fill="none" xmlns="http://www.w3.org/2000/svg">
               
                  <rect x="5" y="5" width="120" height="40" rx="8" fill="#cf2e2e" />
                
                  <path d="M125 15 L120 5 H105 V45 H125 Z" fill="#cf2e2e" />
                  
                  <path d="M123 16 L119 8 H108 V28 H123 Z" fill="#e2e8f0" />
                 
                  <rect x="15" y="10" width="15" height="15" rx="2" fill="#e2e8f0" />
                  <rect x="35" y="10" width="15" height="15" rx="2" fill="#e2e8f0" />
                  <rect x="55" y="10" width="15" height="15" rx="2" fill="#e2e8f0" />
                  <rect x="75" y="10" width="15" height="15" rx="2" fill="#e2e8f0" />
                 
                  <text x="25" y="36" fill="#ffffff" fontSize="8" fontWeight="bold" fontFamily="Montserrat">JAGAN TRAVELS</text>
                  
                  <circle cx="30" cy="48" r="9" fill="#1e293b" />
                  <circle cx="30" cy="48" r="4" fill="#cbd5e1" />
                  <circle cx="100" cy="48" r="9" fill="#1e293b" />
                  <circle cx="100" cy="48" r="4" fill="#cbd5e1" />
                  
                  <circle cx="123" cy="38" r="2.5" fill="#fef08a" />
              
                  <rect x="5" y="15" width="2" height="10" rx="1" fill="#f43f5e" />
                </svg>
                
                <div className="jt-animated-road">
                  <div className="jt-road-dashes"></div>
                </div>
              </div>
              
              <h3 className="jt-loader-title">Securing your seat...</h3>
              <p className="jt-loader-text">Please do not refresh or close this page. We are preparing your ticket.</p>
              
              <div className="jt-loader-progress-bar">
                <div className="jt-loader-progress-fill"></div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderDetailedTicketModal = () => {
    if (!selectedBookingForDetail) return null;
    
    const b = selectedBookingForDetail;
    const busInfo = (buses && buses.length ? buses : JSON.parse(localStorage.getItem("jt_buses") || "[]")).find((bus) => bus.name === b.busName);
    
    const arrivalTime = b.arr || (busInfo ? busInfo.arr : "--:--");
    const durationTime = b.duration || (busInfo ? busInfo.duration : "7h 30m");
    const busType = busInfo ? (busInfo.isSleeper ? "A/C Sleeper (2+1)" : "A/C Seater (2+2)") : "AC Seater";
    const pricePaid = b.price || (busInfo ? busInfo.price : 750);
    const rating = b.rating || (busInfo ? busInfo.rating : "4.5");
    const currentUserSession = localStorage.getItem("jt_current_user");
    const sessionUser = currentUserSession ? JSON.parse(currentUserSession) : null;
    const activeUser = sessionUser || loggedInUser;
    
    const finalName = b.registeredName || activeUser?.name || b.passengerName || "Passenger";
    const finalMobile = b.registeredMobile || activeUser?.mobile || "9347274151";
    
    return (
      <div className="jt-modal-overlay" onClick={() => setSelectedBookingForDetail(null)}>
        <div className="jt-detailed-ticket" onClick={(e) => e.stopPropagation()}>
          
          <div className="jt-ticket-cut jt-ticket-cut-top" />
          <div className="jt-ticket-cut jt-ticket-cut-bottom" />
          
          <button 
            type="button" 
            className="jt-ticket-close-btn"
            onClick={() => setSelectedBookingForDetail(null)}
          >
            ×
          </button>
          
          <div className="jt-ticket-main-section">
            <div className="jt-ticket-brand-header">
              <span className="jt-ticket-brand-logo">JAGAN TRAVELS</span>
              <span className="jt-ticket-badge" style={b.status === 'AdminCancelled' ? {background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5'} : {}}>
                {b.status === 'AdminCancelled' ? 'OPERATOR CANCELLED' : 'BOARDING PASS'}
              </span>
            </div>
            
            <div className="jt-ticket-route-row">
              <div className="jt-route-station">
                <span className="jt-station-code">{(b.from || "").substring(0, 3).toUpperCase()}</span>
                <span className="jt-station-name">{b.from}</span>
              </div>
              <div className="jt-route-arrow-connector">
                <span className="jt-route-duration">{durationTime}</span>
                <div className="jt-route-connector-line" />
                <span className="jt-route-rating">★ {rating}</span>
              </div>
              <div className="jt-route-station">
                <span className="jt-station-code">{(b.to || "").substring(0, 3).toUpperCase()}</span>
                <span className="jt-station-name">{b.to}</span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-8px", marginBottom: "16px" }}>
              <span 
                onClick={() => setViewingRouteBooking(b)}
                style={{
                  color: "#cf2e2e",
                  fontWeight: "700",
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px"
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="12" cy="12" r="10"/>
                  <polygon points="12 8 8 12 11 12 11 16 13 16 13 12 16 12 12 8"/>
                </svg>
                View Bus Route & Stops
              </span>
            </div>
            
            <div className="jt-ticket-info-grid">
              <div className="jt-info-item">
                <span className="jt-info-lbl">BUS SERVICE</span>
                <span className="jt-info-val">{b.busName}</span>
                <span className="jt-info-subval">{busType}</span>
              </div>
              <div className="jt-info-item">
                <span className="jt-info-lbl">BOARDING POINT</span>
                <span className="jt-info-val">{b.boardingPoint || b.from}</span>
                <span className="jt-info-subval">Time: {b.boardingTime || b.dep} · Date: {b.date}</span>
              </div>
              <div className="jt-info-item">
                <span className="jt-info-lbl">DROPPING POINT</span>
                <span className="jt-info-val">{b.droppingPoint || b.to}</span>
                <span className="jt-info-subval">Time: {b.droppingTime || arrivalTime} · Date: {b.date}</span>
              </div>
              <div className="jt-info-item">
                <span className="jt-info-lbl">PASSENGER NAME</span>
                <span className="jt-info-val">{finalName}</span>
                <span className="jt-info-subval">Mobile: {finalMobile}</span>
              </div>
            </div>

            {(() => {
              const depDateTime = getDepartureDateTime(b.date, b.dep);
              const now = new Date();
              const diffHours = (depDateTime - now) / (1000 * 60 * 60);

              if (diffHours <= 2) {
                const assignmentsData = JSON.parse(localStorage.getItem("jt_driver_assignments") || "[]");
                const driversData = JSON.parse(localStorage.getItem("jt_drivers") || "[]");
                const activeAssignment = assignmentsData.find(
                  asg => (asg.busName === b.busName || Number(asg.busId) === Number(b.busId)) && isSameDate(asg.date, b.date)
                );

                if (activeAssignment) {
                  const driver = driversData.find(drv => drv.id === activeAssignment.driverId) || {
                    name: activeAssignment.driverName,
                    experience: "5",
                    status: "On Duty",
                    phone: "9876543210"
                  };

                  const statusColors = {
                    "Available": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
                    "On Duty": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
                    "Leave": { bg: "#fef2f2", text: "#b91c1c", border: "#fca5a5" }
                  };

                  const statusStyle = statusColors[driver.status] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };

                  return (
                    <div style={{ marginTop: "16px", background: "#f8fafc", padding: "16px", borderRadius: "12px", border: "1.5px solid #cbd5e1", textAlign: "left" }}>
                      <span style={{ display: "block", color: "#1e293b", fontWeight: "800", marginBottom: "8px", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.5px" }}>Assigned Driver Details</span>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px", fontSize: "0.8rem", color: "#475569", fontWeight: "600" }}>
                        <div>Driver Name: <strong style={{ color: "#1e293b" }}>{driver.name}</strong></div>
                        <div>Experience: <strong style={{ color: "#1e293b" }}>{driver.experience} Years</strong></div>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          Status: 
                          <span style={{
                            backgroundColor: statusStyle.bg,
                            color: statusStyle.text,
                            border: `1px solid ${statusStyle.border}`,
                            padding: "1px 6px",
                            borderRadius: "10px",
                            fontSize: "0.75rem",
                            fontWeight: "700"
                          }}>{driver.status}</span>
                        </div>
                        <div>Contact: <strong style={{ color: "#1e293b" }}>{driver.phone || "N/A"}</strong></div>
                      </div>
                    </div>
                  );
                }
              }
              return null;
            })()}

            {(b.status === "AdminCancelled" || b.status === "REFUNDED" || b.refundDone === true) && (() => {
              const alreadyRefunded = b.refundDone === true || b.status === "REFUNDED";
              const alreadyRescheduled = b.isRescheduled === true || b.status === "Rescheduled";
              return (
                <div id="admin-cancel-action-box" style={{ marginTop: "16px", background: "#fee2e2", padding: "12px", borderRadius: "10px", border: "1px solid #fca5a5" }}>
                  <span style={{ display: "block", color: "#991b1b", fontWeight: "700", marginBottom: "4px", fontSize: "0.85rem" }}>Trip Cancelled by Operator</span>
                  <span style={{ display: "block", color: "#cf2e2e", fontSize: "0.8rem", marginBottom: "12px", fontWeight: "600" }}>Reason: {b.adminCancelReason}</span>
                  {alreadyRefunded ? (
                    <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "10px 14px", color: "#065f46", fontWeight: "700", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "8px" }}>
                      ✅ Refund already processed. Amount will be credited in 5-7 business days.
                    </div>
                  ) : alreadyRescheduled ? (
                    <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "10px 14px", color: "#065f46", fontWeight: "700", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "8px" }}>
                      ✅ Your ticket has already been rescheduled successfully.
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                      <button 
                        type="button" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBookingForDetail(null);
                          handleAdminCancelAction(b, "reschedule");
                        }}
                        style={{ padding: "8px 16px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "700", cursor: "pointer" }}
                      >
                        Reschedule Ticket
                      </button>
                      <button 
                        type="button" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBookingForDetail(null);
                          handleAdminCancelAction(b, "refund");
                        }}
                        style={{ padding: "8px 16px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "700", cursor: "pointer" }}
                      >
                        Refund ₹{pricePaid}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          
          <div className="jt-ticket-stub-section">
            <div className="jt-stub-header">
              <span className="jt-stub-lbl-small">SEAT NUMBER</span>
              <span className="jt-stub-seat-number">{b.seat}</span>
            </div>
            
            <div className="jt-stub-details">
              <div className="jt-stub-detail-item">
                <span className="jt-stub-lbl">FARE PAID</span>
                <span className="jt-stub-val font-red">₹{pricePaid}</span>
              </div>
              <div className="jt-stub-detail-item">
                <span className="jt-stub-lbl">GATE/PLATFORM</span>
                <span className="jt-stub-val">PF-4</span>
              </div>
            </div>
            
            <div className="jt-stub-barcode-area">
              <div className="jt-stub-barcode-lines">
                <div className="barcode-line w-2" />
                <div className="barcode-line w-4" />
                <div className="barcode-line w-1" />
                <div className="barcode-line w-3" />
                <div className="barcode-line w-1" />
                <div className="barcode-line w-2" />
                <div className="barcode-line w-4" />
                <div className="barcode-line w-1" />
                <div className="barcode-line w-2" />
              </div>
              <span className="jt-stub-ticket-id">{b.bookingId}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderCancellationModal = () => {
    if (!cancellingBooking) return null;

    const b = cancellingBooking;
    const busInfo = (buses && buses.length ? buses : JSON.parse(localStorage.getItem("jt_buses") || "[]")).find((bus) => bus.name === b.busName);
    
    const pricePaid = b.price || (busInfo ? busInfo.price : 1200);
    const passengerName = b.passengerName || (loggedInUser ? loggedInUser.fullName : "Priya");
    const seatNo = b.seat || b.seatNo || "A1";

    const tripDate = parseBookingDate(b.date);
    const tripTime = tripDate.getTime();
    const nowTime = new Date().getTime();
    const diffMs = tripTime - nowTime;
    const diffHours = diffMs / (1000 * 60 * 60);

    let refundPercent = 0;
    let cancellationFee = pricePaid;
    let refundAmount = 0;

    if (diffHours >= 24) {
      refundPercent = 90;
      cancellationFee = Math.round(pricePaid * 0.1);
      refundAmount = pricePaid - cancellationFee;
    } else if (diffHours >= 12) {
      refundPercent = 50;
      cancellationFee = Math.round(pricePaid * 0.5);
      refundAmount = pricePaid - cancellationFee;
    } else {
      refundPercent = 0;
      cancellationFee = pricePaid;
      refundAmount = 0;
    }

    const executeCancellation = () => {
      const updatedBookings = myBookings.filter(item => item.bookingId !== b.bookingId);
      setMyBookings(updatedBookings);

      if (loggedInUser) {
        localStorage.setItem(`jt_bookings_${loggedInUser.mobile}`, JSON.stringify(updatedBookings));
      }

      const globalBookings = JSON.parse(localStorage.getItem("jt_global_bookings") || "[]");
      const updatedGlobal = globalBookings.filter(item => item.bookingId !== b.bookingId);
      localStorage.setItem("jt_global_bookings", JSON.stringify(updatedGlobal));

      // Log cancellation for Admin Control Panel
      const cancellations = JSON.parse(localStorage.getItem("jt_global_cancellations") || "[]");
      cancellations.push({
        cancellationId: `cx-${Date.now()}`,
        bookingId: b.bookingId,
        passengerName,
        busName: b.busName,
        route: `${b.from} → ${b.to}`,
        date: b.date,
        seatNo,
        farePaid: pricePaid,
        cancellationFee,
        refundAmount,
        reason: cancellationReason || "Passenger Cancelled",
        refundStatus: "Refund Initiated Successfully",
        timestamp: new Date().toLocaleString()
      });
      localStorage.setItem("jt_global_cancellations", JSON.stringify(cancellations));

      const referenceId = `RFD${Date.now().toString().slice(-8)}`;
      const notifBody = `Dear ${passengerName},

Your refund for Booking ID: ${b.bookingId}
has been successfully processed.

Refund Amount: ₹${refundAmount}

Refund Reference ID:
${referenceId}

Thank you for choosing Jagan Travels.`;

      addPassengerNotification("🔔 Refund Completed", notifBody);

      if (selectedBookingForDetail && selectedBookingForDetail.bookingId === b.bookingId) {
        setSelectedBookingForDetail(null);
      }
      if (searchedBookingTicket && searchedBookingTicket.bookingId === b.bookingId) {
        setSearchedBookingTicket(null);
      }

      setCancelledResult({
        bookingId: b.bookingId,
        passengerName,
        route: `${b.from} → ${b.to}`,
        date: b.date,
        seatNo,
        farePaid: pricePaid,
        cancellationFee,
        refundAmount,
        refundPercent,
        refundStatus: "Processing"
      });
    };

    const downloadReceipt = () => {
      const receiptText = `=========================================
          JAGAN TRAVELS
    CANCELLATION RECEIPT
=========================================
Status: Cancelled
Booking ID: ${b.bookingId}
Passenger: ${passengerName}
Route: ${b.from} -> ${b.to}
Journey Date: ${b.date}
Seat No: ${seatNo}
Fare Paid: INR ${pricePaid}
Cancellation Fee: INR ${cancellationFee} (${100 - refundPercent}% Fee)
Refund Amount: INR ${refundAmount} (${refundPercent}% Refund)
Refund Status: Processing
Refund Mode: Original Payment Source
Processed On: ${new Date().toLocaleString()}
=========================================
Thank you for choosing Jagan Travels.`;

      const blob = new Blob([receiptText], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Cancellation_Receipt_${b.bookingId}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    return (
      <div 
        className="jt-modal-overlay" 
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          background: "rgba(15, 23, 42, 0.6)",
          backdropFilter: "blur(4px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 99999,
        }}
        onClick={() => {
          if (cancelledResult) {
            setCancellingBooking(null);
            setCancelledResult(null);
          }
        }}
      >
        <div 
          style={{
            background: "#ffffff",
            borderRadius: "24px",
            padding: "32px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            maxWidth: "500px",
            width: "90%",
            maxHeight: "90vh",
            overflowY: "auto",
            border: "1.5px solid #e2e8f0",
            position: "relative"
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button 
            type="button" 
            onClick={() => {
              setCancellingBooking(null);
              setCancelledResult(null);
            }}
            style={{
              position: "absolute",
              top: "20px",
              right: "20px",
              background: "none",
              border: "none",
              fontSize: "1.5rem",
              fontWeight: "bold",
              color: "#94a3b8",
              cursor: "pointer"
            }}
          >
            ×
          </button>

          {cancelledResult ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px", textAlign: "left" }}>
              <div style={{ textAlign: "center", marginBottom: "2px" }}>
                <div style={{
                  background: "#fee2e2",
                  color: "#ef4444",
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 10px auto",
                  fontSize: "1.5rem"
                }}>
                  ✓
                </div>
                <h3 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.3rem", color: "#1e293b" }}>Ticket Cancelled</h3>
              </div>

              <div style={{ background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: "14px", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b", fontWeight: "600", fontSize: "0.85rem" }}>Status:</span>
                  <span style={{ color: "#ef4444", fontWeight: "800", fontSize: "0.85rem", textTransform: "uppercase" }}>Cancelled</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b", fontWeight: "600", fontSize: "0.85rem" }}>Booking ID:</span>
                  <span style={{ color: "#1e293b", fontWeight: "700", fontSize: "0.85rem" }}>{cancelledResult.bookingId}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b", fontWeight: "600", fontSize: "0.85rem" }}>Refund Amount:</span>
                  <span style={{ color: "#cf2e2e", fontWeight: "800", fontSize: "0.95rem" }}>₹{cancelledResult.refundAmount}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b", fontWeight: "600", fontSize: "0.85rem" }}>Refund Status:</span>
                  <span style={{ color: "#b45309", background: "#fef3c7", padding: "2px 8px", borderRadius: "6px", fontWeight: "800", fontSize: "0.75rem" }}>{cancelledResult.refundStatus}</span>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => generateTicketPdf({ ...(cancellingBooking || {}), ...(cancelledResult || {}), status: "CANCELLED" }, loggedInUser)}
                  style={{
                    padding: "11px",
                    background: "#cf2e2e",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "12px",
                    fontWeight: "800",
                    fontSize: "0.9rem",
                    cursor: "pointer",
                    boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                    transition: "all 0.2s"
                  }}
                >
                  Download Cancellation Receipt
                </button>
                <button
                  type="button"
                  onClick={() => generateTicketPdf({ ...(cancellingBooking || {}), ...(cancelledResult || {}), status: "CANCELLED" }, loggedInUser, "view")}
                  style={{
                    padding: "11px",
                    background: "#eef2ff",
                    color: "#4f5db3",
                    border: "1.5px solid #c7d2fe",
                    borderRadius: "12px",
                    fontWeight: "700",
                    fontSize: "0.9rem",
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                >
                  View Receipt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCancellingBooking(null);
                    setCancelledResult(null);
                  }}
                  style={{
                    padding: "11px",
                    background: "#ffffff",
                    color: "#475569",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "12px",
                    fontWeight: "700",
                    fontSize: "0.9rem",
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px", textAlign: "left" }}>
              <div>
                <h3 style={{ margin: "0 0 4px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.4rem", color: "#1e293b" }}>Cancel Ticket</h3>
                <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748b", fontWeight: "500" }}>Please review the cancellation details and policy below.</p>
              </div>

              <div style={{ borderBottom: "1.5px solid #f1f5f9", paddingBottom: "16px" }}>
                <span style={{ display: "block", fontSize: "0.75rem", fontWeight: "800", color: "#cf2e2e", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>Step 1: Booking Details</span>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px" }}>
                  <div>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#94a3b8", fontWeight: "700" }}>Booking ID</span>
                    <span style={{ fontSize: "0.85rem", color: "#1e293b", fontWeight: "700" }}>{b.bookingId}</span>
                  </div>
                  <div>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#94a3b8", fontWeight: "700" }}>Passenger</span>
                    <span style={{ fontSize: "0.85rem", color: "#1e293b", fontWeight: "700" }}>{passengerName}</span>
                  </div>
                  <div style={{ gridColumn: "span 2" }}>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#94a3b8", fontWeight: "700" }}>Route</span>
                    <span style={{ fontSize: "0.85rem", color: "#1e293b", fontWeight: "700" }}>{b.from} → {b.to}</span>
                  </div>
                  <div>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#94a3b8", fontWeight: "700" }}>Journey Date</span>
                    <span style={{ fontSize: "0.85rem", color: "#1e293b", fontWeight: "700" }}>{b.date}</span>
                  </div>
                  <div>
                    <span style={{ display: "block", fontSize: "0.7rem", color: "#94a3b8", fontWeight: "700" }}>Seat No / Fare</span>
                    <span style={{ fontSize: "0.85rem", color: "#1e293b", fontWeight: "700" }}>{seatNo} | ₹{pricePaid}</span>
                  </div>
                </div>
              </div>

              <div style={{ borderBottom: "1.5px solid #f1f5f9", paddingBottom: "16px" }}>
                <span style={{ display: "block", fontSize: "0.75rem", fontWeight: "800", color: "#cf2e2e", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>Step 2: Cancellation Policy</span>
                <div style={{ background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: "12px", padding: "12px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.8rem", color: "#475569", fontWeight: "600" }}>
                    <span style={{ color: "#10b981" }}>✓</span>
                    <span>Before 24 hrs → 90% Refund</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.8rem", color: "#475569", fontWeight: "600" }}>
                    <span style={{ color: "#10b981" }}>✓</span>
                    <span>12-24 hrs → 50% Refund</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.8rem", color: "#475569", fontWeight: "600" }}>
                    <span style={{ color: "#10b981" }}>✓</span>
                    <span>Less than 12 hrs → No Refund</span>
                  </div>
                </div>
              </div>

              <div style={{ borderBottom: "1.5px solid #f1f5f9", paddingBottom: "16px" }}>
                <span style={{ display: "block", fontSize: "0.75rem", fontWeight: "800", color: "#cf2e2e", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>Step 3: Reason for Cancellation</span>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {[
                    "Change of plans",
                    "Found another bus",
                    "Booking mistake",
                    "Health issue",
                    "Other"
                  ].map((reason) => (
                    <label key={reason} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "#374151", fontWeight: "600", cursor: "pointer" }}>
                      <input 
                        type="radio" 
                        name="cancellationReason" 
                        value={reason} 
                        checked={cancellationReason === reason} 
                        onChange={(e) => setCancellationReason(e.target.value)}
                        style={{ accentColor: "#cf2e2e" }}
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ borderBottom: "1.5px solid #f1f5f9", paddingBottom: "16px" }}>
                <span style={{ display: "block", fontSize: "0.75rem", fontWeight: "800", color: "#cf2e2e", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>Step 4: Refund Details</span>
                <div style={{ background: "#ffebeb", border: "1.5px solid #fca5a5", borderRadius: "12px", padding: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "#64748b", fontWeight: "600" }}>Ticket Amount:</span>
                    <span style={{ color: "#1e293b", fontWeight: "700" }}>₹{pricePaid}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "#64748b", fontWeight: "600" }}>Cancellation Fee:</span>
                    <span style={{ color: "#ef4444", fontWeight: "700" }}>₹{cancellationFee}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", fontWeight: "800", borderTop: "1px dashed #fca5a5", paddingTop: "8px", marginTop: "4px" }}>
                    <span style={{ color: "#cf2e2e" }}>Refund Amount:</span>
                    <span style={{ color: "#cf2e2e" }}>₹{refundAmount}</span>
                  </div>
                  <span style={{ display: "block", fontSize: "0.72rem", color: "#64748b", marginTop: "4px", fontWeight: "600" }}>
                    * Refund will be credited within 5-7 business days.
                  </span>
                </div>
              </div>

              <div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "0.85rem", color: "#374151", fontWeight: "700", cursor: "pointer" }}>
                  <input 
                    type="checkbox" 
                    checked={cancellationAgreed} 
                    onChange={(e) => setCancellationAgreed(e.target.checked)}
                    style={{ marginTop: "3px", accentColor: "#cf2e2e" }}
                  />
                  <span>I have read and agree to the cancellation policy.</span>
                </label>
              </div>

              <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setCancellingBooking(null)}
                  style={{
                    flex: 1,
                    padding: "14px",
                    background: "#ffffff",
                    color: "#475569",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "12px",
                    fontWeight: "700",
                    fontSize: "0.9rem",
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  disabled={!cancellationAgreed || !cancellationReason}
                  onClick={executeCancellation}
                  style={{
                    flex: 1,
                    padding: "14px",
                    background: (!cancellationAgreed || !cancellationReason) ? "#cbd5e1" : "#cf2e2e",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "12px",
                    fontWeight: "800",
                    fontSize: "0.9rem",
                    cursor: (!cancellationAgreed || !cancellationReason) ? "not-allowed" : "pointer",
                    boxShadow: (!cancellationAgreed || !cancellationReason) ? "none" : "0 4px 12px rgba(207, 46, 46, 0.2)",
                    transition: "all 0.2s"
                  }}
                >
                  Cancel Ticket
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };
  const renderNotificationDetailModal = () => {
    if (!selectedNotificationForDetail) return null;
    const n = selectedNotificationForDetail;
    return (
      <div style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(15, 23, 42, 0.6)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 99999,
      }} onClick={() => setSelectedNotificationForDetail(null)}>
        <div style={{
          background: "#ffffff",
          padding: "30px",
          borderRadius: "20px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          maxWidth: "500px",
          width: "90%",
          textAlign: "left",
          border: "1.5px solid #e2e8f0",
          position: "relative"
        }} onClick={e => e.stopPropagation()}>
          <button 
            type="button" 
            onClick={() => setSelectedNotificationForDetail(null)}
            style={{
              position: "absolute",
              top: "16px",
              right: "16px",
              background: "none",
              border: "none",
              fontSize: "1.5rem",
              fontWeight: "700",
              color: "#94a3b8",
              cursor: "pointer"
            }}
          >
            ×
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px", borderBottom: "2px solid #f1f5f9", paddingBottom: "12px" }}>
            {(() => {
              const isDriver = n.title && (n.title.includes("Driver") || n.title.includes("driver"));
              const isRefund = n.title && (n.title.includes("Refund") || n.title.includes("refund"));
              const isCancel = n.title && (n.title.includes("Cancel") || n.title.includes("cancel"));

              let iconColor = "#4f46e5";
              let bgCircle = "#f0f4ff";
              let svgMarkup = (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth="2.5">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              );

              if (isDriver) {
                iconColor = "#cf2e2e";
                bgCircle = "#fff5f5";
                svgMarkup = (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth="2.5">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                );
              } else if (isRefund) {
                iconColor = "#059669";
                bgCircle = "#ecfdf5";
                svgMarkup = (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth="2.5">
                    <line x1="12" y1="1" x2="12" y2="23" />
                    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                  </svg>
                );
              } else if (isCancel) {
                iconColor = "#dc2626";
                bgCircle = "#fef2f2";
                svgMarkup = (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={iconColor} strokeWidth="2.5">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                );
              }

              const cleanTitle = n.title 
                ? n.title.replace(/[\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDC00-\uDFFF]/g, '').trim()
                : "Notification";

              return (
                <>
                  <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: bgCircle, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {svgMarkup}
                  </div>
                  <h3 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.2rem", color: "#1e293b" }}>
                    {cleanTitle}
                  </h3>
                </>
              );
            })()}
          </div>
          <p style={{ fontSize: "0.95rem", color: "#475569", lineHeight: "1.6", fontWeight: "600", marginBottom: "20px", whiteSpace: "pre-line" }}>
            {n.body}
          </p>
          {(() => {
            const relatedBooking = myBookings.find(b => b.bookingId === n.bookingId);
            const isCancelled = n.title && (n.title.toLowerCase().includes("cancel") || n.title.toLowerCase().includes("cancle"));
            
            if (relatedBooking) {
              const alreadyRefunded = relatedBooking.refundDone === true || relatedBooking.status === "REFUNDED";
              const alreadyRescheduled = relatedBooking.isRescheduled === true || relatedBooking.status === "Rescheduled";
              
              if (alreadyRefunded) {
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "15px" }}>
                    <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "10px 14px", color: "#065f46", fontWeight: "700", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "8px" }}>
                      ✅ Refund already processed. Amount will be credited in 5-7 business days.
                    </div>
                    <button type="button" onClick={() => setSelectedNotificationForDetail(null)} style={{ padding: "10px 24px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "700", fontSize: "0.9rem", cursor: "pointer", width: "100%" }}>Close</button>
                  </div>
                );
              }
              
              if (alreadyRescheduled) {
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "15px" }}>
                    <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "10px 14px", color: "#065f46", fontWeight: "700", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "8px" }}>
                      ✅ Your ticket has already been rescheduled successfully to bus {relatedBooking.busName} (Seat {relatedBooking.seat}).
                    </div>
                    <button type="button" onClick={() => setSelectedNotificationForDetail(null)} style={{ padding: "10px 24px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "700", fontSize: "0.9rem", cursor: "pointer", width: "100%" }}>Close</button>
                  </div>
                );
              }
            }

            if (relatedBooking && (relatedBooking.status === "AdminCancelled" || isCancelled)) {
              return (
                <div style={{ display: "flex", gap: "12px", marginTop: "15px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNotificationForDetail(null);
                      initiateRefund(relatedBooking);
                    }}
                    style={{
                      flex: 1,
                      padding: "12px",
                      background: "#ffffff",
                      color: "#cf2e2e",
                      border: "1.5px solid #cf2e2e",
                      borderRadius: "10px",
                      fontWeight: "700",
                      fontSize: "0.9rem",
                      cursor: "pointer"
                    }}
                  >
                    Request Refund
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNotificationForDetail(null);
                      initiateReschedule(relatedBooking);
                    }}
                    style={{
                      flex: 1,
                      padding: "12px",
                      background: "#059669",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "10px",
                      fontWeight: "700",
                      fontSize: "0.9rem",
                      cursor: "pointer",
                      boxShadow: "0 4px 12px rgba(5, 150, 105, 0.2)"
                    }}
                  >
                    Reschedule Journey
                  </button>
                </div>
              );
            }

            return (
              <button
                type="button"
                onClick={() => setSelectedNotificationForDetail(null)}
                style={{
                  padding: "10px 24px",
                  background: "#cf2e2e",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "10px",
                  fontWeight: "700",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                  width: "100%"
                }}
              >
                Close
              </button>
            );
          })()}
        </div>
      </div>
    );
  };

  const renderRouteModal = () => {
    if (!viewingRouteBooking) return null;

    const b = viewingRouteBooking;
    const fromCity = b.from || "";
    const toCity = b.to || "";
    
    const departureStops = MOCK_BOARDING_POINTS[fromCity] || [];
    const arrivalStops = MOCK_BOARDING_POINTS[toCity] || [];
    
    let highwayStops = [];
    const routeKey = `${fromCity.toLowerCase()}-${toCity.toLowerCase()}`;
    const reverseKey = `${toCity.toLowerCase()}-${fromCity.toLowerCase()}`;
    
    if (routeKey === "chennai-bangalore" || reverseKey === "chennai-bangalore") {
      highwayStops = [
        "Sriperumbudur Highway Stop",
        "Kanchipuram Bypass",
        "Vellore Toll Plaza",
        "Ambur Bypass Stop",
        "Vaniyambadi Toll Gate",
        "Hosur Jagan Office"
      ];
    } else if (routeKey === "chennai-coimbatore" || reverseKey === "chennai-coimbatore") {
      highwayStops = [
        "Viluppuram Toll Gate",
        "Ulundurpet Bypass",
        "Salem Jagan Terminus",
        "Erode Bypass Toll",
        "Avinashi Bypass Stop"
      ];
    } else if (routeKey === "chennai-madurai" || reverseKey === "chennai-madurai") {
      highwayStops = [
        "Viluppuram Bus Stand",
        "Ulundurpet Bypass",
        "Perambalur Toll Gate",
        "Trichy Central Point",
        "Melur Bypass stop"
      ];
    } else if (routeKey === "chennai-hyderabad" || reverseKey === "chennai-hyderabad") {
      highwayStops = [
        "Nellore Bypass Point",
        "Ongole Bypass",
        "Chilakaluripet bypass",
        "Guntur Plaza",
        "Vijayawada Highway Point",
        "Suryapet Toll Plaza"
      ];
    } else {
      highwayStops = [
        "Highway Food Court Stop",
        "Toll Plaza Junction Stop",
        "Intermediate City Bypass Point"
      ];
    }

    if (fromCity.toLowerCase() !== "chennai" && fromCity.toLowerCase() !== "bangalore" && fromCity.toLowerCase() !== "coimbatore" && fromCity.toLowerCase() !== "madurai" && fromCity.toLowerCase() !== "trichy" && fromCity.toLowerCase() !== "hyderabad") {
      // default sorting
    } else if (fromCity.toLowerCase() !== "chennai" && fromCity.toLowerCase() !== "bangalore") {
      highwayStops = [...highwayStops].reverse();
    }

    const stops = [
      ...departureStops.map((s, idx) => ({ 
        name: s.name, 
        type: idx === 0 ? "starting-point" : "boarding-city-stop", 
        info: idx === 0 ? "Bus Origin Stop" : "En-route Boarding",
        time: s.timeOffset > 0 ? `+${s.timeOffset}m` : "Origin"
      })),
      ...highwayStops.map(s => ({ 
        name: s, 
        type: "highway-stop", 
        info: "Highway En-route Stop",
        time: "En-route"
      })),
      ...arrivalStops.map((s, idx) => ({ 
        name: s.name, 
        type: idx === arrivalStops.length - 1 ? "ending-point" : "dropping-city-stop", 
        info: idx === arrivalStops.length - 1 ? "Bus Terminus (Destination)" : "En-route Drop-off",
        time: `+${s.timeOffset}m`
      }))
    ];

    let boardingIdx = stops.findIndex(s => s.name.toLowerCase() === (b.boardingPoint || "").toLowerCase());
    let droppingIdx = stops.findIndex(s => s.name.toLowerCase() === (b.droppingPoint || "").toLowerCase());

    if (boardingIdx === -1) boardingIdx = 0;
    if (droppingIdx === -1) droppingIdx = stops.length - 1;

    return (
      <div 
        className="jt-modal-overlay" 
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          background: "rgba(15, 23, 42, 0.6)",
          backdropFilter: "blur(4px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 99999,
        }}
        onClick={() => setViewingRouteBooking(null)}
      >
        <div 
          style={{
            background: "#ffffff",
            borderRadius: "24px",
            padding: "32px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.15)",
            maxWidth: "540px",
            width: "90%",
            maxHeight: "85vh",
            overflowY: "auto",
            border: "1.5px solid #e2e8f0",
            position: "relative",
            textAlign: "left"
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button 
            type="button" 
            onClick={() => setViewingRouteBooking(null)}
            style={{
              position: "absolute",
              top: "20px",
              right: "20px",
              background: "none",
              border: "none",
              fontSize: "1.5rem",
              fontWeight: "bold",
              color: "#94a3b8",
              cursor: "pointer"
            }}
          >
            ×
          </button>

          <div style={{ marginBottom: "20px" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#cf2e2e", textTransform: "uppercase", letterSpacing: "1px" }}>Complete Bus Route & Stops</span>
            <h3 style={{ margin: "4px 0 0 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.35rem", color: "#1e293b" }}>
              {fromCity} → {toCity}
            </h3>
            <span style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "600", display: "block", marginTop: "4px" }}>
              {b.busName} | Booking ID: {b.bookingId}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", position: "relative", paddingLeft: "24px", margin: "20px 0 10px 0" }}>
            <div style={{
              position: "absolute",
              left: "6px",
              top: "8px",
              bottom: "8px",
              width: "2px",
              background: "#cbd5e1"
            }} />

            {stops.map((stop, index) => {
              const isBeforeBoarding = index < boardingIdx;
              const isAfterDropping = index > droppingIdx;
              const isPassengerSegment = !isBeforeBoarding && !isAfterDropping;
              
              let dotColor = "#cbd5e1";
              let titleColor = "#475569";
              let fontWeight = "500";
              let badgeText = "";

              if (index === boardingIdx) {
                dotColor = "#10b981";
                titleColor = "#047857";
                fontWeight = "800";
                badgeText = "Your Boarding Point";
              } else if (index === droppingIdx) {
                dotColor = "#cf2e2e";
                titleColor = "#cf2e2e";
                fontWeight = "800";
                badgeText = "Your Dropping Point";
              } else if (index === 0) {
                dotColor = "#6366f1";
                titleColor = "#1e1b4b";
                fontWeight = "700";
                badgeText = "Bus Starting Point";
              } else if (index === stops.length - 1) {
                dotColor = "#f59e0b";
                titleColor = "#78350f";
                fontWeight = "700";
                badgeText = "Bus Ending Point";
              } else if (isPassengerSegment) {
                titleColor = "#1e293b";
                fontWeight = "600";
              }

              const opacityValue = isPassengerSegment ? 1 : 0.5;

              return (
                <div key={index} style={{ position: "relative", marginBottom: index === stops.length - 1 ? 0 : "24px", opacity: opacityValue }}>
                  <div style={{
                    position: "absolute",
                    left: "-23px",
                    top: "4px",
                    width: "12px",
                    height: "12px",
                    borderRadius: "50%",
                    background: "#ffffff",
                    border: `3px solid ${dotColor}`,
                    boxShadow: "0 0 0 4px rgba(255,255,255,1)",
                    zIndex: 2
                  }} />

                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.9rem", fontWeight: fontWeight, color: titleColor }}>
                        {stop.name}
                      </span>
                      {badgeText && (
                        <span style={{
                          fontSize: "0.65rem",
                          fontWeight: "800",
                          textTransform: "uppercase",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          background: index === boardingIdx ? "#ecfdf5" : index === droppingIdx ? "#ffebeb" : index === 0 ? "#e0e7ff" : "#fef3c7",
                          color: index === boardingIdx ? "#047857" : index === droppingIdx ? "#cf2e2e" : index === 0 ? "#4338ca" : "#d97706"
                        }}>
                          {badgeText}
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: "8px", fontSize: "0.78rem", color: "#64748b", fontWeight: "600", marginTop: "2px" }}>
                      <span>{stop.info}</span>
                      <span>·</span>
                      <span>Timing: {stop.time}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: "28px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", gap: "8px", fontSize: "0.75rem", color: "#64748b", fontWeight: "600" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} /> Active Segment</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#cbd5e1" }} /> Off-segment Route</span>
            </div>
            <button
              type="button"
              onClick={() => setViewingRouteBooking(null)}
              style={{
                padding: "10px 24px",
                background: "#cf2e2e",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontWeight: "700",
                fontSize: "0.88rem",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                transition: "all 0.2s"
              }}
            >
              Close Route
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderMyBookingsPage = () => {
    const handleSearchBookingSubmit = (e) => {
      if (e) e.preventDefault();
      
      const freshBookings = JSON.parse(localStorage.getItem(`jt_bookings_${loggedInUser.mobile}`) || "[]");
      setMyBookings(freshBookings);

      const cleanId = searchBookingId.trim();
      const cleanEmail = searchBookingEmail.trim();

      if (!cleanId) {
        showAlert("Please enter Booking ID.");
        return;
      }
      if (!cleanEmail) {
        showAlert("Please enter Email Address.");
        return;
      }

      if (!loggedInUser || cleanEmail.toLowerCase() !== loggedInUser.email.toLowerCase()) {
        showAlert("Incorrect Email Address. Please use your logged-in email.");
        return;
      }

      const foundTicket = freshBookings.find(
        (b) => b.bookingId.trim().toLowerCase() === cleanId.toLowerCase()
      );

      if (!foundTicket) {
        showAlert("Incorrect Booking ID. Please enter the correct Booking ID.");
        return;
      }

      setSearchedBookingTicket(foundTicket);
    };

    return (
      <div className="jt-bookings-page-container">
        <div className="jt-bookings-page-header">
          <h2 className="jt-bookings-page-title">Manage Bookings</h2>
          <p className="jt-bookings-page-subtitle">
            Enter your Booking ID and logged-in Email to search and view your passenger ticket.
          </p>
        </div>

        <div className="jt-bookings-search-card" style={{
          background: "#ffffff",
          border: "1.5px solid #e2e8f0",
          borderRadius: "20px",
          padding: "30px",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.04)",
          maxWidth: "600px",
          margin: "0 auto 40px auto",
        }}>
          <form onSubmit={handleSearchBookingSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", textAlign: "left" }}>
                <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Booking ID</label>
                <input 
                  type="text" 
                  value={searchBookingId}
                  onChange={(e) => setSearchBookingId(e.target.value)}
                  placeholder="Enter Booking ID"
                  style={{
                    padding: "12px 16px",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    fontSize: "0.9rem",
                    color: "#1e293b",
                    background: "#f8fafc",
                    width: "100%",
                    boxSizing: "border-box"
                  }}
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", textAlign: "left" }}>
                <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Email Address</label>
                <input 
                  type="email" 
                  value={searchBookingEmail}
                  onChange={(e) => setSearchBookingEmail(e.target.value)}
                  placeholder="Enter Logged-in Email"
                  style={{
                    padding: "12px 16px",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    fontSize: "0.9rem",
                    color: "#1e293b",
                    background: "#f8fafc",
                    width: "100%",
                    boxSizing: "border-box"
                  }}
                />
              </div>
            </div>
            <button 
              type="submit"
              style={{
                padding: "14px 24px",
                background: "#cf2e2e",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontSize: "0.95rem",
                fontWeight: "700",
                cursor: "pointer",
                transition: "all 0.2s ease",
                boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
              }}
            >
              Search Ticket
            </button>
          </form>
        </div>

        {searchedBookingTicket ? (
          <div className="jt-bookings-grid-layout" style={{ maxWidth: "600px", margin: "0 auto" }}>
            {/* Journey Countdown Section */}
            {(() => {
              const depTimeStr = searchedBookingTicket.boardingTime || searchedBookingTicket.dep || "00:00";
              const [hoursVal, minutesVal] = depTimeStr.split(":").map(Number);
              const tripDate = new Date(searchedBookingTicket.date);
              tripDate.setHours(hoursVal, minutesVal, 0, 0);
              
              const now = new Date();
              const diffMs = tripDate.getTime() - now.getTime();
              
              let countdownStr = "08 Hours 25 Minutes"; // Fallback to user example if past
              if (diffMs > 0) {
                const totalMinutes = Math.floor(diffMs / 1000 / 60);
                const totalHours = Math.floor(totalMinutes / 60);
                const displayHours = String(totalHours).padStart(2, "0");
                const displayMinutes = String(totalMinutes % 60).padStart(2, "0");
                countdownStr = `${displayHours} Hours ${displayMinutes} Minutes`;
              }
              
              return (
                <div style={{
                  background: "linear-gradient(135deg, #fef3c7 0%, #fffbeb 100%)",
                  border: "1.5px solid #fde68a",
                  borderRadius: "20px",
                  padding: "24px",
                  marginBottom: "24px",
                  boxShadow: "0 10px 25px rgba(251, 191, 36, 0.05)",
                  textAlign: "center"
                }}>
                  <h3 style={{
                    margin: "0 0 12px 0",
                    fontFamily: "'Montserrat', sans-serif",
                    fontWeight: 800,
                    fontSize: "1.2rem",
                    color: "#b45309",
                    textTransform: "uppercase",
                    letterSpacing: "1px"
                  }}>
                    Journey Countdown
                  </h3>
                  <div style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "6px"
                  }}>
                    <span style={{ fontSize: "1rem", fontWeight: "700", color: "#d97706", display: "flex", alignItems: "center", gap: "8px" }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
                        <rect x="3" y="4" width="18" height="12" rx="2"/>
                        <circle cx="7" cy="19" r="2"/>
                        <circle cx="17" cy="19" r="2"/>
                        <path d="M6 16v1h12v-1"/>
                        <path d="M12 4v4"/>
                        <path d="M7 8h10"/>
                      </svg>
                      Your Bus Departs In
                    </span>
                    <span style={{
                      fontSize: "2rem",
                      fontWeight: "900",
                      color: "#78350f",
                      fontFamily: "'Montserrat', sans-serif",
                      letterSpacing: "-0.5px",
                      marginTop: "4px"
                    }}>
                      {countdownStr}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div style={{
              background: "#ffffff",
              border: "1.5px solid #e2e8f0",
              borderRadius: "20px",
              padding: "24px",
              marginBottom: "24px",
              boxShadow: "0 10px 25px rgba(0, 0, 0, 0.02)"
            }}>
              <h3 style={{
                margin: "0 0 16px 0",
                fontFamily: "'Montserrat', sans-serif",
                fontWeight: 800,
                fontSize: "1.2rem",
                color: "#1e293b",
                display: "flex",
                alignItems: "center",
                gap: "8px"
              }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                Download Center
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const element = document.createElement("a");
                    const file = new Blob([
                      `JAGAN TRAVELS - BUS TICKET\n\nBooking ID: ${searchedBookingTicket.bookingId}\nPassenger: ${searchedBookingTicket.passengerName}\nRoute: ${searchedBookingTicket.from} to ${searchedBookingTicket.to}\nDate: ${searchedBookingTicket.date} (${searchedBookingTicket.dep})\nSeat: ${searchedBookingTicket.seat}\nFare Paid: ₹${searchedBookingTicket.price || 1200}\nStatus: Confirmed\n\nThank you for traveling with us!`
                    ], {type: 'text/plain'});
                    element.href = URL.createObjectURL(file);
                    element.download = `Ticket_${searchedBookingTicket.bookingId}.txt`;
                    document.body.appendChild(element);
                    element.click();
                    showAlert("Ticket downloaded successfully!");
                  }}
                  style={{
                    padding: "12px",
                    background: "#f8fafc",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "10px",
                    color: "#475569",
                    fontWeight: "700",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = "#cf2e2e";
                    e.currentTarget.style.color = "#ffffff";
                    e.currentTarget.style.borderColor = "#cf2e2e";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = "#f8fafc";
                    e.currentTarget.style.color = "#475569";
                    e.currentTarget.style.borderColor = "#e2e8f0";
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Download Ticket
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const element = document.createElement("a");
                    const file = new Blob([
                      `JAGAN TRAVELS - TAX INVOICE\n\nInvoice No: INV-${Date.now().toString().slice(-6)}\nBooking ID: ${searchedBookingTicket.bookingId}\nPassenger: ${searchedBookingTicket.passengerName}\nRoute: ${searchedBookingTicket.from} to ${searchedBookingTicket.to}\nDate: ${searchedBookingTicket.date}\nTicket Price: ₹${searchedBookingTicket.price || 1200}\nGST (5%): ₹${Math.round((searchedBookingTicket.price || 1200) * 0.05)}\nTotal Amount Paid: ₹${(searchedBookingTicket.price || 1200) + Math.round((searchedBookingTicket.price || 1200) * 0.05)}\nPayment Mode: Digital Wallet/UPI\n\nThis is a computer-generated tax invoice.`
                    ], {type: 'text/plain'});
                    element.href = URL.createObjectURL(file);
                    element.download = `Invoice_${searchedBookingTicket.bookingId}.txt`;
                    document.body.appendChild(element);
                    element.click();
                    showAlert("Invoice downloaded successfully!");
                  }}
                  style={{
                    padding: "12px",
                    background: "#f8fafc",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "10px",
                    color: "#475569",
                    fontWeight: "700",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = "#cf2e2e";
                    e.currentTarget.style.color = "#ffffff";
                    e.currentTarget.style.borderColor = "#cf2e2e";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = "#f8fafc";
                    e.currentTarget.style.color = "#475569";
                    e.currentTarget.style.borderColor = "#e2e8f0";
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Download Invoice
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const element = document.createElement("a");
                    const file = new Blob([
                      `JAGAN TRAVELS - BOARDING PASS\n\nPassenger: ${searchedBookingTicket.passengerName}\nBooking ID: ${searchedBookingTicket.bookingId}\nSeat No: ${searchedBookingTicket.seat}\nBus Service: ${searchedBookingTicket.busName}\nFrom: ${searchedBookingTicket.from} (${searchedBookingTicket.boardingTime || searchedBookingTicket.dep})\nTo: ${searchedBookingTicket.to} (${searchedBookingTicket.droppingTime || searchedBookingTicket.arr})\nJourney Date: ${searchedBookingTicket.date}\nBoarding Point: Main Terminal, ${searchedBookingTicket.from}\n\nPlease show this boarding pass at the gate.`
                    ], {type: 'text/plain'});
                    element.href = URL.createObjectURL(file);
                    element.download = `BoardingPass_${searchedBookingTicket.bookingId}.txt`;
                    document.body.appendChild(element);
                    element.click();
                    showAlert("Boarding pass downloaded successfully!");
                  }}
                  style={{
                    padding: "12px",
                    background: "#f8fafc",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "10px",
                    color: "#475569",
                    fontWeight: "700",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = "#cf2e2e";
                    e.currentTarget.style.color = "#ffffff";
                    e.currentTarget.style.borderColor = "#cf2e2e";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = "#f8fafc";
                    e.currentTarget.style.color = "#475569";
                    e.currentTarget.style.borderColor = "#e2e8f0";
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Download Boarding Pass
                </button>
              </div>
            </div>

            <div 
              className="jt-booking-full-card clickable"
              onClick={() => setSelectedBookingForDetail(searchedBookingTicket)}
              style={{ width: "100%", boxSizing: "border-box" }}
            >
              <div className="jt-bf-header">
                <span className="jt-bf-ticket-id" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/></svg>
                  Booking ID: {searchedBookingTicket.bookingId}
                </span>
                <span className="jt-bf-status-tag" style={searchedBookingTicket.status === 'AdminCancelled' ? {background: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5'} : {}}>
                  {searchedBookingTicket.status === 'AdminCancelled' ? 'Operator Cancelled' : 'Confirmed'}
                </span>
              </div>
              
              <div className="jt-bf-route-row">
                <div className="jt-bf-point">
                  <span className="jt-bf-city">{searchedBookingTicket.from}</span>
                  <span className="jt-bf-time">{searchedBookingTicket.boardingTime || searchedBookingTicket.dep}</span>
                </div>
                <div className="jt-bf-arrow-connector">
                  <div className="jt-bf-line" />
                  <span className="jt-bf-bus-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
                      <rect x="3" y="4" width="18" height="12" rx="2"/>
                      <circle cx="7" cy="19" r="2"/>
                      <circle cx="17" cy="19" r="2"/>
                      <path d="M6 16v1h12v-1"/>
                      <path d="M12 4v4"/>
                      <path d="M7 8h10"/>
                    </svg>
                  </span>
                </div>
                <div className="jt-bf-point">
                  <span className="jt-bf-city">{searchedBookingTicket.to}</span>
                  <span className="jt-bf-time">{searchedBookingTicket.droppingTime || searchedBookingTicket.arr}</span>
                </div>
              </div>

              <div className="jt-bf-details-grid">
                <div className="jt-bf-detail-item">
                  <span className="jt-bf-label">Journey Date</span>
                  <span className="jt-bf-val">{searchedBookingTicket.date}</span>
                </div>
                <div className="jt-bf-detail-item">
                  <span className="jt-bf-label">Bus Service</span>
                  <span className="jt-bf-val">{searchedBookingTicket.busName}</span>
                </div>
                <div className="jt-bf-detail-item">
                  <span className="jt-bf-label">Seat Details</span>
                  <span className="jt-bf-val">Seat {searchedBookingTicket.seat}</span>
                </div>
                <div className="jt-bf-detail-item">
                  <span className="jt-bf-label">Passenger Name</span>
                  <span className="jt-bf-val">{searchedBookingTicket.passengerName}</span>
                </div>
              </div>

              {(() => {
                const depDateTime = getDepartureDateTime(searchedBookingTicket.date, searchedBookingTicket.dep);
                const now = new Date();
                const diffHours = (depDateTime - now) / (1000 * 60 * 60);

                if (diffHours <= 2) {
                  const assignmentsData = JSON.parse(localStorage.getItem("jt_driver_assignments") || "[]");
                  const driversData = JSON.parse(localStorage.getItem("jt_drivers") || "[]");
                  const activeAssignment = assignmentsData.find(
                    asg => (asg.busName === searchedBookingTicket.busName || Number(asg.busId) === Number(searchedBookingTicket.busId)) && isSameDate(asg.date, searchedBookingTicket.date)
                  );

                  if (activeAssignment) {
                    const driver = driversData.find(drv => drv.id === activeAssignment.driverId) || {
                      name: activeAssignment.driverName,
                      experience: "5",
                      status: "On Duty",
                      phone: "9876543210"
                    };

                    const statusColors = {
                      "Available": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
                      "On Duty": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
                      "Leave": { bg: "#fef2f2", text: "#b91c1c", border: "#fca5a5" }
                    };

                    const statusStyle = statusColors[driver.status] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };

                    return (
                      <div style={{
                        background: "#f8fafc",
                        border: "1px solid #cbd5e1",
                        borderRadius: "10px",
                        padding: "12px 16px",
                        margin: "12px 0",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px"
                      }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          <span style={{ fontSize: "0.8rem", fontWeight: "800", color: "#1e293b" }}>Assigned Driver Details</span>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px", fontSize: "0.78rem", color: "#475569", fontWeight: "600" }}>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span>Name:</span>
                            <strong style={{ color: "#1e293b" }}>{driver.name}</strong>
                          </div>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span>Experience:</span>
                            <strong style={{ color: "#1e293b" }}>{driver.experience} Years</strong>
                          </div>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span>Status:</span>
                            <span style={{
                              backgroundColor: statusStyle.bg,
                              color: statusStyle.text,
                              border: `1px solid ${statusStyle.border}`,
                              padding: "1px 6px",
                              borderRadius: "10px",
                              fontSize: "0.7rem",
                              fontWeight: "700"
                            }}>{driver.status}</span>
                          </div>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span>Contact:</span>
                            <strong style={{ color: "#1e293b" }}>{driver.phone || "N/A"}</strong>
                          </div>
                        </div>
                      </div>
                    );
                  }
                }
                return null;
              })()}

              {searchedBookingTicket.status === "AdminCancelled" ? (
                <div className="jt-bf-footer" style={{ width: "100%", display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                  <div style={{ background: "#fee2e2", padding: "10px", borderRadius: "8px", color: "#991b1b", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #fca5a5" }}>
                    This trip was cancelled by the operator. Reason: {searchedBookingTicket.adminCancelReason}
                  </div>
                  <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                    <button 
                      type="button" 
                      style={{ padding: "10px 18px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "10px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}
                      onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(searchedBookingTicket, "reschedule"); setSearchedBookingTicket(null); }}
                    >
                      Reschedule
                    </button>
                    <button 
                      type="button" 
                      style={{ padding: "10px 18px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}
                      onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(searchedBookingTicket, "refund"); setSearchedBookingTicket(null); }}
                    >
                      Claim Full Refund
                    </button>
                  </div>
                </div>
              ) : (
                <div className="jt-bf-footer" style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button 
                  type="button" 
                  style={{
                    padding: "10px 18px",
                    background: "#f1f5f9",
                    color: "#475569",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    cursor: "pointer",
                    transition: "all 0.2s ease",
                    boxSizing: "border-box"
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewingRouteBooking(searchedBookingTicket);
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = "#e2e8f0";
                    e.currentTarget.style.borderColor = "#cf2e2e";
                    e.currentTarget.style.color = "#cf2e2e";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = "#f1f5f9";
                    e.currentTarget.style.borderColor = "#cbd5e1";
                    e.currentTarget.style.color = "#475569";
                  }}
                >
                  View Route
                </button>
                <button 
                  type="button" 
                  className="jt-bf-pass-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedBookingForDetail(searchedBookingTicket);
                  }}
                >
                  View Boarding Pass
                </button>
              </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const renderAllBookingsPage = () => {
    try {
      const todayDateStr = normalizeDateStr(new Date().toISOString().split("T")[0]);
      let bookingsList = Array.isArray(myBookings) ? myBookings.filter(b => b) : [];
      if (loggedInUser) {
        const userId = loggedInUser.id || loggedInUser.userId;
        const userMobile = loggedInUser.mobile || loggedInUser.phone;
        bookingsList = bookingsList.filter(b => 
          (userId && Number(b.userId) === Number(userId)) || 
          (userMobile && (b.passengerMobile === userMobile || b.mobile === userMobile)) ||
          (loggedInUser.mobile && (b.passengerMobile === loggedInUser.mobile || b.mobile === loggedInUser.mobile))
        );
      }
      
      const isSleeperSeat = (b) => {
        if (!b) return false;
        if (b.busName && typeof b.busName === "string" && b.busName.toLowerCase().includes("sleeper")) return true;
        if (b.seat && typeof b.seat === "string" && (b.seat.toLowerCase().includes("upper") || b.seat.toLowerCase().includes("lower") || b.seat.startsWith("U") || b.seat.startsWith("L"))) return true;
        if (b.originalSeatName && typeof b.originalSeatName === "string" && (b.originalSeatName.startsWith("U-") || b.originalSeatName.startsWith("L-"))) return true;
        return false;
      };

      const totalCount = bookingsList.length;
      const todayTrips = bookingsList.filter(b => isSameDate(b.date, todayDateStr));
      const todayTripsCount = todayTrips.length;
      
      // Dynamic Primary Route Calculation
      const routeCounts = {};
      bookingsList.forEach(b => {
        if (b && b.from && b.to && typeof b.from === "string" && typeof b.to === "string") {
          const r = `${b.from.toUpperCase().slice(0,3)}➔${b.to.toUpperCase().slice(0,3)}`;
          routeCounts[r] = (routeCounts[r] || 0) + 1;
        }
      });
      let primaryRoute = "N/A";
      let maxCount = 0;
      Object.keys(routeCounts).forEach(r => {
        if (routeCounts[r] > maxCount) {
          maxCount = routeCounts[r];
          primaryRoute = r;
        }
      });
      if (primaryRoute === "N/A" && bookingsList.length > 0) {
        const first = bookingsList[0];
        if (first && first.from && first.to && typeof first.from === "string" && typeof first.to === "string") {
          primaryRoute = `${first.from.toUpperCase().slice(0,3)}➔${first.to.toUpperCase().slice(0,3)}`;
        }
      }

      // Dynamic Bus Types Calculation
      let hasAC = false;
      let hasNonAC = false;
      bookingsList.forEach(b => {
        if (b && b.busName && typeof b.busName === "string") {
          const name = b.busName.toLowerCase();
          if (name.includes("ac") && !name.includes("non-ac")) {
            hasAC = true;
          } else if (name.includes("non-ac")) {
            hasNonAC = true;
          } else {
            hasAC = true; 
          }
        }
      });
      let busTypesLabel = "AC + Non-AC";
      if (hasAC && !hasNonAC) busTypesLabel = "AC Bus";
      else if (!hasAC && hasNonAC) busTypesLabel = "Non-AC Bus";

      // Filtering logic
      let filteredList = [...bookingsList];
      if (bookingsFilter === "today") {
        filteredList = filteredList.filter(b => isSameDate(b.date, todayDateStr));
      } else if (bookingsFilter === "seater") {
        filteredList = filteredList.filter(b => !isSleeperSeat(b));
      } else if (bookingsFilter === "sleeper") {
        filteredList = filteredList.filter(b => isSleeperSeat(b));
      }

      // Categorized list grouping
      const todayGroup = [];
      const upcomingGroup = [];
      const pastGroup = [];

      filteredList.forEach(b => {
        const bDateStr = normalizeDateStr(b.date);
        if (b.status === "AdminCancelled" || b.status === "TRIP_CANCELLED") {
          return; // Do not display in upcoming/today active trips
        }
        if (bDateStr === todayDateStr) {
          todayGroup.push(b);
        } else if (bDateStr > todayDateStr) {
          upcomingGroup.push(b);
        } else {
          pastGroup.push(b);
        }
      });

      const formatToGroupDate = (dateStr) => {
        if (!dateStr) return "";
        const normalized = normalizeDateStr(dateStr);
        const parts = normalized.split("-");
        if (parts.length === 3) {
          const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
          const d = parseInt(parts[2], 10);
          const m = months[parseInt(parts[1], 10) - 1];
          const y = parts[0];
          return `${d} ${m} ${y}`;
        }
        return dateStr;
      };

      const renderTripCard = (b) => {
        if (!b) return null;
        const isOperatorCancelled = b.status === "AdminCancelled" || b.status === "TRIP_CANCELLED";
        const simplifiedService = (b.busName && typeof b.busName === "string") ? b.busName.replace("Jagan ", "") : "Premium Service";
        const seatTypeLabel = isSleeperSeat(b) ? "Sleeper" : "Seater";

        return (
          <div 
            key={b.bookingId} 
            style={{
              background: "#ffffff",
              border: "1.5px solid #e2e8f0",
              borderRadius: "16px",
              padding: "24px",
              marginBottom: "20px",
              boxShadow: "0 4px 15px rgba(0, 0, 0, 0.03)",
              position: "relative",
              borderLeft: `5px solid ${isOperatorCancelled ? "#ef4444" : "#cf2e2e"}`
            }}
          >
            {/* Card Top: ID and Status */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#64748b", fontFamily: "'Montserrat', sans-serif" }}>
                {b.bookingId}
              </span>
              <span style={{
                fontSize: "0.8rem",
                fontWeight: "700",
                padding: "4px 12px",
                borderRadius: "20px",
                background: isOperatorCancelled ? "#fee2e2" : "#d1fae5",
                color: isOperatorCancelled ? "#b91c1c" : "#065f46",
                border: `1px solid ${isOperatorCancelled ? "#fca5a5" : "#a7f3d0"}`,
                display: "flex",
                alignItems: "center",
                gap: "4px"
              }}>
                {isOperatorCancelled ? (
                  <>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    Cancelled
                  </>
                ) : (
                  <>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    Confirmed
                  </>
                )}
              </span>
            </div>

            {/* Card Middle: Route */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px", gap: "12px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: "1" }}>
                <span style={{ fontSize: "1.2rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>
                  {b.from}
                </span>
                <span style={{ fontSize: "0.85rem", color: "#64748b" }}>
                  {b.boardingTime || b.dep} depart
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", flex: "2", position: "relative" }}>
                <div style={{ height: "2px", background: "#cbd5e1", flex: "1" }}></div>
                <span style={{
                  fontSize: "0.75rem",
                  color: "#64748b",
                  fontWeight: "700",
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  padding: "4px 10px",
                  borderRadius: "12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="4" width="18" height="12" rx="2"></rect><circle cx="7" cy="19" r="2"></circle><circle cx="17" cy="19" r="2"></circle><path d="M6 16v1h12v-1"></path></svg>
                  {b.duration || "6h 45m"}
                </span>
                <div style={{ height: "2px", background: "#cbd5e1", flex: "1" }}></div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: "1", textAlign: "right" }}>
                <span style={{ fontSize: "1.2rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>
                  {b.to}
                </span>
                <span style={{ fontSize: "0.85rem", color: "#64748b" }}>
                  {b.droppingTime || b.arr} arrive
                </span>
              </div>
            </div>

            {/* Card Grid Details */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: "12px",
              background: "#f8fafc",
              padding: "16px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              marginBottom: "20px"
            }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#94a3b8", textTransform: "uppercase" }}>Date</span>
                <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#334155" }}>{b.date}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#94a3b8", textTransform: "uppercase" }}>Seat</span>
                <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#334155" }}>{b.seat} · {seatTypeLabel}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#94a3b8", textTransform: "uppercase" }}>Service</span>
                <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#334155" }}>{simplifiedService}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#94a3b8", textTransform: "uppercase" }}>Passenger</span>
                <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#334155" }}>{b.passengerName}</span>
              </div>
            </div>

            {/* Card Footer Actions */}
            {isOperatorCancelled ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                <div style={{ background: "#fee2e2", padding: "12px", borderRadius: "8px", color: "#991b1b", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #fca5a5" }}>
                  This trip was cancelled by the operator. Reason: {b.adminCancelReason || "Operational adjustments"}
                </div>
                <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                  <button 
                    type="button" 
                    style={{ padding: "10px 20px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer", transition: "all 0.2s" }}
                    onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(b, "reschedule"); }}
                  >
                    Reschedule
                  </button>
                  <button 
                    type="button" 
                    style={{ padding: "10px 20px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer", transition: "all 0.2s" }}
                    onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(b, "refund"); }}
                  >
                    Claim Full Refund
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "16px" }}>
                <div style={{ display: "flex", gap: "12px" }}>
                  <button 
                    type="button" 
                    style={{
                      padding: "8px 16px",
                      background: "#ffffff",
                      color: "#475569",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBookingForDetail(b);
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.borderColor = "#cf2e2e"; e.currentTarget.style.color = "#cf2e2e"; }}
                    onMouseOut={(e) => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#475569"; }}
                  >
                    Boarding pass
                  </button>
                  <button 
                    type="button" 
                    style={{
                      padding: "8px 16px",
                      background: "#ffffff",
                      color: "#475569",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewingRouteBooking(b);
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.borderColor = "#cf2e2e"; e.currentTarget.style.color = "#cf2e2e"; }}
                    onMouseOut={(e) => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#475569"; }}
                  >
                    Route
                  </button>
                  <button
                    type="button"
                    style={{
                      padding: "8px 16px",
                      background: "#eef2ff",
                      color: "#4f5db3",
                      border: "1.5px solid #c7d2fe",
                      borderRadius: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      generateTicketPdf(b, loggedInUser);
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.background = "#4f5db3"; e.currentTarget.style.color = "#ffffff"; e.currentTarget.style.borderColor = "#4f5db3"; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = "#eef2ff"; e.currentTarget.style.color = "#4f5db3"; e.currentTarget.style.borderColor = "#c7d2fe"; }}
                  >
                    Download PDF
                  </button>
                </div>
                <button 
                  type="button" 
                  style={{
                    padding: "8px 16px",
                    background: "#fee2e2",
                    color: "#ef4444",
                    border: "1.5px solid #fca5a5",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    cursor: "pointer",
                    transition: "all 0.2s"
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCancelBooking(b.bookingId);
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.background = "#ef4444"; e.currentTarget.style.color = "#ffffff"; e.currentTarget.style.borderColor = "#ef4444"; }}
                  onMouseOut={(e) => { e.currentTarget.style.background = "#fee2e2"; e.currentTarget.style.color = "#ef4444"; e.currentTarget.style.borderColor = "#fca5a5"; }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        );
      };

      return (
        <div className="jt-bookings-page-container" style={{ padding: "0 0 40px 0" }}>
          
          {/* Banner with Metrics */}
          <div style={{
            background: "#cf2e2e",
            padding: "24px 28px",
            borderRadius: "16px",
            color: "#ffffff",
            marginBottom: "24px",
            boxShadow: "0 10px 30px rgba(207, 46, 46, 0.15)"
          }}>
            <span style={{ fontSize: "0.75rem", fontWeight: "600", letterSpacing: "1.5px", textTransform: "uppercase", opacity: "0.85" }}>
              MY BOOKINGS
            </span>
            <h2 style={{ fontSize: "1.85rem", fontWeight: "700", margin: "6px 0 20px 0", fontFamily: "'Montserrat', sans-serif", color: "#ffffff" }}>
              {loggedInUser?.fullName || "Passenger"}'s trips
            </h2>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "14px" }}>
              <div style={{ background: "rgba(255, 255, 255, 0.12)", border: "1px solid rgba(255, 255, 255, 0.15)", backdropFilter: "blur(10px)", padding: "14px 18px", borderRadius: "12px", textAlign: "left" }}>
                <span style={{ fontSize: "1.85rem", fontWeight: "700", display: "block", fontFamily: "'Montserrat', sans-serif" }}>{totalCount}</span>
                <span style={{ fontSize: "0.8rem", opacity: "0.8", fontWeight: "600" }}>Total bookings</span>
              </div>
              <div style={{ background: "rgba(255, 255, 255, 0.12)", border: "1px solid rgba(255, 255, 255, 0.15)", backdropFilter: "blur(10px)", padding: "14px 18px", borderRadius: "12px", textAlign: "left" }}>
                <span style={{ fontSize: "1.85rem", fontWeight: "700", display: "block", fontFamily: "'Montserrat', sans-serif" }}>{todayTripsCount}</span>
                <span style={{ fontSize: "0.8rem", opacity: "0.8", fontWeight: "600" }}>Today's trips</span>
              </div>
              <div style={{ background: "rgba(255, 255, 255, 0.12)", border: "1px solid rgba(255, 255, 255, 0.15)", backdropFilter: "blur(10px)", padding: "16px 20px", borderRadius: "12px", textAlign: "left" }}>
                <span style={{ fontSize: "1.6rem", fontWeight: "800", display: "block", height: "38px", lineHeight: "38px", fontFamily: "'Montserrat', sans-serif" }}>{primaryRoute}</span>
                <span style={{ fontSize: "0.8rem", opacity: "0.75", fontWeight: "600" }}>Primary route</span>
              </div>
              <div style={{ background: "rgba(255, 255, 255, 0.12)", border: "1px solid rgba(255, 255, 255, 0.15)", backdropFilter: "blur(10px)", padding: "16px 20px", borderRadius: "12px", textAlign: "left" }}>
                <span style={{ fontSize: "1.4rem", fontWeight: "800", display: "block", height: "38px", lineHeight: "38px", fontFamily: "'Montserrat', sans-serif" }}>{busTypesLabel}</span>
                <span style={{ fontSize: "0.8rem", opacity: "0.75", fontWeight: "600" }}>Bus types</span>
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div style={{ display: "flex", gap: "12px", marginBottom: "24px", flexWrap: "wrap" }}>
            <button 
              type="button" 
              style={{
                padding: "10px 20px",
                borderRadius: "30px",
                fontSize: "0.9rem",
                fontWeight: "700",
                cursor: "pointer",
                border: "1.5px solid #e2e8f0",
                background: bookingsFilter === "all" ? "#cf2e2e" : "#ffffff",
                color: bookingsFilter === "all" ? "#ffffff" : "#475569",
                borderColor: bookingsFilter === "all" ? "#cf2e2e" : "#cbd5e1",
                transition: "all 0.2s"
              }}
              onClick={() => setBookingsFilter("all")}
            >
              All ({totalCount})
            </button>
            <button 
              type="button" 
              style={{
                padding: "10px 20px",
                borderRadius: "30px",
                fontSize: "0.9rem",
                fontWeight: "700",
                cursor: "pointer",
                border: "1.5px solid #e2e8f0",
                background: bookingsFilter === "today" ? "#cf2e2e" : "#ffffff",
                color: bookingsFilter === "today" ? "#ffffff" : "#475569",
                borderColor: bookingsFilter === "today" ? "#cf2e2e" : "#cbd5e1",
                transition: "all 0.2s"
              }}
              onClick={() => setBookingsFilter("today")}
            >
              Today
            </button>
            <button 
              type="button" 
              style={{
                padding: "10px 20px",
                borderRadius: "30px",
                fontSize: "0.9rem",
                fontWeight: "700",
                cursor: "pointer",
                border: "1.5px solid #e2e8f0",
                background: bookingsFilter === "seater" ? "#cf2e2e" : "#ffffff",
                color: bookingsFilter === "seater" ? "#ffffff" : "#475569",
                borderColor: bookingsFilter === "seater" ? "#cf2e2e" : "#cbd5e1",
                transition: "all 0.2s"
              }}
              onClick={() => setBookingsFilter("seater")}
            >
              Seater
            </button>
            <button 
              type="button" 
              style={{
                padding: "10px 20px",
                borderRadius: "30px",
                fontSize: "0.9rem",
                fontWeight: "700",
                cursor: "pointer",
                border: "1.5px solid #e2e8f0",
                background: bookingsFilter === "sleeper" ? "#cf2e2e" : "#ffffff",
                color: bookingsFilter === "sleeper" ? "#ffffff" : "#475569",
                borderColor: bookingsFilter === "sleeper" ? "#cf2e2e" : "#cbd5e1",
                transition: "all 0.2s"
              }}
              onClick={() => setBookingsFilter("sleeper")}
            >
              Sleeper
            </button>
          </div>

          {/* Grouped Bookings Content */}
          {filteredList.length > 0 ? (
            <div>
              {todayGroup.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <h3 style={{
                    fontSize: "0.85rem",
                    fontWeight: "800",
                    color: "#94a3b8",
                    letterSpacing: "1px",
                    textTransform: "uppercase",
                    marginBottom: "16px",
                    fontFamily: "'Montserrat', sans-serif"
                  }}>
                    TODAY · {formatToGroupDate(todayDateStr)}
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(460px, 1fr))", gap: "16px" }}>
                    {todayGroup.map(renderTripCard)}
                  </div>
                </div>
              )}

              {upcomingGroup.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <h3 style={{
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    color: "#94a3b8",
                    letterSpacing: "1px",
                    textTransform: "uppercase",
                    marginBottom: "16px",
                    fontFamily: "'Montserrat', sans-serif"
                  }}>
                    UPCOMING TRIPS
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(460px, 1fr))", gap: "16px" }}>
                    {upcomingGroup.map(renderTripCard)}
                  </div>
                </div>
              )}

              {pastGroup.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <h3 style={{
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    color: "#94a3b8",
                    letterSpacing: "1px",
                    textTransform: "uppercase",
                    marginBottom: "16px",
                    fontFamily: "'Montserrat', sans-serif"
                  }}>
                    PAST TRIPS
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(460px, 1fr))", gap: "16px" }}>
                    {pastGroup.map(renderTripCard)}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{
              background: "#ffffff",
              border: "1.5px solid #e2e8f0",
              borderRadius: "16px",
              padding: "40px 20px",
              textAlign: "center",
              boxShadow: "0 4px 15px rgba(0, 0, 0, 0.02)"
            }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2">
                  <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
                </svg>
              </div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: "800", color: "#1e293b", marginBottom: "8px", fontFamily: "'Montserrat', sans-serif" }}>
                No bookings match this filter
              </h3>
              <p style={{ color: "#64748b", fontSize: "0.9rem", marginBottom: "20px" }}>
                You don't have any bookings matching the current filter criteria.
              </p>
              <button 
                type="button" 
                style={{
                  padding: "10px 20px",
                  background: "#cf2e2e",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  fontSize: "0.9rem",
                  fontWeight: "700",
                  cursor: "pointer"
                }}
                onClick={() => {
                  setBookingsFilter("all");
                  setShowAllBookingsPage(false);
                  setSearched(false);
                }}
              >
                Search Buses Now
              </button>
            </div>
          )}
        </div>
      );
    } catch (err) {
      console.error("Error in renderAllBookingsPage:", err);
      return (
        <div style={{ padding: "30px", color: "#991b1b", background: "#fee2e2", borderRadius: "16px", border: "1.5px solid #fca5a5", margin: "20px" }}>
          <h3 style={{ margin: "0 0 10px 0" }}>Failed to render Bookings Page</h3>
          <p style={{ fontWeight: "bold" }}>{err.message}</p>
          <pre style={{ fontSize: "0.85rem", overflowX: "auto", background: "rgba(0,0,0,0.05)", padding: "12px", borderRadius: "8px" }}>{err.stack}</pre>
        </div>
      );
    }
  };

  const renderProfileMemoriesTab = () => {
    const memories = JSON.parse(localStorage.getItem("jt_travel_memories") || "[]");
   const currentUserId =
    loggedInUser?.mobile ||
    loggedInUser?.phone ||
    loggedInUser?.email ||
    loggedInUser?.username;

const userMemories = memories.filter(
    m => String(m.userId).trim() === String(currentUserId).trim()
);

    // Compute unique cities
    const citiesSet = new Set();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const completedTrips = myBookings.filter(b => {
      const tripDate = parseBookingDate(b.date);
      tripDate.setHours(0, 0, 0, 0);
      return tripDate < today;
    });

    completedTrips.forEach(b => {
      if (b.to) citiesSet.add(b.to);
    });
    userMemories.forEach(m => {
      if (Array.isArray(m.placesVisited)) {
        m.placesVisited.forEach(p => citiesSet.add(p));
      }
    });
    const citiesCount = citiesSet.size;
    const totalDistance = completedTrips.length * 380;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "30px", width: "100%" }}>
        <div>
          <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: "0 0 8px 0", color: "#1e293b", fontSize: "1.8rem", display: "inline-flex", alignItems: "center", gap: "10px" }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            My Travel Memories
          </h2>
          <p style={{ margin: 0, fontSize: "0.9rem", color: "#64748b" }}>
            Review your personalized travel diary, trip statistics, and journey timeline.
          </p>
        </div>

        {/* Travel Statistics Cards */}
        <div>
          <h3 style={{ fontSize: "1.05rem", fontWeight: "800", color: "#475569", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.5px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><circle cx="12" cy="12" r="10"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/><path d="M2 12h20"/></svg>
            Travel Statistics
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "16px" }}>
            <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", padding: "20px", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
              <span style={{ fontSize: "2.2rem", fontWeight: "900", color: "#cf2e2e", display: "block" }}>{completedTrips.length}</span>
              <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Trips Completed</span>
            </div>
            <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", padding: "20px", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
              <span style={{ fontSize: "2.2rem", fontWeight: "900", color: "#cf2e2e", display: "block" }}>{userMemories.length}</span>
              <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Memories Created</span>
            </div>
            <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", padding: "20px", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
              <span style={{ fontSize: "2.2rem", fontWeight: "900", color: "#cf2e2e", display: "block" }}>{citiesCount}</span>
              <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Cities Visited</span>
            </div>
            <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", padding: "20px", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
              <span style={{ fontSize: "1.8rem", fontWeight: "900", color: "#cf2e2e", display: "block", height: "42px", lineHeight: "42px" }}>{totalDistance.toLocaleString()} km</span>
              <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Distance Travelled</span>
            </div>
          </div>
        </div>

        {/* Timeline and Memories List Column Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "30px", alignItems: "start" }}>
          
          {/* Left Column: Timeline */}
          <div style={{ background: "#ffffff", border: "1.5px solid #e2e8f0", borderRadius: "20px", padding: "24px", boxShadow: "0 4px 12px rgba(0,0,0,0.01)" }}>
            <h3 style={{ fontSize: "1.05rem", fontWeight: "800", color: "#475569", marginBottom: "20px", textTransform: "uppercase", letterSpacing: "0.5px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              Travel Timeline
            </h3>

            {completedTrips.length > 0 ? (
              <div style={{ position: "relative", borderLeft: "2px solid #e2e8f0", marginLeft: "12px", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "24px" }}>
                {completedTrips.map((b, idx) => {
                  const hasMemory = userMemories.some(m => m.bookingId === b.bookingId);
                  const tripDate = parseBookingDate(b.date);
                  const year = tripDate.getFullYear();
                  
                  // Show year tag if it's the first trip or year changed
                  const prevTrip = completedTrips[idx - 1];
                  const showYear = !prevTrip || parseBookingDate(prevTrip.date).getFullYear() !== year;

                  return (
                    <div key={b.bookingId} style={{ position: "relative", textAlign: "left" }}>
                      {/* Circle indicator on timeline line */}
                      <div style={{
                        position: "absolute",
                        left: "-31px",
                        top: "4px",
                        width: "20px",
                        height: "20px",
                        borderRadius: "50%",
                        background: hasMemory ? "#cf2e2e" : "#cbd5e1",
                        border: "4px solid #ffffff",
                        boxShadow: "0 2px 5px rgba(0,0,0,0.15)"
                      }}></div>

                      {showYear && (
                        <div style={{ fontSize: "1rem", fontWeight: "900", color: "#0f172a", marginBottom: "8px" }}>
                          {year}
                        </div>
                      )}
                      <div 
                        onClick={() => {
                            console.log("Trip Object:", b);
                            console.log("bookingId:", b.bookingId);
                            console.log("id:", b.id);

                            navigate(`/travel-memory/${b.bookingId}`);
                        }}
                        style={{
                          cursor: "pointer",
                          padding: "12px",
                          borderRadius: "10px",
                          background: hasMemory ? "#fff5f5" : "#f8fafc",
                          border: `1px solid ${hasMemory ? "#fca5a5" : "#e2e8f0"}`,
                          transition: "transform 0.2s"
                        }}
                        onMouseOver={(e) => (e.currentTarget.style.transform = "translateX(4px)")}
                        onMouseOut={(e) => (e.currentTarget.style.transform = "translateX(0px)")}
                      >
                        <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b", display: "block" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                            {b.to}
                          </span>
                        </span>
                        <span style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: "600", display: "block", marginTop: "2px" }}>
                          {b.date} &middot; {b.from} to {b.to}
                        </span>
                        {hasMemory && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.7rem", color: "#cf2e2e", background: "#fee2e2", padding: "2px 8px", borderRadius: "10px", fontWeight: "800", marginTop: "6px" }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                            Memory Logged
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "20px 0", color: "#64748b" }}>
                No travel timeline details available.
              </div>
            )}
          </div>

          {/* Right Column: Memories List */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <h3 style={{ fontSize: "1.05rem", fontWeight: "800", color: "#475569", textTransform: "uppercase", letterSpacing: "0.5px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              Created Stories
            </h3>
            
            {userMemories.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px" }}>
                {userMemories.map((m) => (
                  <div 
                    key={m.memoryId}
                    style={{
                      background: "#ffffff",
                      border: "1.5px solid #e2e8f0",
                      borderRadius: "16px",
                      padding: "20px",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.01)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                      textAlign: "left"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "800", color: "#1e293b" }}>
                          {m.route}
                        </h4>
                        <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "700" }}>{m.journeyDate}</span>
                      </div>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", background: "#f1f5f9", padding: "4px 10px", borderRadius: "12px", color: "#475569", fontWeight: "700" }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                        {m.uploadedImages?.length || 0} Photos
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: "1.6", fontStyle: "italic", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                      "{m.experienceText}"
                    </p>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" }}>
                      <span style={{ fontSize: "0.78rem", color: "#94a3b8", fontWeight: "600" }}>
                        Places: {m.placesVisited?.length || 0}
                      </span>
                      <button
  onClick={() => {
    console.log("Memory Object:", m);
    console.log("Memory bookingId:", m.bookingId);
    
    let validBookingId = m.bookingId;
    if (!validBookingId) {
      const relatedBooking = myBookings.find(b => String(b.id) === String(m.id) || String(b.bookingId) === String(m.id));
      if (relatedBooking) validBookingId = relatedBooking.bookingId;
    }

    console.log("Navigating to:", `/travel-memory/${validBookingId}`);
    navigate(`/travel-memory/${validBookingId}`);
  }}
>
  Open Memory
</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #e2e8f0",
                borderRadius: "20px",
                padding: "40px",
                textAlign: "center",
                color: "#64748b"
              }}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginBottom: "12px" }}>
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                </svg>
                <h4 style={{ margin: "0 0 8px 0", color: "#475569", fontWeight: "700" }}>No travel memories yet</h4>
                <p style={{ margin: 0, fontSize: "0.85rem" }}>
                  Write about your completed journeys to build your personal memory logbook!
                </p>
              </div>
            )}
          </div>

        </div>

      </div>
    );
  };

  const renderProfilePage = () => {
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

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcomingTrips = myBookings.filter(b => {
      const tripDate = parseBookingDate(b.date);
      tripDate.setHours(0, 0, 0, 0);
      return tripDate >= today;
    });

    const completedTrips = myBookings.filter(b => {
      const tripDate = parseBookingDate(b.date);
      tripDate.setHours(0, 0, 0, 0);
      return tripDate < today;
    });

    return (
      <div className="jt-profile-page-container" style={{
        display: "flex",
        background: "#ffffff",
        borderRadius: "24px",
        border: "1.5px solid #e2e8f0",
        minHeight: "750px",
        boxShadow: "0 15px 40px rgba(0, 0, 0, 0.05)",
        overflow: "hidden",
        width: "100%"
      }}>
        <div className="jt-profile-sidebar" style={{
          width: "90px",
          background: "#f8fafc",
          borderRight: "1.5px solid #e2e8f0",
          padding: "30px 10px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "20px"
        }}>
          <div style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            background: "#ffffff",
            border: "1.5px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 10px rgba(0,0,0,0.04)"
          }}>
            <div style={{
              width: "42px",
              height: "42px",
              borderRadius: "50%",
              background: loggedInUser?.profilePic ? "transparent" : "linear-gradient(135deg, #cf2e2e 0%, #ff6b6b 100%)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: "800",
              fontSize: "1.1rem",
              overflow: "hidden"
            }}>
              {loggedInUser?.profilePic ? (
                <img src={loggedInUser.profilePic} alt="Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                loggedInUser?.fullName ? loggedInUser.fullName.charAt(0).toUpperCase() : "U"
              )}
            </div>
          </div>

          <button 
            type="button"
            onClick={() => setProfileSidebarTab("profile")}
            title="My Profile"
            style={{
              width: "72px",
              padding: "10px 6px",
              border: "none",
              borderRadius: "14px",
              cursor: "pointer",
              background: profileSidebarTab === "profile" ? "#ffebeb" : "transparent",
              color: profileSidebarTab === "profile" ? "#cf2e2e" : "#475569",
              transition: "0.2s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px"
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>Profile</span>
          </button>

          <button 
            type="button"
            onClick={() => setProfileSidebarTab("trips")}
            title="My Trips"
            style={{
              width: "72px",
              padding: "10px 6px",
              border: "none",
              borderRadius: "14px",
              cursor: "pointer",
              background: profileSidebarTab === "trips" ? "#ffebeb" : "transparent",
              color: profileSidebarTab === "trips" ? "#cf2e2e" : "#475569",
              transition: "0.2s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px"
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/>
            </svg>
            <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>My Trips</span>
          </button>

          <button 
            type="button"
            onClick={() => setProfileSidebarTab("rewards")}
            title="My Rewards"
            style={{
              width: "72px",
              padding: "10px 6px",
              border: "none",
              borderRadius: "14px",
              cursor: "pointer",
              background: profileSidebarTab === "rewards" ? "#ffebeb" : "transparent",
              color: profileSidebarTab === "rewards" ? "#cf2e2e" : "#475569",
              transition: "0.2s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px"
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="7" />
              <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
            </svg>
            <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>Rewards</span>
          </button>
          
          {myBookings.some(b => b.paymentMode === "card") && (
            <button 
              type="button"
              onClick={() => setProfileSidebarTab("cards")}
              title="Wallets / Cards"
              style={{
                width: "72px",
                padding: "10px 6px",
                border: "none",
                borderRadius: "14px",
                cursor: "pointer",
                background: profileSidebarTab === "cards" ? "#ffebeb" : "transparent",
                color: profileSidebarTab === "cards" ? "#cf2e2e" : "#475569",
                transition: "0.2s",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px"
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="2"/>
                <line x1="2" y1="10" x2="22" y2="10"/>
              </svg>
              <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>Cards</span>
            </button>
          )}
          
          {myBookings.some(b => b.paymentMode === "upi" || b.paymentMode === "netbanking") && (
            <button 
              type="button"
              onClick={() => setProfileSidebarTab("wallet")}
              title="Wallet"
              style={{
                width: "72px",
                padding: "10px 6px",
                border: "none",
                borderRadius: "14px",
                cursor: "pointer",
                background: profileSidebarTab === "wallet" ? "#ffebeb" : "transparent",
                color: profileSidebarTab === "wallet" ? "#cf2e2e" : "#475569",
                transition: "0.2s",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px"
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4"/>
                <path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/>
                <path d="M18 12a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4v-6"/>
              </svg>
              <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>Wallet</span>
            </button>
          )}

          <button 
            type="button"
            onClick={() => setProfileSidebarTab("memories")}
            title="My Travel Memories"
            style={{
              width: "72px",
              padding: "10px 6px",
              border: "none",
              borderRadius: "14px",
              cursor: "pointer",
              background: profileSidebarTab === "memories" ? "#ffebeb" : "transparent",
              color: profileSidebarTab === "memories" ? "#cf2e2e" : "#475569",
              transition: "0.2s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px"
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
            </svg>
            <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>Memories</span>
          </button>
        </div>

        <div className="jt-profile-content" style={{ flex: 1, padding: "40px 50px", textAlign: "left", display: "flex", flexDirection: "column", gap: "30px" }}>
          {profileSidebarTab === "profile" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "30px", width: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: 0, color: "#1e293b", fontSize: "1.8rem" }}>My Profile</h2>
                {!isEditingProfile && (
                  <button 
                    type="button" 
                    onClick={() => {
                      setEditProfileForm({
                        name: loggedInUser?.fullName || "",
                        mobile: loggedInUser?.mobile || "",
                        email: loggedInUser?.email || "",
                        dob: loggedInUser?.dob || "",
                        gender: loggedInUser?.gender || "male",
                        profilePic: loggedInUser?.profilePic || ""
                      });
                      setIsEditingProfile(true);
                    }}
                    style={{
                      padding: "10px 20px",
                      background: "#cf2e2e",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "10px",
                      fontSize: "0.95rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px"
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                    Edit Profile
                  </button>
                )}
              </div>

              {isEditingProfile ? (
                <form onSubmit={handleSaveProfile} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", width: "100%" }}>
                  {/* Left Column Fields */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Full Name</label>
                      <input 
                        type="text" 
                        value={editProfileForm.name} 
                        onChange={(e) => setEditProfileForm({ ...editProfileForm, name: e.target.value })} 
                        style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box", outline: "none", color: "#1e293b", background: "#ffffff" }}
                        required
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Mobile Number</label>
                      <input 
                        type="text" 
                        value={editProfileForm.mobile} 
                        onChange={(e) => setEditProfileForm({ ...editProfileForm, mobile: e.target.value })} 
                        style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box", outline: "none", color: "#1e293b", background: "#ffffff" }}
                        required
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Email Address</label>
                      <input 
                        type="email" 
                        value={editProfileForm.email} 
                        onChange={(e) => setEditProfileForm({ ...editProfileForm, email: e.target.value })} 
                        style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box", outline: "none", color: "#1e293b", background: "#ffffff" }}
                        required
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Date of Birth (DOB)</label>
                      <input 
                        type="date" 
                        value={editProfileForm.dob} 
                        onChange={(e) => setEditProfileForm({ ...editProfileForm, dob: e.target.value })} 
                        style={{ padding: "11px 16px", borderRadius: "10px", border: "1.5px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box", outline: "none", color: "#1e293b", background: "#ffffff" }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Gender</label>
                      <select 
                        value={editProfileForm.gender} 
                        onChange={(e) => setEditProfileForm({ ...editProfileForm, gender: e.target.value })} 
                        style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box", outline: "none", background: "#fff" }}
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "0.85rem", fontWeight: "700", color: "#475569" }}>Profile Picture</label>
                      <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                        <div style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "50%",
                          background: "#ffffff",
                          border: "1.5px solid #cbd5e1",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          boxShadow: "0 2px 6px rgba(0,0,0,0.02)"
                        }}>
                          <div style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "50%",
                            background: editProfileForm.profilePic ? "transparent" : "linear-gradient(135deg, #cf2e2e 0%, #ff6b6b 100%)",
                            overflow: "hidden",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#ffffff",
                            fontWeight: "800",
                            fontSize: "1.1rem"
                          }}>
                            {editProfileForm.profilePic ? (
                              <img src={editProfileForm.profilePic} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                            ) : (
                              editProfileForm.name ? editProfileForm.name.charAt(0).toUpperCase() : "U"
                            )}
                          </div>
                        </div>
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                const img = new Image();
                                img.onload = () => {
                                  const canvas = document.createElement("canvas");
                                  const MAX_WIDTH = 150;
                                  const MAX_HEIGHT = 150;
                                  let width = img.width;
                                  let height = img.height;

                                  if (width > height) {
                                    if (width > MAX_WIDTH) {
                                      height *= MAX_WIDTH / width;
                                      width = MAX_WIDTH;
                                    }
                                  } else {
                                    if (height > MAX_HEIGHT) {
                                      width *= MAX_HEIGHT / height;
                                      height = MAX_HEIGHT;
                                    }
                                  }
                                  canvas.width = width;
                                  canvas.height = height;
                                  const ctx = canvas.getContext("2d");
                                  ctx.drawImage(img, 0, 0, width, height);
                                  const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
                                  setEditProfileForm(prev => ({ ...prev, profilePic: dataUrl }));
                                };
                                img.src = ev.target.result;
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                          style={{ fontSize: "0.85rem", color: "#475569" }}
                        />
                      </div>

                      <div style={{ display: "flex", gap: "10px", marginTop: "8px", alignItems: "center" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "#64748b" }}>Presets:</span>
                        {[
                          "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
                          "linear-gradient(135deg, #10b981 0%, #047857 100%)",
                          "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)",
                          "linear-gradient(135deg, #ec4899 0%, #be185d 100%)"
                        ].map((grad, i) => {
                          const mockSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g${i}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${grad.match(/#\w+/g)[0]}"/><stop offset="100%" stop-color="${grad.match(/#\w+/g)[1]}"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23g${i})"/><circle cx="50" cy="40" r="18" fill="white"/><path d="M22,80 C22,60 35,55 50,55 C65,55 78,60 78,80" fill="white"/></svg>`;
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setEditProfileForm(prev => ({ ...prev, profilePic: mockSvg }))}
                              style={{
                                width: "30px",
                                height: "30px",
                                borderRadius: "50%",
                                background: grad,
                                border: "2px solid #fff",
                                cursor: "pointer",
                                boxShadow: "0 2px 5px rgba(0,0,0,0.15)",
                                padding: 0
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div style={{ gridColumn: "span 2", display: "flex", gap: "16px", justifyContent: "flex-end", marginTop: "10px" }}>
                    <button 
                      type="button" 
                      onClick={() => setIsEditingProfile(false)}
                      style={{ padding: "12px 30px", border: "1.5px solid #cbd5e1", background: "#fff", color: "#475569", borderRadius: "10px", fontSize: "0.95rem", fontWeight: "700", cursor: "pointer" }}
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      style={{ padding: "12px 30px", border: "none", background: "#cf2e2e", color: "#fff", borderRadius: "10px", fontSize: "0.95rem", fontWeight: "700", cursor: "pointer", boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)" }}
                    >
                      Save Profile
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "24px", width: "100%", alignItems: "center" }}>
                  
                  <div style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "12px",
                    background: "#f8fafc",
                    padding: "24px",
                    borderRadius: "20px",
                    border: "1.5px solid #e2e8f0",
                    width: "35%",
                    height: "270px",
                    boxSizing: "border-box"
                  }}>
                    <div style={{
                      width: "110px",
                      height: "110px",
                      borderRadius: "50%",
                      background: "#ffffff",
                      border: "1.5px solid #cbd5e1",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.04)"
                    }}>
                      <div style={{
                        width: "100px",
                        height: "100px",
                        borderRadius: "50%",
                        background: loggedInUser?.profilePic ? "transparent" : "linear-gradient(135deg, #cf2e2e 0%, #ff6b6b 100%)",
                        overflow: "hidden",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#ffffff",
                        fontWeight: "800",
                        fontSize: "2.4rem"
                      }}>
                        {loggedInUser?.profilePic ? (
                          <img src={loggedInUser.profilePic} alt="Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          loggedInUser?.fullName ? loggedInUser.fullName.charAt(0).toUpperCase() : "U"
                        )}
                      </div>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <h3 style={{ margin: "0 0 4px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.5rem", color: "#1e293b" }}>{loggedInUser?.fullName}</h3>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "600" }}>Verified Passenger</span>
                    </div>
                  </div>

                  <div style={{ 
                    display: "grid", 
                    gridTemplateColumns: "1fr 1fr", 
                    gap: "20px", 
                    background: "#f8fafc", 
                    padding: "30px", 
                    borderRadius: "20px", 
                    border: "1px solid #e2e8f0",
                    width: "100%",
                    boxSizing: "border-box"
                  }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Full Name</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: "700", color: "#1e293b" }}>{loggedInUser?.fullName || "--"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Mobile Number</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: "700", color: "#1e293b" }}>{loggedInUser?.mobile || "--"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Email Address</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: "700", color: "#1e293b" }}>{loggedInUser?.email || "--"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Date of Birth (DOB)</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: "700", color: "#1e293b" }}>{loggedInUser?.dob ? new Date(loggedInUser.dob).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : "--"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Gender</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: "700", color: "#1e293b", textTransform: "capitalize" }}>{loggedInUser?.gender || "--"}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {profileSidebarTab === "rewards" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "30px", width: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: 0, color: "#1e293b", fontSize: "1.8rem" }}>My Rewards & Loyalty</h2>
                <div style={{ display: "flex", gap: "10px" }}>
                  <div style={{ background: "#f0fdf4", padding: "10px 20px", borderRadius: "10px", border: "1px solid #bbf7d0" }}>
                    <span style={{ fontSize: "0.85rem", color: "#166534", fontWeight: "700", display: "block" }}>LOYALTY LEVEL</span>
                    <span style={{ fontSize: "1.2rem", fontWeight: "800", color: "#15803d", textTransform: "uppercase" }}>
                      {loggedInUser?.loyaltyLevel || "Bronze"}
                    </span>
                  </div>
                  <div style={{ background: "#fef3c7", padding: "10px 20px", borderRadius: "10px", border: "1px solid #fde68a" }}>
                    <span style={{ fontSize: "0.85rem", color: "#b45309", fontWeight: "700", display: "block" }}>REWARD POINTS</span>
                    <span style={{ fontSize: "1.2rem", fontWeight: "800", color: "#d97706" }}>
                      {loggedInUser?.rewardPoints || 0} Pts
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "16px", background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Total Trips Taken</span>
                  <span style={{ display: "block", fontSize: "1.3rem", fontWeight: "800", color: "#1e293b" }}>{userOffersData?.userStats?.totalTrips ?? loggedInUser?.totalTrips ?? 0} Trips</span>
                </div>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Trips (Last 30 Days)</span>
                  <span style={{ display: "block", fontSize: "1.3rem", fontWeight: "800", color: "#2563eb" }}>{userOffersData?.userStats?.recentTrips30d ?? 0} Trips</span>
                </div>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Total Spent</span>
                  <span style={{ display: "block", fontSize: "1.3rem", fontWeight: "800", color: "#1e293b" }}>₹{loggedInUser?.totalMoneySpent || 0}</span>
                </div>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "700", textTransform: "uppercase" }}>Next Milestone</span>
                  <span style={{ display: "block", fontSize: "1.05rem", fontWeight: "800", color: "#059669" }}>
                    {userOffersData?.userStats?.tripsToNextTier > 0
                      ? `${userOffersData.userStats.tripsToNextTier} more to ${userOffersData.userStats.nextTier}`
                      : (userOffersData?.userStats?.nextTier || "Keep travelling!")}
                  </span>
                </div>
              </div>

              {userOffersData && (
                <div style={{ background: "#ffffff", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  <h3 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, color: "#1e293b", fontSize: "1.15rem", margin: "0 0 12px 0" }}>
                    Your Booking-Frequency Offers
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "12px" }}>
                    {(userOffersData.unlockedOffers || []).map((o) => (
                      <div key={o.offerCode} style={{ background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "10px", padding: "12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                          <strong style={{ color: "#166534", fontSize: "0.95rem" }}>{o.offerCode}</strong>
                          <span style={{ background: "#16a34a", color: "#fff", padding: "2px 8px", borderRadius: "999px", fontSize: "0.68rem", fontWeight: "800" }}>UNLOCKED · {o.discountLabel}</span>
                        </div>
                        <div style={{ fontWeight: "700", color: "#0f172a", fontSize: "0.84rem" }}>{o.title}</div>
                        <div style={{ fontSize: "0.75rem", color: "#15803d", marginTop: "4px" }}>{o.reason}</div>
                      </div>
                    ))}
                    {(userOffersData.lockedOffers || []).map((o) => (
                      <div key={o.offerCode} style={{ background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "10px", padding: "12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                          <strong style={{ color: "#475569", fontSize: "0.95rem" }}>{o.offerCode}</strong>
                          <span style={{ background: "#e2e8f0", color: "#475569", padding: "2px 8px", borderRadius: "999px", fontSize: "0.68rem", fontWeight: "800" }}>LOCKED · {o.discountLabel}</span>
                        </div>
                        <div style={{ fontWeight: "700", color: "#334155", fontSize: "0.84rem" }}>{o.title}</div>
                        <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>{o.reason}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ borderTop: "2px solid #f1f5f9", paddingTop: "24px" }}>
                <h3 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, color: "#1e293b", fontSize: "1.3rem", margin: "0 0 16px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Rewards Earned per Booking</span>
                  <span style={{ fontSize: "0.95rem", color: "#64748b", fontWeight: "700" }}>Total Bookings: {myBookings.length}</span>
                </h3>

                {myBookings.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {myBookings.map((b, index) => {
                      const pointsEarned = Math.floor((b.price || 750) * 0.1);
                      return (
                        <div key={b.bookingId || index} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "16px 24px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ fontWeight: "700", color: "#1e293b", fontSize: "0.95rem" }}>{b.busName}</span>
                            <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "600" }}>
                              {b.from} → {b.to} | Date: {b.date} | Seat: {b.seat}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
                            <div style={{ textAlign: "right" }}>
                              <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700", textTransform: "uppercase" }}>Bus Cost</span>
                              <span style={{ fontSize: "1rem", fontWeight: "800", color: "#1e293b" }}>₹{b.price || 750}</span>
                            </div>
                            <div style={{ textAlign: "right", background: "#fef3c7", padding: "6px 14px", borderRadius: "8px", border: "1px solid #fde68a" }}>
                              <span style={{ display: "block", fontSize: "0.65rem", color: "#b45309", fontWeight: "700", textTransform: "uppercase" }}>Earned</span>
                              <span style={{ fontSize: "0.95rem", fontWeight: "800", color: "#d97706" }}>+{pointsEarned} Pts</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{
                    textAlign: "center",
                    padding: "40px 20px",
                    background: "#f8fafc",
                    borderRadius: "16px",
                    border: "1.5px dashed #cbd5e1",
                    color: "#64748b"
                  }}>
                    <h4 style={{ margin: "8px 0 4px 0", fontWeight: "700" }}>No bookings yet</h4>
                    <p style={{ margin: 0, fontSize: "0.85rem" }}>Book your first trip to start earning reward points based on your ticket prices!</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {profileSidebarTab === "trips" && (
            <div>
               <div style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: "12px", marginBottom: "24px", textAlign: "left" }}>
                <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: "0 0 16px 0", color: "#1e293b" }}>My Trips</h2>
                <div style={{ display: "flex", gap: "24px" }}>
                  <button 
                    type="button"
                    onClick={() => setTripsSubTab("upcoming")}
                    style={{
                      padding: "4px 0 12px 0",
                      border: "none",
                      background: "none",
                      fontSize: "1rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      color: tripsSubTab === "upcoming" ? "#cf2e2e" : "#64748b",
                      borderBottom: tripsSubTab === "upcoming" ? "3px solid #cf2e2e" : "3px solid transparent",
                      transition: "0.2s"
                    }}
                  >
                    Upcoming
                  </button>
                  <button 
                    type="button"
                    onClick={() => setTripsSubTab("completed")}
                    style={{
                      padding: "4px 0 12px 0",
                      border: "none",
                      background: "none",
                      fontSize: "1rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      color: tripsSubTab === "completed" ? "#cf2e2e" : "#64748b",
                      borderBottom: tripsSubTab === "completed" ? "3px solid #cf2e2e" : "3px solid transparent",
                      transition: "0.2s"
                    }}
                  >
                    Completed
                  </button>
                </div>
              </div>

              {tripsSubTab === "upcoming" ? (
                upcomingTrips.length > 0 ? (
                  <div className="jt-bookings-grid-layout" style={{ gridTemplateColumns: "1fr" }}>
                    {upcomingTrips.map((b) => (
                      <div 
                        key={b.bookingId} 
                        className="jt-booking-full-card clickable"
                        onClick={() => setSelectedBookingForDetail(b)}
                        style={{ width: "100%", maxWidth: "100%", margin: "0 0 20px 0", boxSizing: "border-box" }}
                      >
                        <div className="jt-bf-header">
                          <span className="jt-bf-ticket-id" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            Trip ID: {b.bookingId}
                          </span>
                          <span className="jt-bf-status-tag" style={b.status === 'AdminCancelled' ? {background: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5'} : {}}>
                            {b.status === 'AdminCancelled' ? 'Operator Cancelled' : 'Confirmed'}
                          </span>
                        </div>
                        
                        <div className="jt-bf-route-row">
                          <div className="jt-bf-point">
                            <span className="jt-bf-city">{b.from}</span>
                            <span className="jt-bf-time">{b.boardingTime || b.dep}</span>
                          </div>
                          <div className="jt-bf-arrow-connector">
                            <div className="jt-bf-line" />
                          </div>
                          <div className="jt-bf-point">
                            <span className="jt-bf-city">{b.to}</span>
                            <span className="jt-bf-time">{b.droppingTime || b.arr}</span>
                          </div>
                        </div>

                        <div className="jt-bf-details-grid">
                          <div className="jt-bf-detail-item">
                            <span className="jt-bf-label">Journey Date</span>
                            <span className="jt-bf-val">{b.date}</span>
                          </div>
                          <div className="jt-bf-detail-item">
                            <span className="jt-bf-label">Bus Service</span>
                            <span className="jt-bf-val">{b.busName}</span>
                          </div>
                          <div className="jt-bf-detail-item">
                            <span className="jt-bf-label">Seat Details</span>
                            <span className="jt-bf-val">Seat {b.seat}</span>
                          </div>
                          <div className="jt-bf-detail-item">
                            <span className="jt-bf-label">Passenger Name</span>
                            <span className="jt-bf-val">{b.passengerName}</span>
                          </div>
                        </div>

                        {(() => {
                          const depDateTime = getDepartureDateTime(b.date, b.dep);
                          const now = new Date();
                          const diffHours = (depDateTime - now) / (1000 * 60 * 60);

                          if (diffHours <= 2) {
                            const assignmentsData = JSON.parse(localStorage.getItem("jt_driver_assignments") || "[]");
                            const driversData = JSON.parse(localStorage.getItem("jt_drivers") || "[]");
                            const activeAssignment = assignmentsData.find(
                              asg => (asg.busName === b.busName || Number(asg.busId) === Number(b.busId)) && isSameDate(asg.date, b.date)
                            );

                            if (activeAssignment) {
                              const driver = driversData.find(drv => drv.id === activeAssignment.driverId) || {
                                name: activeAssignment.driverName,
                                experience: "5",
                                status: "On Duty",
                                phone: "9876543210"
                              };

                              const statusColors = {
                                "Available": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
                                "On Duty": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
                                "Leave": { bg: "#fef2f2", text: "#b91c1c", border: "#fca5a5" }
                              };

                              const statusStyle = statusColors[driver.status] || { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" };

                              return (
                                <div style={{
                                  background: "#f8fafc",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: "10px",
                                  padding: "12px 16px",
                                  margin: "12px 0",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "8px"
                                }} onClick={e => e.stopPropagation()}>
                                  <div style={{ display: "flex", alignItems: "center", gap: "6px", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5">
                                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                      <circle cx="12" cy="7" r="4" />
                                    </svg>
                                    <span style={{ fontSize: "0.8rem", fontWeight: "800", color: "#1e293b" }}>Assigned Driver Details</span>
                                  </div>
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px", fontSize: "0.78rem", color: "#475569", fontWeight: "600" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                      <span>Name:</span>
                                      <strong style={{ color: "#1e293b" }}>{driver.name}</strong>
                                    </div>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                      <span>Experience:</span>
                                      <strong style={{ color: "#1e293b" }}>{driver.experience} Years</strong>
                                    </div>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                      <span>Status:</span>
                                      <span style={{
                                        backgroundColor: statusStyle.bg,
                                        color: statusStyle.text,
                                        border: `1px solid ${statusStyle.border}`,
                                        padding: "1px 6px",
                                        borderRadius: "10px",
                                        fontSize: "0.7rem",
                                        fontWeight: "700"
                                      }}>{driver.status}</span>
                                    </div>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                      <span>Contact:</span>
                                      <strong style={{ color: "#1e293b" }}>{driver.phone || "N/A"}</strong>
                                    </div>
                                  </div>
                                </div>
                              );
                            }
                          }
                          return null;
                        })()}

                        {b.status === "AdminCancelled" ? (
                          <div className="jt-bf-footer" style={{ width: "100%", display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                            <div style={{ background: "#fee2e2", padding: "10px", borderRadius: "8px", color: "#991b1b", fontSize: "0.85rem", fontWeight: "600", border: "1px solid #fca5a5" }}>
                              This trip was cancelled by the operator. Reason: {b.adminCancelReason}
                            </div>
                            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                              <button 
                                type="button" 
                                style={{ padding: "10px 18px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "10px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}
                                onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(b, "reschedule"); }}
                              >
                                Reschedule
                              </button>
                              <button 
                                type="button" 
                                style={{ padding: "10px 18px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontSize: "0.85rem", fontWeight: "700", cursor: "pointer" }}
                                onClick={(e) => { e.stopPropagation(); handleAdminCancelAction(b, "refund"); }}
                              >
                                Claim Full Refund
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="jt-bf-footer" style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                          <button 
                            type="button" 
                            style={{
                              padding: "10px 18px",
                              background: "#f1f5f9",
                              color: "#475569",
                              border: "1.5px solid #cbd5e1",
                              borderRadius: "10px",
                              fontSize: "0.85rem",
                              fontWeight: "700",
                              cursor: "pointer",
                              transition: "all 0.2s ease",
                              boxSizing: "border-box"
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingRouteBooking(b);
                            }}
                            onMouseOver={(e) => {
                              e.currentTarget.style.background = "#e2e8f0";
                              e.currentTarget.style.borderColor = "#cf2e2e";
                              e.currentTarget.style.color = "#cf2e2e";
                            }}
                            onMouseOut={(e) => {
                              e.currentTarget.style.background = "#f1f5f9";
                              e.currentTarget.style.borderColor = "#cbd5e1";
                              e.currentTarget.style.color = "#475569";
                            }}
                          >
                            View Route
                          </button>
                          {b.status !== "Cancelled" && b.status !== "AdminCancelled" && (
                            <button
                              type="button"
                              onClick={() => {
                                console.log("Trip Object:", b);
                                console.log("bookingId:", b.bookingId);
                                console.log("id:", b.id);

                                navigate(`/travel-memory/${b.bookingId}`);
                              }}
                              style={{
                                padding: "10px 18px",
                                background: "#cf2e2e",
                                color: "#ffffff",
                                border: "none",
                                borderRadius: "10px",
                                fontSize: "0.85rem",
                                fontWeight: "700",
                                cursor: "pointer",
                                transition: "all 0.2s ease",
                                boxSizing: "border-box",
                                boxShadow: "0 4px 12px rgba(207, 46, 46, 0.15)",
                                marginRight: "12px"
                              }}
                              onMouseOver={(e) => {
                                e.currentTarget.style.background = "#b02525";
                              }}
                              onMouseOut={(e) => {
                                e.currentTarget.style.background = "#cf2e2e";
                              }}
                            >
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                Travel Memory
                              </span>
                            </button>
                          )}
                          <button 
                            type="button" 
                            className="jt-bf-pass-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBookingForDetail(b);
                            }}
                          >
                            View Boarding Pass
                          </button>
                          <button 
                            type="button" 
                            style={{
                              padding: "10px 18px",
                              background: "#fee2e2",
                              color: "#ef4444",
                              border: "1.5px solid #fca5a5",
                              borderRadius: "10px",
                              fontSize: "0.85rem",
                              fontWeight: "700",
                              cursor: "pointer",
                              transition: "all 0.2s ease",
                              boxSizing: "border-box"
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCancelBooking(b.bookingId);
                            }}
                            onMouseOver={(e) => {
                              e.currentTarget.style.background = "#ef4444";
                              e.currentTarget.style.color = "#ffffff";
                              e.currentTarget.style.borderColor = "#ef4444";
                            }}
                            onMouseOut={(e) => {
                              e.currentTarget.style.background = "#fee2e2";
                              e.currentTarget.style.color = "#ef4444";
                              e.currentTarget.style.borderColor = "#fca5a5";
                            }}
                          >
                            Cancel Ticket
                          </button>
                        </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{
                    textAlign: "center",
                    padding: "60px 20px",
                    background: "#f8fafc",
                    borderRadius: "16px",
                    border: "1.5px dashed #cbd5e1"
                  }}>
                    <div style={{ color: "#94a3b8", display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                    </div>
                    <h4 style={{ margin: "0 0 8px 0", color: "#475569", fontWeight: "700" }}>No upcoming trips. Plan one now!</h4>
                    <p style={{ margin: "0 0 20px 0", fontSize: "0.85rem", color: "#64748b" }}>Book your bus tickets online and travel in luxury with Jagan Travels.</p>
                    <button 
                      type="button" 
                      onClick={() => {
                        setShowProfilePage(false);
                        setSearched(false);
                      }}
                      style={{ padding: "10px 20px", background: "#cf2e2e", color: "#fff", border: "none", borderRadius: "8px", fontWeight: "700", cursor: "pointer" }}
                    >
                      Book Ticket
                    </button>
                  </div>
                )
              ) : (
                completedTrips.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "100%" }}>
                    {completedTrips.map((b) => {
                      const dateObj = parseBookingDate(b.date);
                      const dayNum = dateObj.getDate();
                      const monthYear = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
                      const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
                      
                      const isExpanded = expandedCompletedTripId === b.bookingId;
                      const finalPrice = b.price || 750;
                      console.log("Completed Trip Object:", b);
                      console.log("bookingId =", b.bookingId);
                      console.log("id =", b.id);

                      return (
                        <div 
                          key={b.bookingId} 
                          style={{
                            background: "#ffffff",
                            border: "1.5px solid #e2e8f0",
                            borderRadius: "16px",
                            overflow: "hidden",
                            boxShadow: "0 4px 12px rgba(0,0,0,0.01)",
                            transition: "all 0.3s ease"
                          }}
                        >
                       
                          <div 
                            onClick={() => setExpandedCompletedTripId(isExpanded ? null : b.bookingId)}
                            style={{
                              display: "grid",
                              gridTemplateColumns: "100px 1.5fr 1fr 1.2fr",
                              alignItems: "center",
                              padding: "20px 24px",
                              cursor: "pointer",
                              userSelect: "none"
                            }}
                          >
                             <div style={{ display: "flex", flexDirection: "column", alignItems: "center", borderRight: "1px solid #e2e8f0", paddingRight: "16px" }}>
                               <span style={{ fontSize: "2.4rem", fontWeight: "900", color: "#cf2e2e", lineHeight: "1" }}>{dayNum}</span>
                               <span style={{ fontSize: "0.88rem", fontWeight: "700", color: "#475569", marginTop: "4px" }}>{monthYear.split(" ")[0] + " " + monthYear.split(" ")[1]}</span>
                               <span style={{ fontSize: "0.8rem", fontWeight: "600", color: "#94a3b8", marginTop: "2px" }}>{dayOfWeek}</span>
                             </div>

                             <div style={{ paddingLeft: "24px", display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                               <span style={{ fontSize: "1.3rem", fontWeight: "800", color: "#1e293b" }}>{b.from} - {b.to}</span>
                               <span style={{ fontSize: "0.98rem", fontWeight: "600", color: "#64748b" }}>{b.busName}</span>
                             </div>

                             <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                               <span style={{ fontSize: "0.88rem", fontWeight: "700", color: "#94a3b8", textTransform: "uppercase" }}>Boarding</span>
                               <span style={{ fontSize: "1.05rem", fontWeight: "700", color: "#334155" }}>{b.boardingPoint || `${b.from} Main`}</span>
                             </div>

                             <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                               <span style={{ fontSize: "0.95rem", fontWeight: "800", color: "#059669" }}>Completed</span>
                               <span style={{ fontSize: "0.88rem", fontWeight: "600", color: "#64748b" }}>Trip ID: {b.bookingId}</span>
                             </div>
                          </div>

                          {isExpanded && (
                            <div style={{
                              background: "#f8fafc",
                              borderTop: "1.5px solid #e2e8f0",
                              padding: "24px 30px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "24px"
                            }}>
                              {/* Action Buttons Row */}
                              <div style={{
                                display: "flex",
                                gap: "12px",
                                flexWrap: "wrap",
                                marginTop: "8px",
                                borderBottom: "1.5px solid #cbd5e1",
                                paddingBottom: "20px",
                                marginBottom: "8px"
                              }}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedBookingForDetail(b);
                                  }}
                                  style={{
                                    padding: "10px 18px",
                                    background: "#f1f5f9",
                                    color: "#475569",
                                    border: "1.5px solid #cbd5e1",
                                    borderRadius: "10px",
                                    fontSize: "0.85rem",
                                    fontWeight: "700",
                                    cursor: "pointer",
                                    transition: "all 0.2s ease",
                                    boxSizing: "border-box"
                                  }}
                                  onMouseOver={(e) => {
                                    e.currentTarget.style.background = "#e2e8f0";
                                    e.currentTarget.style.borderColor = "#cf2e2e";
                                    e.currentTarget.style.color = "#cf2e2e";
                                  }}
                                  onMouseOut={(e) => {
                                    e.currentTarget.style.background = "#f1f5f9";
                                    e.currentTarget.style.borderColor = "#cbd5e1";
                                    e.currentTarget.style.color = "#475569";
                                  }}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/></svg>
                                    View Ticket
                                  </span>
                                </button>
                                
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const revSec = document.getElementById(`review-sec-${b.bookingId}`);
                                    if (revSec) {
                                      revSec.scrollIntoView({ behavior: "smooth" });
                                    }
                                  }}
                                  style={{
                                    padding: "10px 18px",
                                    background: "#ffffff",
                                    color: "#cf2e2e",
                                    border: "1.5px solid #cf2e2e",
                                    borderRadius: "10px",
                                    fontSize: "0.85rem",
                                    fontWeight: "700",
                                    cursor: "pointer",
                                    transition: "all 0.2s ease",
                                    boxSizing: "border-box"
                                  }}
                                  onMouseOver={(e) => {
                                    e.currentTarget.style.background = "#cf2e2e";
                                    e.currentTarget.style.color = "#ffffff";
                                  }}
                                  onMouseOut={(e) => {
                                    e.currentTarget.style.background = "#ffffff";
                                    e.currentTarget.style.color = "#cf2e2e";
                                  }}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                                    Write Review
                                  </span>
                                </button>

                                {b.status !== "Cancelled" && b.status !== "AdminCancelled" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      console.log("Trip Object:", b);
                                      console.log("bookingId:", b.bookingId);
                                      console.log("id:", b.id);
                                      navigate(`/travel-memory/${b.bookingId}`);
                                    }}
                                    style={{
                                      padding: "10px 18px",
                                      background: "#cf2e2e",
                                      color: "#ffffff",
                                      border: "none",
                                      borderRadius: "10px",
                                      fontSize: "0.85rem",
                                      fontWeight: "700",
                                      cursor: "pointer",
                                      transition: "all 0.2s ease",
                                      boxSizing: "border-box",
                                      boxShadow: "0 4px 12px rgba(207, 46, 46, 0.15)"
                                    }}
                                    onMouseOver={(e) => {
                                      e.currentTarget.style.background = "#b02525";
                                    }}
                                    onMouseOut={(e) => {
                                      e.currentTarget.style.background = "#cf2e2e";
                                    }}
                                  >
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                      Travel Memory
                                    </span>
                                  </button>
                                )}
                              </div>
                              <div style={{ textAlign: "left" }}>
                                <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.5px" }}>Travels</span>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
                                  <div>
                                    <h4 style={{ margin: "0 0 2px 0", fontSize: "0.95rem", fontWeight: "800", color: "#1e293b" }}>{b.busName}</h4>
                                    <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "600" }}>VE A/C Sleeper (2+1)</span>
                                  </div>
                                  <div style={{ textAlign: "right" }}>
                                    <span style={{ fontSize: "1rem", fontWeight: "800", color: "#1e293b" }}>{b.dep || "07:10 PM"}</span>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", fontWeight: "600" }}>Departure Time</span>
                                  </div>
                                </div>
                              </div>

                              <div style={{ textAlign: "left" }}>
                                <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.5px" }}>Passengers</span>
                                <div style={{ background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "16px 20px", marginTop: "8px", display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr", alignItems: "center" }}>
                                  <div>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700" }}>Name</span>
                                    <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b" }}>{b.passengerName || loggedInUser?.fullName}</span>
                                  </div>
                                  <div>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700" }}>Age</span>
                                    <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b" }}>24</span>
                                  </div>
                                  <div>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700" }}>Seats</span>
                                    <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b" }}>{b.seat}</span>
                                  </div>
                                </div>
                              </div>

                              <div style={{ textAlign: "left" }}>
                                <span style={{ fontSize: "0.75rem", fontWeight: "800", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.5px" }}>Payment Details</span>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
                                  <div>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700" }}>Payment Mode</span>
                                    <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b" }}>PHONEPEPG · UPI PAYMENTS</span>
                                  </div>
                                  <div style={{ textAlign: "right" }}>
                                    <span style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", fontWeight: "700" }}>Total Amount</span>
                                    <span style={{ fontSize: "1.1rem", fontWeight: "900", color: "#cf2e2e" }}>₹{finalPrice}.00</span>
                                  </div>
                                </div>
                              </div>

                              {/* Review Section */}
                              {tripReviews[b.bookingId]?.submitted ? (
                                <div style={{ textAlign: "left", marginTop: "16px", padding: "20px", background: "#f0fdf4", borderRadius: "12px", border: "1px solid #bbf7d0" }}>
                                  <div style={{ display: "flex", gap: "6px", fontSize: "1.45rem", color: "#fbbf24" }}>
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <span key={star} style={{ color: star <= (tripReviews[b.bookingId].rating || tripReviews[b.bookingId].rating) ? "#fbbf24" : "#cbd5e1" }}>★</span>
                                    ))}
                                    <span style={{ marginLeft: "8px", fontSize: "0.95rem", fontWeight: "800", color: "#166534", display: "inline-flex", alignItems: "center" }}>Review Submitted ✓</span>
                                  </div>
                                  <p style={{ margin: "8px 0 0 0", fontSize: "0.9rem", color: "#15803d", fontWeight: "700" }}>
                                    Thank You For Your Feedback!
                                  </p>
                                  {(tripReviews[b.bookingId].comment || tripReviews[b.bookingId].comment) && (
                                    <p style={{ margin: "8px 0 0 0", fontSize: "0.85rem", color: "#475569", fontStyle: "italic", background: "#ffffff", padding: "10px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                                      "{tripReviews[b.bookingId].comment}"
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <div id={`review-sec-${b.bookingId}`} style={{ textAlign: "left", marginTop: "16px", padding: "20px", background: "#ffffff", borderRadius: "12px", border: "1.5px solid #e2e8f0" }}>
                                  <span style={{ display: "block", fontSize: "0.85rem", fontWeight: "800", color: "#1e293b", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>Rate Your Journey</span>
                                  <div style={{ display: "flex", gap: "8px", margin: "8px 0 12px 0", fontSize: "1.8rem" }}>
                                    {[1, 2, 3, 4, 5].map((star) => {
                                      const currentRating = activeRatings[b.bookingId] || 0;
                                      return (
                                        <span 
                                          key={star}
                                          style={{ cursor: "pointer", color: star <= currentRating ? "#fbbf24" : "#cbd5e1", transition: "color 0.2s" }}
                                          onClick={() => setActiveRatings({ ...activeRatings, [b.bookingId]: star })}
                                        >
                                          ★
                                        </span>
                                      );
                                    })}
                                  </div>
                                  <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "12px" }}>
                                    <label style={{ fontSize: "0.82rem", fontWeight: "800", color: "#475569" }}>Comment:</label>
                                    <textarea
                                      value={activeComments[b.bookingId] || ""}
                                      onChange={(e) => setActiveComments({ ...activeComments, [b.bookingId]: e.target.value })}
                                      placeholder="Write about your journey..."
                                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1.5px solid #cbd5e1", fontSize: "0.88rem", resize: "vertical", minHeight: "80px", fontFamily: "inherit" }}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const rating = activeRatings[b.bookingId];
                                      if (!rating) {
                                        showAlert("Please select a star rating before submitting.");
                                        return;
                                      }
                                      const comment = activeComments[b.bookingId] || "";
                                      const userId = loggedInUser?.id || loggedInUser?.userId;
                                      const reviewPayload = {
                                        bookingId: b.bookingId,
                                        userId: userId || null,
                                        busId: b.busId || null,
                                        rating,
                                        comment,
                                        passengerName: b.passengerName || loggedInUser?.fullName || loggedInUser?.name || loggedInUser?.username || loggedInUser?.email?.split('@')[0] || "Passenger",
                                        passengerMobile: b.registeredMobile || b.phoneNumber || loggedInUser?.mobile || null,
                                        passengerEmail: b.email || loggedInUser?.email || null,
                                        fromCity: b.from || b.fromCity,
                                        toCity: b.to || b.toCity,
                                        busName: b.busName,
                                        journeyDate: b.date || b.journeyDate
                                      };
                                      axios.post("/api/reviews", reviewPayload)
                                        .then(res => {
                                          const saved = res.data;
                                          setTripReviews(prev => ({
                                            ...prev,
                                            [b.bookingId]: { ...saved, submitted: true }
                                          }));
                                          showAlert("✅ Review submitted successfully! Thank you for your feedback.");
                                        })
                                        .catch(() => {
                                          showAlert("❌ Failed to submit review. Please try again.");
                                        });
                                    }}
                                    style={{ marginTop: "16px", padding: "10px 20px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "8px", fontWeight: "700", fontSize: "0.88rem", cursor: "pointer", transition: "background 0.2s" }}
                                  >
                                    Submit Review
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{
                    textAlign: "center",
                    padding: "60px 20px",
                    background: "#f8fafc",
                    borderRadius: "16px",
                    border: "1.5px dashed #cbd5e1"
                  }}>
                    <div style={{ color: "#94a3b8", display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="12" rx="2" />
                        <circle cx="7" cy="19" r="2" />
                        <circle cx="17" cy="19" r="2" />
                        <path d="M6 16h12" />
                      </svg>
                    </div>
                    <h4 style={{ margin: "0 0 8px 0", color: "#475569", fontWeight: "700" }}>No completed trips found</h4>
                    <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748b" }}>Your past travel history will appear here once you complete a journey.</p>
                  </div>
                )
              )}
            </div>
          )}

          {profileSidebarTab === "memories" && renderProfileMemoriesTab()}

          {profileSidebarTab === "cards" && (
            <div>
              <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: "0 0 24px 0", color: "#1e293b" }}>Wallets / Cards</h2>
              <div style={{ background: "#f8fafc", padding: "30px", borderRadius: "20px", border: "1px solid #e2e8f0", maxWidth: "500px" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "#64748b", textTransform: "uppercase" }}>Saved Cards</span>
                <div style={{
                  background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                  color: "#ffffff",
                  padding: "24px",
                  borderRadius: "16px",
                  marginTop: "16px",
                  boxShadow: "0 10px 20px rgba(0,0,0,0.15)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  height: "160px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "1.1rem", fontWeight: "800", fontStyle: "italic" }}>JAGAN TRAVELS</span>
                    <span style={{ fontSize: "0.8rem", opacity: 0.8 }}>PREMIUM PAY</span>
                  </div>
                  <div>
                    <div style={{ fontSize: "1.2rem", letterSpacing: "3px", fontWeight: "700" }}>•••• •••• •••• 1452</div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <div>
                      <span style={{ fontSize: "0.65rem", opacity: 0.6, display: "block" }}>CARDHOLDER</span>
                      <span style={{ fontSize: "0.85rem", fontWeight: "700" }}>{loggedInUser?.fullName}</span>
                    </div>
                    <div>
                      <span style={{ fontSize: "0.65rem", opacity: 0.6, display: "block" }}>EXPIRES</span>
                      <span style={{ fontSize: "0.85rem", fontWeight: "700" }}>08/30</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {profileSidebarTab === "wallet" && (
            <div>
              <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, margin: "0 0 24px 0", color: "#1e293b" }}>Wallet Balance</h2>
              <div style={{ background: "#ecfdf5", padding: "30px", borderRadius: "20px", border: "1.5px solid #a7f3d0", maxWidth: "400px" }}>
                <span style={{ fontSize: "0.85rem", fontWeight: "700", color: "#047857", textTransform: "uppercase" }}>Jagan Travels Money</span>
                <div style={{ fontSize: "2.4rem", fontWeight: "900", color: "#065f46", margin: "10px 0" }}>₹750.00</div>
                <p style={{ margin: 0, fontSize: "0.85rem", color: "#047857", fontWeight: "600" }}>✓ Wallet active and ready for fast checkout refunds.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHomePageExtra = () => {
    const faqCategories = ["General", "Ticket-related", "Payment", "Cancellation & Refund"];
    const faqData = {
      "General": [
        { q: "Can I track the location of my booked bus online?", a: "Yes, you can track your bus live using our GPS tracking system. A tracking link will be sent to your registered mobile number and email before the trip starts, or you can track it directly through this dashboard." },
        { q: "What are the advantages of bus ticket booking with Jagan Travels?", a: "Jagan Travels offers premium amenities (Wi-Fi, charging ports, water bottles), assured lady safety seating constraints, real-time live tracking, and an extensive network of on-time routes across South India." },
        { q: "Why book bus tickets online on Jagan Travels?", a: "Booking online is faster, secures your preferred seats, and gives you access to exclusive discount coupons like JAGAN50, WELCOME100, and free lady-safety reservation protections." },
        { q: "Do I need to create an account to book bus tickets?", a: "Yes, creating an account helps you manage bookings easily, save passenger information for quick checkouts, track refunds, and access your Jagan Travels Wallet." }
      ],
      "Ticket-related": [
        { q: "How does the Lady Safety double-seat constraint work?", a: "When a female passenger reserves a seat, the adjacent seat (in double seat layouts) is automatically locked for female passengers only. This ensures maximum comfort and safety for our female travellers." },
        { q: "Can I change my boarding point or drop point after booking?", a: "Yes, you can request a boarding/dropping point change up to 8 hours before the scheduled departure time by contacting our 24/7 customer support team." },
        { q: "Is it mandatory to carry a printed copy of the ticket?", a: "No, carrying a printed copy is not mandatory. You can simply show the SMS ticket or the ticket PDF on your mobile device to our conductor before boarding." },
        { q: "What should I do if I lose my ticket details?", a: "You can retrieve your booking details easily by navigating to the 'My Bookings' tab on this dashboard, or search using your booking ID and email." }
      ],
      "Payment": [
        { q: "What payment options are available for booking online?", a: "We support multiple payment methods including UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, Net Banking, and your Jagan Travels Wallet." },
        { q: "Is my payment information secure on Jagan Travels?", a: "Yes, all transactions are processed through highly secure payment gateways with 256-bit SSL encryption. We do not store your CVV or card PIN." },
        { q: "What is Jagan Travels Wallet?", a: "The Jagan Travels Wallet allows you to store money for instant bookings and receive refund amounts immediately upon cancellation without waiting for bank processing." },
        { q: "My payment was deducted but the ticket was not booked. What should I do?", a: "Don't worry. If a transaction fails, the deducted amount is automatically refunded to your original payment mode within 5-7 business days." }
      ],
      "Cancellation & Refund": [
        { q: "Can I cancel or reschedule my booking online?", a: "Yes, you can manage your bookings directly from the 'My Bookings' tab. Cancellations made 24 hours prior to departure are eligible for a 100% refund." },
        { q: "How much refund will I get upon cancellation?", a: "Refunds depend on the time of cancellation: 100% refund for cancellations >24 hours before departure; 50% refund for cancellations between 12-24 hours; and no refund for cancellations less than 12 hours before departure." },
        { q: "How long does it take to get a refund?", a: "UPI and Wallet refunds are initiated instantly. Credit/Debit card and Net Banking refunds usually take 5-7 working days to reflect in your bank account." },
        { q: "Can I cancel a rescheduled ticket?", a: "Yes, rescheduled tickets can be cancelled, but they are subject to standard cancellation charges calculated from the original departure time." }
      ]
    };

    return (
      <div className="jt-homepage-extra" style={{ display: "flex", flexDirection: "column", gap: "45px", marginTop: "40px" }}>
        
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <h3 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.2rem", color: "#1e293b" }}>
            Popular Routes
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "20px" }}>
            {popularRoutes.map((r, i) => (
              <div 
                key={i} 
                className="jt-route-card"
                onClick={() => {
                  setSearchParams({
                    from: r.from,
                    to: r.to,
                    date: new Date().toISOString().split('T')[0]
                  });
                  setSearched(true);
                }}
                style={{ 
                  background: "#ffffff", 
                  padding: "20px", 
                  borderRadius: "16px", 
                  border: "1.5px solid #e2e8f0", 
                  cursor: "pointer", 
                  transition: "all 0.2s ease",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.02)"
                }}
                onMouseOver={e => {
                  e.currentTarget.style.transform = "translateY(-4px)";
                  e.currentTarget.style.borderColor = "#cf2e2e";
                  e.currentTarget.style.boxShadow = "0 8px 20px rgba(207,46,46,0.08)";
                }}
                onMouseOut={e => {
                  e.currentTarget.style.transform = "none";
                  e.currentTarget.style.borderColor = "#e2e8f0";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.02)";
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "#cf2e2e", background: "#ffebeb", padding: "4px 8px", borderRadius: "6px" }}>
                    From {r.price}
                  </span>
                  <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: "600" }}>{r.duration}</span>
                </div>
                <h4 style={{ margin: "0 0 6px 0", fontSize: "1.05rem", fontWeight: "800", color: "#0f172a", fontFamily: "'Montserrat', sans-serif" }}>
                  {r.from} → {r.to}
                </h4>
                <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "500" }}>
                  {r.buses}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "20px", background: "#f8fafc", padding: "35px 25px", borderRadius: "20px", border: "1.5px solid #f1f5f9" }}>
          <div style={{ textAlign: "center" }}>
            <h3 style={{ margin: "0 0 6px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.3rem", color: "#1e293b" }}>
              Why Travel with Jagan Travels?
            </h3>
            <p style={{ margin: 0, fontSize: "0.9rem", color: "#64748b", fontWeight: "500" }}>
              Experience the standard of excellence in regional bus travel
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "25px", marginTop: "10px" }}>
            <div style={{ textAlign: "center", padding: "10px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ background: "#ffebeb", width: "50px", height: "50px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              </div>
              <h4 style={{ margin: "0 0 6px 0", fontSize: "0.95rem", fontWeight: "700", color: "#1e293b" }}>Assured Safety</h4>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748b", lineHeight: "1.5" }}>CCTV monitoring, emergency alarms, and strict verification protocols.</p>
            </div>
            <div style={{ textAlign: "center", padding: "10px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ background: "#ffebeb", width: "50px", height: "50px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/><path d="M12 14v7M9 18h6M12 12a10 10 0 0 0-7 8"/></svg>
              </div>
              <h4 style={{ margin: "0 0 6px 0", fontSize: "0.95rem", fontWeight: "700", color: "#1e293b" }}>Lady Safety Seats</h4>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748b", lineHeight: "1.5" }}>Automatic female-only adjacent seat assignment for worry-free travel.</p>
            </div>
            <div style={{ textAlign: "center", padding: "10px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ background: "#ffebeb", width: "50px", height: "50px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
              </div>
              <h4 style={{ margin: "0 0 6px 0", fontSize: "0.95rem", fontWeight: "700", color: "#1e293b" }}>Easy Refunds</h4>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748b", lineHeight: "1.5" }}>Instant refunds on UPI cancellations and hassle-free scheduling.</p>
            </div>
            <div style={{ textAlign: "center", padding: "10px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ background: "#ffebeb", width: "50px", height: "50px", borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/></svg>
              </div>
              <h4 style={{ margin: "0 0 6px 0", fontSize: "0.95rem", fontWeight: "700", color: "#1e293b" }}>Premium Amenities</h4>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748b", lineHeight: "1.5" }}>High speed Wi-Fi, USB charging ports, and complimentary water bottles.</p>
            </div>
          </div>
        </div>

        {(() => {
          const FALLBACK_REVIEWS = [
            {
              rating: 5,
              comment: "As a solo female traveler, the adjacent lady passenger rule makes me feel extremely safe. The service was punctual and the seats were very comfortable.",
              passengerName: "Laxmi Priya",
              fromCity: "Chennai",
              toCity: "Bangalore"
            },
            {
              rating: 5,
              comment: "Clean buses, prompt departures, and very friendly staff. The live tracking was highly accurate, allowing my family to know exactly where I was.",
              passengerName: "Rishitha",
              fromCity: "Coimbatore",
              toCity: "Chennai"
            }
          ];

          const reviewsToShow = homePageReviews.length > 0 ? homePageReviews : FALLBACK_REVIEWS;

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <h3 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.2rem", color: "#1e293b" }}>
                What Our Passengers Say
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
                {reviewsToShow.map((rev, idx) => {
                  const stars = Math.max(1, Math.min(5, Number(rev.rating) || 5));
                  const starDisplay = "\u2605".repeat(stars) + "\u2606".repeat(5 - stars);
                  const from = rev.fromCity || rev.from;
                  const to = rev.toCity || rev.to;
                  const routeLabel = from && to ? `Verified ${from}-${to} Passenger` : "Verified Passenger";
                  return (
                    <div key={idx} style={{ background: "#ffffff", padding: "24px", borderRadius: "16px", border: "1.5px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
                      <div style={{ display: "flex", color: "#fbbf24", gap: "2px", marginBottom: "10px", fontSize: "0.9rem" }}>
                        {starDisplay}
                      </div>
                      <p style={{ margin: "0 0 14px 0", fontSize: "0.85rem", color: "#475569", lineHeight: "1.6", fontStyle: "italic" }}>
                        "{rev.comment}"
                      </p>
                      <div style={{ fontWeight: "700", fontSize: "0.8rem", color: "#1e293b" }}>{rev.passengerName || "Verified Passenger"}</div>
                      <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{routeLabel}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        <div className="jt-faq-section">
          <h3 className="jt-faq-title">FAQs related to Bus Tickets Booking</h3>
          
          <div className="jt-faq-tabs-container">
            {faqCategories.map((category) => (
              <button
                key={category}
                className={`jt-faq-tab ${activeFaqCategory === category ? 'active' : ''}`}
                onClick={() => {
                  setActiveFaqCategory(category);
                  setExpandedFaqIndex(null); // Reset open questions when switching tabs
                }}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="jt-faq-list">
            {(faqData[activeFaqCategory] || []).map((faq, idx) => {
              const isExpanded = expandedFaqIndex === idx;
              return (
                <div
                  key={idx}
                  className={`jt-faq-item ${isExpanded ? 'expanded' : ''}`}
                  onClick={() => setExpandedFaqIndex(isExpanded ? null : idx)}
                >
                  <div className="jt-faq-question-row">
                    <h4 className="jt-faq-question">{faq.q}</h4>
                    <div className="jt-faq-chevron-icon">
                      <svg
                        width="14"
                        height="9"
                        viewBox="0 0 14 9"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M1 1l6 6 6-6" />
                      </svg>
                    </div>
                  </div>
                  <div className="jt-faq-answer-wrapper">
                    <p className="jt-faq-answer">{faq.a}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="jt-faq-ask-btn-container">
            <button className="jt-faq-ask-btn" onClick={openSupportChat}>
              Ask a Question
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </button>
          </div>
        </div>

      </div>
    );
  };

  const renderHelpPage = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcomingTrips = myBookings.filter(b => {
      const tripDate = parseBookingDate(b.date);
      tripDate.setHours(0, 0, 0, 0);
      return tripDate >= today;
    });
    const recentTrip = upcomingTrips.length > 0 ? upcomingTrips[0] : null;

    const saveFaqFeedback = (category, question, answer, feedbackVal) => {
      if (!loggedInUser) return;
      const feedbacks = JSON.parse(localStorage.getItem("jt_faq_feedback") || "[]");
      const existingIdx = feedbacks.findIndex(f => f.passengerMobile === loggedInUser.mobile && f.question === question);
      
      const newFb = {
        feedbackId: `fb-${Date.now()}`,
        passengerName: loggedInUser.fullName || "Unknown",
        passengerMobile: loggedInUser.mobile,
        passengerEmail: loggedInUser.email || "No Email",
        faqCategory: category,
        question: question,
        answer: answer,
        feedback: feedbackVal,
        timestamp: new Date().toLocaleString()
      };

      if (existingIdx > -1) {
        feedbacks[existingIdx] = newFb;
      } else {
        feedbacks.push(newFb);
      }
      localStorage.setItem("jt_faq_feedback", JSON.stringify(feedbacks));
    };

    const removeFaqFeedback = (question) => {
      if (!loggedInUser) return;
      const feedbacks = JSON.parse(localStorage.getItem("jt_faq_feedback") || "[]");
      const filtered = feedbacks.filter(f => !(f.passengerMobile === loggedInUser.mobile && f.question === question));
      localStorage.setItem("jt_faq_feedback", JSON.stringify(filtered));
    };

    const helpTopics = [
      { id: "booking", label: "Ticket Booking", icon: "ticket" },
      { id: "reschedule", label: "Ticket Reschedule / Cancellation", icon: "refresh" },
      { id: "cancellation", label: "Bus Cancellation", icon: "bus-cancel" },
      { id: "offers", label: "Offers", icon: "offers" },
      { id: "payments", label: "Payments & Refunds", icon: "payments" },
      { id: "wallet", label: "redBus wallet", icon: "wallet" },
      { id: "guarantee", label: "Refund Guarantee Program", icon: "shield" },
      { id: "other", label: "Other Queries", icon: "other" },
      { id: "rewards", label: "Trip Rewards", icon: "star" },
      { id: "routepass", label: "routePass", icon: "routepass" }
    ];

    const helpFaqsByTopic = {
      booking: [
        { q: "How to check the availability of buses?", a: "You can check bus availability easily by going to the 'Search Buses' tab in the navigation bar. Enter your source city, destination city, journey date, and click 'Search' to view all active runs." },
        { q: "Do I need to create an account to book bus tickets?", a: "Yes, you must be logged in to book tickets on Jagan Travels. Creating an account allows you to view your bookings, manage profiles, track refunds, and access your Jagan Travels Wallet." },
        { q: "Will I have to pay extra money for booking online tickets?", a: "No, all pricing on Jagan Travels is fully transparent. Any applicable taxes, convenience charges, or discount coupons are clearly itemized before you proceed to make your payment." }
      ],
      reschedule: [
        { q: "How to cancel a ticket?", a: "To cancel a ticket, navigate to the 'My Bookings' tab on the navigation bar, locate the upcoming booking card, and click the red 'Cancel Ticket' button. Confirm your choice, and the refund will be processed immediately." },
        { q: "Are there any cancellation charges levied when a bus ticket is canceled?", a: "Yes. Cancellations made more than 24 hours prior to departure are eligible for a 100% refund. Cancellations made between 12-24 hours are subject to a 50% cancellation fee. Cancellations under 12 hours are non-refundable." },
        { q: "How to reschedule a ticket?", a: "Currently, rescheduling is done by cancelling your existing ticket and booking a new one for your desired date. Refund terms will apply based on when the cancellation is made." }
      ],
      cancellation: [
        { q: "What happens if Jagan Travels cancels the bus?", a: "If your bus trip is cancelled by Jagan Travels due to unforeseen operational issues, weather, or road conditions, you will receive a 100% refund automatically credited to your original payment mode or Wallet." },
        { q: "Will I get alternative travel arrangements if a bus is cancelled?", a: "Yes, in case of cancellation, our customer support team will contact you to offer seats in the next available bus. If you do not prefer the alternative, a full refund will be processed." }
      ],
      offers: [
        { q: "How can I apply a discount coupon on my booking?", a: "During the booking checkout flow, you will see a 'Have a Coupon Code?' field. Enter the active promo code (e.g., WELCOME200) and click 'Apply' to instantly deduct the discount amount from your total fare." },
        { q: "Are there any active festive offers or bank discounts?", a: "Yes! We run regular promotional offers. Check our banners on the homepage or social media. We also offer 10% cashback for payments made via UPI and select credit cards." }
      ],
      payments: [
        { q: "What payment modes are accepted on the platform?", a: "We support a wide range of secure payment options, including UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards (Visa, Mastercard, RuPay), Netbanking, and Jagan Travels Wallet." },
        { q: "How long does it take to get my refund back?", a: "Refunds to your Jagan Travels Wallet are instant. For credit/debit cards or UPI accounts, it typically takes 3 to 7 working days for the bank to credit the refund amount back into your account." }
      ],
      wallet: [
        { q: "What is Jagan Travels Wallet?", a: "Jagan Travels Wallet is a digital store where you can receive instant refund credits and use them for booking future tickets. It makes checkout faster and avoids bank processing delays." },
        { q: "Can I transfer Wallet money back to my bank account?", a: "Refund credits added to your Wallet are non-transferable and can only be used for future bus bookings. Promotional wallet credits have an expiration period of 90 days." }
      ],
      guarantee: [
        { q: "What is the Refund Guarantee Program?", a: "It is an optional add-on during booking that guarantees a 100% refund on cancellations even at the last minute (up to 4 hours before departure) for a nominal fee. Look for the 'Refund Guarantee' option at checkout." },
        { q: "How do I claim a refund under this program?", a: "Simply cancel your ticket via the 'My Bookings' section. If you purchased the Refund Guarantee, the system will bypass the standard cancellation slab and credit 100% of the ticket fare." }
      ],
      other: [
        { q: "Is there any luggage limit for passengers?", a: "Yes, each passenger is allowed up to 20kg of personal luggage (up to two bags) free of charge. Heavy or commercial luggage will attract extra carriage charges payable at the boarding point." },
        { q: "Are pets allowed inside the bus?", a: "No, pets are not allowed inside passenger compartments to ensure the safety and hygiene of all travelers. Guide dogs for visually impaired passengers are permitted with prior notification." }
      ],
      rewards: [
        { q: "What is Jagan Travels Trip Rewards?", a: "Trip Rewards is our loyalty program. For every booking, you earn reward points based on the distance travelled. These points can be redeemed for exclusive discount vouchers on your future journeys." },
        { q: "How do I check my reward point balance?", a: "You can view your current reward point balance and redemption history directly under your Passenger Profile dropdown menu." }
      ],
      routepass: [
        { q: "What is the Jagan Travels Route Pass?", a: "Route Pass is a pre-paid subscription card for frequent commuters on specific routes (e.g., Chennai-Bangalore). It allows you to pre-purchase a bundle of trips at heavily discounted rates." },
        { q: "How long is a Route Pass valid?", a: "Each Route Pass is valid for a period of 180 days from the date of purchase. You can use it to book up to 10 trips on the designated route." }
      ]
    };

    const getTopicIcon = (iconName) => {
      const iconStyles = { strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
      switch (iconName) {
        case "ticket":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
            </svg>
          );
        case "refresh":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l.73-2.74" />
            </svg>
          );
        case "bus-cancel":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <circle cx="7" cy="19" r="2" />
              <circle cx="17" cy="19" r="2" />
              <path d="M6 16h12" />
              <path d="M10 8l4 4M14 8l-4 4" strokeWidth="2.5" />
            </svg>
          );
        case "offers":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          );
        case "payments":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <line x1="2" y1="10" x2="22" y2="10" />
            </svg>
          );
        case "wallet":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
              <path d="M4 6v12a2 2 0 0 0 2 2h14v-4" />
              <path d="M18 12a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4v-6z" />
            </svg>
          );
        case "shield":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M9 11l2 2 4-4" />
            </svg>
          );
        case "other":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          );
        case "star":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          );
        case "routepass":
          return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" {...iconStyles}>
              <path d="M18 11.5a6 6 0 0 1-6 6M6 12.5a6 6 0 0 0 6-6" />
              <circle cx="6" cy="12.5" r="1.5" />
              <circle cx="18" cy="11.5" r="1.5" />
              <path d="M22 2H2v20h20z" />
            </svg>
          );
        default:
          return null;
      }
    };

    return (
      <div className="jt-help-page-container" style={{
        display: "flex",
        background: "#ffffff",
        borderRadius: "24px",
        border: "1.5px solid #e2e8f0",
        minHeight: "700px",
        boxShadow: "0 15px 40px rgba(0, 0, 0, 0.05)",
        overflow: "hidden",
        width: "100%"
      }}>
        <div style={{
          width: "40%",
          padding: "24px",
          borderRight: "1.5px solid #e2e8f0",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          background: "#ffffff",
          textAlign: "left"
        }}>
          {helpSection === "main" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px", overflowY: "auto", flex: 1, paddingRight: "4px" }}>
              
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingBottom: "16px",
                borderBottom: "1.5px solid #f1f5f9"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHelpPage(false);
                      setSearched(false);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "#cf2e2e",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 0
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <span style={{ fontSize: "1.3rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Help</span>
                </div>
              </div>

              {recentTrip && (
                <div style={{
                  background: "#ffffff",
                  border: "1.5px solid #e2e8f0",
                  borderRadius: "16px",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.02)"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <div style={{ color: "#cf2e2e", background: "#ffebeb", padding: "4px", borderRadius: "6px", display: "flex", alignItems: "center" }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <rect x="3" y="4" width="18" height="12" rx="2" />
                          <circle cx="7" cy="19" r="2" />
                          <circle cx="17" cy="19" r="2" />
                        </svg>
                      </div>
                      <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "#64748b" }}>1 Passenger</span>
                    </div>
                    <span style={{ fontSize: "0.72rem", background: "#fef3c7", color: "#b45309", padding: "4px 8px", borderRadius: "6px", fontWeight: "800", textTransform: "uppercase" }}>
                      {recentTrip.status || "Confirmed"}
                    </span>
                  </div>
                  
                  <div style={{ borderBottom: "1px dashed #cbd5e1", paddingBottom: "10px" }}>
                    <h4 style={{ margin: "0 0 4px 0", fontSize: "1.05rem", fontWeight: "800", color: "#0f172a", fontFamily: "'Montserrat', sans-serif" }}>
                      {recentTrip.from} → {recentTrip.to}
                    </h4>
                    <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "600" }}>
                      Date: {recentTrip.date} | Seat: {recentTrip.seat}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8", marginTop: "2px" }}>
                      {recentTrip.busName}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(recentTrip.bookingId)}
                      style={{
                        flex: 1,
                        padding: "8px",
                        background: "#fee2e2",
                        color: "#ef4444",
                        border: "1px solid #fca5a5",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: "700",
                        cursor: "pointer",
                        transition: "0.2s"
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = "#ef4444"; e.currentTarget.style.color = "#ffffff"; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = "#fee2e2"; e.currentTarget.style.color = "#ef4444"; }}
                    >
                      Cancel Ticket
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBookingForDetail(recentTrip);
                      }}
                      style={{
                        flex: 1,
                        padding: "8px",
                        background: "#ffffff",
                        color: "#475569",
                        border: "1.5px solid #cbd5e1",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: "700",
                        cursor: "pointer",
                        transition: "0.2s"
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.borderColor = "#475569"; }}
                      onMouseOut={(e) => { e.currentTarget.style.borderColor = "#cbd5e1"; }}
                    >
                      View Ticket
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Recent issues</span>
                  <span 
                    style={{ fontSize: "0.78rem", fontWeight: "700", color: "#cf2e2e", cursor: "pointer" }} 
                    onClick={() => {
                      setHelpSection("issues");
                      setSelectedHelpCategory(null);
                      setSelectedHelpFaq(null);
                    }}
                  >
                    View all
                  </span>
                </div>
                <div 
                  onClick={() => {
                    setHelpSection("issues");
                    setSelectedHelpCategory(null);
                    setSelectedHelpFaq(null);
                  }}
                  style={{
                    background: "#ffffff",
                    border: "1.5px dashed #cbd5e1",
                    borderRadius: "16px",
                    padding: "24px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    textAlign: "center",
                    cursor: "pointer",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.borderColor = "#cf2e2e"; e.currentTarget.style.background = "#fff8f8"; }}
                  onMouseOut={(e) => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.background = "#ffffff"; }}
                >
                  <div style={{ color: "#94a3b8" }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                  </div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: "600" }}>No recent issues</span>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <span style={{ fontSize: "0.9rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>FAQ</span>
                <button
                  type="button"
                  onClick={() => {
                    setHelpSection("bus-faq");
                    setSelectedHelpCategory(null);
                    setSelectedHelpFaq(null);
                  }}
                  style={{
                    background: "#ffffff",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "16px",
                    padding: "16px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "16px",
                    transition: "all 0.2s",
                    width: "100%",
                    textAlign: "left"
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.borderColor = "#cf2e2e"; }}
                  onMouseOut={(e) => { e.currentTarget.style.borderColor = "#e2e8f0"; }}
                >
                  <div style={{ background: "#ffebeb", padding: "8px", borderRadius: "10px", color: "#cf2e2e", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <rect x="3" y="4" width="18" height="12" rx="2" />
                      <circle cx="7" cy="19" r="2" />
                      <circle cx="17" cy="19" r="2" />
                      <path d="M6 16h12" />
                    </svg>
                  </div>
                  <span style={{ fontSize: "0.88rem", fontWeight: "700", color: "#1e293b" }}>Bus FAQ</span>
                </button>
              </div>
            </div>
          )}

          {helpSection === "bus-faq" && selectedHelpCategory === null && (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px", flex: 1, overflow: "hidden" }}>
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                paddingBottom: "16px",
                borderBottom: "1.5px solid #f1f5f9"
              }}>
                <button
                  type="button"
                  onClick={() => setHelpSection("main")}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#cf2e2e",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                </button>
                <span style={{ fontSize: "1.2rem", fontWeight: "700", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Bus FAQ</span>
              </div>

              <div style={{
                display: "flex",
                flexDirection: "column",
                overflowY: "auto",
                flex: 1,
                maxHeight: "560px",
                paddingRight: "4px"
              }}>
                {helpTopics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => {
                      setSelectedHelpCategory(topic.id);
                      setSelectedHelpFaq(null);
                      setHelpFeedback(null);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "16px",
                      background: "#ffffff",
                      border: "none",
                      borderBottom: "1.5px solid #f1f5f9",
                      padding: "16px 8px",
                      width: "100%",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "all 0.15s ease"
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.background = "#fafafb"; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = "#ffffff"; }}
                  >
                    <div style={{ color: "#475569", display: "flex", alignItems: "center" }}>
                      {getTopicIcon(topic.icon)}
                    </div>
                    <span style={{
                      flex: 1,
                      fontSize: "0.95rem",
                      fontWeight: "600",
                      color: "#374151",
                      fontFamily: "'Inter', sans-serif"
                    }}>{topic.label}</span>
                    <div style={{ color: "#94a3b8", display: "flex", alignItems: "center" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 18l6-6-6-6"/></svg>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {helpSection === "bus-faq" && selectedHelpFaq !== null && (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedHelpFaq(null);
                  setHelpFeedback(null);
                }}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "0.85rem",
                  fontWeight: "700",
                  color: "#cf2e2e",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  textAlign: "left"
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                Back to FAQ List
              </button>

              <h3 style={{
                fontFamily: "'Montserrat', sans-serif",
                fontWeight: 800,
                fontSize: "1.15rem",
                color: "#1e293b",
                margin: "10px 0 0 0",
                lineHeight: "1.4"
              }}>
                {selectedHelpFaq.q}
              </h3>

              <p style={{
                fontSize: "0.9rem",
                color: "#475569",
                lineHeight: "1.6",
                margin: 0
              }}>
                {selectedHelpFaq.a}
              </p>

              <div style={{
                marginTop: "20px",
                borderTop: "1.5px solid #f1f5f9",
                paddingTop: "20px"
              }}>
                <span style={{
                  fontSize: "0.85rem",
                  fontWeight: "700",
                  color: "#64748b",
                  display: "block",
                  marginBottom: "12px"
                }}>
                  Was it helpful?
                </span>
                <div style={{ display: "flex", gap: "12px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (helpFeedback === "liked") {
                        setHelpFeedback(null);
                        removeFaqFeedback(selectedHelpFaq.q);
                      } else {
                        setHelpFeedback("liked");
                        saveFaqFeedback(selectedHelpCategory, selectedHelpFaq.q, selectedHelpFaq.a, "liked");
                        showAlert("Thank you for your feedback!");
                      }
                    }}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "20px",
                      border: "1.5px solid #cbd5e1",
                      background: helpFeedback === "liked" ? "#e6f4ea" : "#ffffff",
                      borderColor: helpFeedback === "liked" ? "#137333" : "#cbd5e1",
                      color: helpFeedback === "liked" ? "#137333" : "#64748b",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      transition: "all 0.2s ease"
                    }}
                    onMouseOver={(e) => {
                      if (helpFeedback !== "liked") {
                        e.currentTarget.style.borderColor = "#137333";
                        e.currentTarget.style.background = "#f4fbf7";
                        e.currentTarget.style.color = "#137333";
                      }
                    }}
                    onMouseOut={(e) => {
                      if (helpFeedback !== "liked") {
                        e.currentTarget.style.borderColor = "#cbd5e1";
                        e.currentTarget.style.background = "#ffffff";
                        e.currentTarget.style.color = "#64748b";
                      }
                    }}
                    title="Yes, helpful"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill={helpFeedback === "liked" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
                    </svg>
                    <span>Yes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (helpFeedback === "disliked") {
                        setHelpFeedback(null);
                        removeFaqFeedback(selectedHelpFaq.q);
                      } else {
                        setHelpFeedback("disliked");
                        saveFaqFeedback(selectedHelpCategory, selectedHelpFaq.q, selectedHelpFaq.a, "disliked");
                        showAlert("Thank you for your feedback! We will improve this article.");
                      }
                    }}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "20px",
                      border: "1.5px solid #cbd5e1",
                      background: helpFeedback === "disliked" ? "#fce8e6" : "#ffffff",
                      borderColor: helpFeedback === "disliked" ? "#c5221f" : "#cbd5e1",
                      color: helpFeedback === "disliked" ? "#c5221f" : "#64748b",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      transition: "all 0.2s ease"
                    }}
                    onMouseOver={(e) => {
                      if (helpFeedback !== "disliked") {
                        e.currentTarget.style.borderColor = "#c5221f";
                        e.currentTarget.style.background = "#fdf2f2";
                        e.currentTarget.style.color = "#c5221f";
                      }
                    }}
                    onMouseOut={(e) => {
                      if (helpFeedback !== "disliked") {
                        e.currentTarget.style.borderColor = "#cbd5e1";
                        e.currentTarget.style.background = "#ffffff";
                        e.currentTarget.style.color = "#64748b";
                      }
                    }}
                    title="No, not helpful"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill={helpFeedback === "disliked" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: "scaleY(-1)" }}>
                      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
                    </svg>
                    <span>No</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {helpSection === "bus-faq" && selectedHelpFaq === null && selectedHelpCategory !== null && (() => {
            const faqs = helpFaqsByTopic[selectedHelpCategory] || [];
            const categoryTitle = helpTopics.find(t => t.id === selectedHelpCategory)?.label || "FAQ Topic";
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px", flex: 1, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => setSelectedHelpCategory(null)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    fontSize: "0.85rem",
                    fontWeight: "700",
                    color: "#cf2e2e",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  Bus FAQ
                </button>

                <h3 style={{ margin: "10px 0 4px 0", fontSize: "1.1rem", fontWeight: "800", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>{categoryTitle}</h3>

                <div className="jt-faq-list" style={{ display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto", maxHeight: "450px" }}>
                  {faqs.map((faq, idx) => (
                    <div
                      key={idx}
                      className="jt-faq-item"
                      onClick={() => {
                        setSelectedHelpFaq(faq);
                        const feedbacks = JSON.parse(localStorage.getItem("jt_faq_feedback") || "[]");
                        const existing = feedbacks.find(f => f.passengerMobile === loggedInUser.mobile && f.question === faq.q);
                        setHelpFeedback(existing ? existing.feedback : null);
                      }}
                      style={{
                        padding: "16px 8px",
                        borderBottom: "1.5px solid #f1f5f9",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        cursor: "pointer",
                        borderRadius: "8px",
                        transition: "0.2s"
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = "#f8fafc"; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = "transparent"; }}
                    >
                      <h4 className="jt-faq-question" style={{ fontSize: "0.92rem", fontWeight: "600", color: "#374151", margin: 0, paddingRight: "10px", lineHeight: "1.4" }}>{faq.q}</h4>
                      <div style={{ color: "#94a3b8", display: "flex", alignItems: "center" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 18l6-6-6-6"/></svg>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {helpSection === "issues" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px", flex: 1 }}>
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                paddingBottom: "16px",
                borderBottom: "1.5px solid #f1f5f9"
              }}>
                <button
                  type="button"
                  onClick={() => setHelpSection("main")}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#cf2e2e",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M19 12H5M12 19l-7-7 7-7"/>
                  </svg>
                </button>
                <span style={{ fontSize: "1.2rem", fontWeight: "700", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Issues</span>
              </div>

              <div style={{
                background: "#ffffff",
                border: "1.5px solid #cbd5e1",
                borderRadius: "12px",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.02)",
                textAlign: "left"
              }}>
                <span style={{ fontSize: "0.95rem", color: "#1e293b", fontWeight: "600", fontFamily: "'Inter', sans-serif", lineHeight: "1.5" }}>
                  No previous cases found. Raise a new complaint for assistance.
                </span>
              </div>
            </div>
          )}

        </div>

        <div style={{
          flex: 1,
          background: "#d84e55",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px",
          color: "#ffffff",
          textAlign: "center",
          boxSizing: "border-box"
        }}>
          <h1 style={{
            fontSize: "2.3rem",
            fontWeight: "700",
            marginBottom: "24px",
            marginTop: 0,
            fontFamily: "'Montserrat', sans-serif",
            letterSpacing: "0.5px"
          }}>Jagan Travels Help</h1>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <img 
              src={customerSupportImage} 
              alt="Jagan Travels Customer Support" 
              style={{ 
                width: "100%",
                maxWidth: "680px", 
                height: "auto", 
                borderRadius: "16px", 
                boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
                objectFit: "contain"
              }} 
            />
          </div>
        </div>
      </div>
    );
  };

  const renderAboutPage = () => {
    return (
      <div className="jt-about-page-container" style={{ background: "#ffffff", padding: "45px 30px", borderRadius: "24px", border: "1.5px solid #e2e8f0", boxShadow: "0 20px 40px rgba(0,0,0,0.04)" }}>
        
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: "2.3rem", color: "#1e293b", margin: "0 0 10px 0" }}>About Jagan Travels</h2>
          <p style={{ fontSize: "1.1rem", color: "#64748b", margin: 0, fontWeight: 500 }}>
            Redefining Luxury & Comfort in Bus Transportation Since 2012
          </p>
          <div style={{ width: "60px", height: "4px", background: "#cf2e2e", margin: "20px auto 0 auto", borderRadius: "2px" }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "40px", marginBottom: "50px" }}>
       
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "20px" }}>
            <h3 style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.45rem", color: "#0f172a", margin: 0 }}>
              South India's Most Trusted Bus Network
            </h3>
            <p style={{ fontSize: "0.95rem", lineHeight: "1.7", color: "#475569", margin: 0 }}>
              At Jagan Travels, we are committed to providing the safest and most comfortable travel experience for our passengers. Over the last decade, we have grown from a small regional operator to a massive network connecting key cities including Chennai, Bangalore, Coimbatore, Madurai, Hyderabad, and Salem.
            </p>
            <p style={{ fontSize: "0.95rem", lineHeight: "1.7", color: "#475569", margin: 0 }}>
              Our modern fleet of Volvo 9600 SLX sleepers and Scania Primo seating coaches are equipped with state-of-the-art safety mechanisms, live GPS tracking, Assured Lady Safety features, CCTV monitoring, and premium passenger amenities to make your travel seamless.
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ background: "#f8fafc", padding: "24px", borderRadius: "16px", border: "1.5px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
                <div style={{ background: "#ffebeb", color: "#cf2e2e", width: "40px", height: "40px", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800" }}>
                  ★
                </div>
                <h4 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 700, color: "#1e293b" }}>Punctuality Assured</h4>
              </div>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: "1.6" }}>
                We understand the value of your time. Our schedules are monitored continuously to ensure a track record of 99% on-time arrivals and departures across South India.
              </p>
            </div>

            <div style={{ background: "#f8fafc", padding: "24px", borderRadius: "16px", border: "1.5px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
                <div style={{ background: "#ecfdf5", color: "#059669", width: "40px", height: "40px", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800" }}>
                  ✓
                </div>
                <h4 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 700, color: "#1e293b" }}>Lady Passenger Safety</h4>
              </div>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: "1.6" }}>
                We enforce the strict double-seat lady safety constraint. When a female passenger reserves a seat, the adjacent seat is automatically restricted to women only, ensuring peace of mind.
              </p>
            </div>
          </div>
        </div>

        <div style={{ background: "#111827", color: "#ffffff", padding: "40px 30px", borderRadius: "20px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "30px", textAlign: "center", marginBottom: "50px" }}>
          <div>
            <div style={{ fontSize: "2.3rem", fontWeight: "900", color: "#cf2e2e", fontFamily: "'Montserrat', sans-serif" }}>10M+</div>
            <div style={{ fontSize: "0.85rem", color: "#9ca3af", marginTop: "4px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>Happy Journeys</div>
          </div>
          <div>
            <div style={{ fontSize: "2.3rem", fontWeight: "900", color: "#cf2e2e", fontFamily: "'Montserrat', sans-serif" }}>200+</div>
            <div style={{ fontSize: "0.85rem", color: "#9ca3af", marginTop: "4px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>Modern Buses</div>
          </div>
          <div>
            <div style={{ fontSize: "2.3rem", fontWeight: "900", color: "#cf2e2e", fontFamily: "'Montserrat', sans-serif" }}>50+</div>
            <div style={{ fontSize: "0.85rem", color: "#9ca3af", marginTop: "4px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>Routes Connected</div>
          </div>
          <div>
            <div style={{ fontSize: "2.3rem", fontWeight: "900", color: "#cf2e2e", fontFamily: "'Montserrat', sans-serif" }}>4.8★</div>
            <div style={{ fontSize: "0.85rem", color: "#9ca3af", marginTop: "4px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>Average Rating</div>
          </div>
        </div>

        <div style={{ textAlign: "center" }}>
          <button
            type="button"
            onClick={() => {
              setShowAboutPage(false);
              setSearched(false);
              setSelectedBusForSeats(null);
              setShowBookingsPage(false);
            }}
            style={{ padding: "14px 32px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "12px", fontWeight: "700", fontSize: "1rem", cursor: "pointer", transition: "0.2s", boxShadow: "0 4px 15px rgba(207,46,46,0.3)" }}
            onMouseOver={e => e.currentTarget.style.transform = "translateY(-2px)"}
            onMouseOut={e => e.currentTarget.style.transform = "none"}
          >
            Search Buses Now
          </button>
        </div>
      </div>
    );
  };

  const renderAdminPage = () => {
    return <AdminDashboard showAlert={showAlert} />;
  };

  const renderFooter = () => {
    return (
      <footer className="jt-footer">
        <div className="jt-footer-container">
          <div className="jt-footer-grid">
            {/* Column 1: About */}
            <div className="jt-footer-col">
              <span className="jt-footer-logo">JAGAN TRAVELS</span>
              <p className="jt-footer-about">
                South India's premier bus service provider. Enjoy comfortable, punctual, and safe journeys across 50+ major routes with our modern fleet of Volvo Multi-Axle and Scania Primo buses.
              </p>
              <div className="jt-footer-socials">
                <a href="#facebook" className="jt-social-link" onClick={(e) => e.preventDefault()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
                </a>
                <a href="#twitter" className="jt-social-link" onClick={(e) => e.preventDefault()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"/></svg>
                </a>
                <a href="#instagram" className="jt-social-link" onClick={(e) => e.preventDefault()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
                </a>
                <a href="#linkedin" className="jt-social-link" onClick={(e) => e.preventDefault()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>
                </a>
              </div>
            </div>

            <div className="jt-footer-col">
              <h4>Quick Links</h4>
              <ul className="jt-footer-links">
                <li><a href="#home" onClick={(e) => { e.preventDefault(); setSelectedBusForSeats(null); setSearched(false); setShowBookingsPage(false); setShowAllBookingsPage(false); setSearchBookingId(""); setSearchBookingEmail(""); setSearchedBookingTicket(null); }}>Home</a></li>
                <li><a href="#search" onClick={(e) => { e.preventDefault(); setSelectedBusForSeats(null); setSearched(true); setShowBookingsPage(false); setShowAllBookingsPage(false); setSearchBookingId(""); setSearchBookingEmail(""); setSearchedBookingTicket(null); }}>Search Buses</a></li>
                <li><a href="#mybookings" onClick={(e) => { e.preventDefault(); setSelectedBusForSeats(null); setShowBookingsPage(false); setShowAllBookingsPage(true); setSearchBookingId(""); setSearchBookingEmail(""); setSearchedBookingTicket(null); }}>My Bookings</a></li>
                <li><a href="#bookings" onClick={(e) => { e.preventDefault(); setSelectedBusForSeats(null); setShowBookingsPage(true); setShowAllBookingsPage(false); setSearchBookingId(""); setSearchBookingEmail(""); setSearchedBookingTicket(null); }}>Manage Bookings</a></li>
                <li><a href="#about" onClick={(e) => { e.preventDefault(); setSelectedBusForSeats(null); setShowAboutPage(true); setSearched(false); setShowBookingsPage(false); setShowAllBookingsPage(false); setSearchBookingId(""); setSearchBookingEmail(""); setSearchedBookingTicket(null); }}>About Us</a></li>
              </ul>
            </div>

            <div className="jt-footer-col">
              <h4>Top Routes</h4>
              <ul className="jt-footer-links">
                <li><a href="#route" onClick={(e) => { e.preventDefault(); setSearchParams({ from: "Chennai", to: "Bangalore", date: searchParams.date }); }}>Chennai → Bangalore</a></li>
                <li><a href="#route" onClick={(e) => { e.preventDefault(); setSearchParams({ from: "Bangalore", to: "Chennai", date: searchParams.date }); }}>Bangalore → Chennai</a></li>
                <li><a href="#route" onClick={(e) => { e.preventDefault(); setSearchParams({ from: "Chennai", to: "Coimbatore", date: searchParams.date }); }}>Chennai → Coimbatore</a></li>
                <li><a href="#route" onClick={(e) => { e.preventDefault(); setSearchParams({ from: "Madurai", to: "Chennai", date: searchParams.date }); }}>Madurai → Chennai</a></li>
              </ul>
            </div>

            <div className="jt-footer-col">
              <h4>Contact Us</h4>
              <ul className="jt-footer-contact">
                <li>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                  <span>+91 9347274151</span>
                </li>
                <li>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                  <span>info@jagantravels.com</span>
                </li>
                <li>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  <span>Koyambedu Terminus, Chennai, TN</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="jt-footer-bottom">
            <p>&copy; {new Date().getFullYear()} Jagan Travels. All Rights Reserved.</p>
            <div className="jt-footer-meta-links">
              <a href="#privacy" onClick={(e) => e.preventDefault()}>Privacy Policy</a>
              <span className="jt-footer-dot">·</span>
              <a href="#terms" onClick={(e) => e.preventDefault()}>Terms & Conditions</a>
            </div>
          </div>
        </div>
      </footer>
    );
  };

  const renderSnapchatStoryModal = () => {
    if (!selectedStory) return null;

    const mediaList = selectedStory.uploadedImages || [];
    if (mediaList.length === 0) return null;

    const currentMedia = mediaList[currentStoryIndex];
    if (!currentMedia) return null;

    const isVideo = currentMedia.startsWith("data:video/");

    return (
      <div 
        className="jt-modal-overlay" 
        style={{
          position: "fixed", 
          top: 0, 
          left: 0, 
          width: "100vw", 
          height: "100vh", 
          background: "rgba(15, 23, 42, 0.95)", 
          backdropFilter: "blur(12px)", 
          display: "flex", 
          alignItems: "center", 
          justifyContent: "center", 
          zIndex: 999999
        }}
      >
        <div style={{
          aspectRatio: "9/16",
          width: "90%",
          maxWidth: "450px",
          height: "90%",
          maxHeight: "800px",
          background: "#000000",
          borderRadius: "24px",
          overflow: "hidden",
          position: "relative",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between"
        }}>
          {/* Media Display */}
          <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", zIndex: 1 }}>
            {isVideo ? (
              <video 
                key={currentMedia}
                src={currentMedia} 
                style={{ width: "100%", height: "100%", objectFit: "contain" }} 
                autoPlay 
                muted 
                playsInline 
              />
            ) : (
              <img 
                src={currentMedia} 
                style={{ width: "100%", height: "100%", objectFit: "contain" }} 
                alt="Snap Memory" 
              />
            )}
          </div>

          {/* Left / Right Tap Regions */}
          <div 
            onClick={handlePrevStorySlide}
            style={{ position: "absolute", top: "15%", bottom: "20%", left: 0, width: "30%", zIndex: 20, cursor: "pointer" }} 
            title="Previous"
          />
          <div 
            onClick={handleNextStorySlide}
            style={{ position: "absolute", top: "15%", bottom: "20%", right: 0, width: "70%", zIndex: 20, cursor: "pointer" }} 
            title="Next"
          />

          {/* Top Controls Overlay */}
          <div style={{ 
            position: "relative", 
            zIndex: 30, 
            background: "linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)", 
            padding: "16px",
            color: "#ffffff"
          }}>
            {/* Progress Bars */}
            <div style={{ display: "flex", gap: "6px", marginBottom: "16px" }}>
              {mediaList.map((_, idx) => {
                let fillWidth = "0%";
                if (idx < currentStoryIndex) fillWidth = "100%";
                else if (idx === currentStoryIndex) fillWidth = `${storyProgress}%`;

                return (
                  <div 
                    key={idx} 
                    style={{ 
                      flex: 1, 
                      height: "4px", 
                      background: "rgba(255, 255, 255, 0.3)", 
                      borderRadius: "2px", 
                      overflow: "hidden" 
                    }}
                  >
                    <div 
                      style={{ 
                        height: "100%", 
                        background: "#ffffff", 
                        width: fillWidth, 
                        transition: idx === currentStoryIndex ? "width 0.1s linear" : "none" 
                      }} 
                    />
                  </div>
                );
              })}
            </div>

            {/* Story Header (Info + Close) */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h4 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.05rem", textShadow: "0 2px 4px rgba(0,0,0,0.5)", display: "flex", alignItems: "center", gap: "6px" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  {selectedStory.route}
                </h4>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.75rem", fontWeight: "700", opacity: 0.9, textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>
                  {getRelativeTime(selectedStory.journeyDate)}
                </p>
              </div>

              <button 
                type="button" 
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedStory(null);
                  setCurrentStoryIndex(0);
                  setStoryProgress(0);
                }}
                style={{ 
                  background: "rgba(0,0,0,0.5)", 
                  border: "1px solid rgba(255,255,255,0.2)", 
                  borderRadius: "50%", 
                  width: "32px", 
                  height: "32px", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  color: "#ffffff", 
                  cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseOver={(e) => e.currentTarget.style.background = "rgba(207, 46, 46, 0.8)"}
                onMouseOut={(e) => e.currentTarget.style.background = "rgba(0,0,0,0.5)"}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>

          {/* Bottom Details Overlay */}
          <div style={{ 
            position: "relative", 
            zIndex: 30, 
            background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.4) 60%, rgba(0,0,0,0) 100%)", 
            padding: "24px 16px 16px 16px",
            color: "#ffffff",
            display: "flex",
            flexDirection: "column",
            gap: "12px"
          }}>
            {/* Description Text */}
            {selectedStory.text && (
              <p style={{ 
                margin: 0, 
                fontSize: "0.95rem", 
                fontWeight: "600", 
                lineHeight: "1.4", 
                textShadow: "0 1px 3px rgba(0,0,0,0.8)",
                background: "rgba(0, 0, 0, 0.4)",
                padding: "10px 12px",
                borderRadius: "10px",
                borderLeft: "3.5px solid #cf2e2e"
              }}>
                {selectedStory.text}
              </p>
            )}

            {/* Tags */}
            {selectedStory.tags && selectedStory.tags.length > 0 && (
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {selectedStory.tags.map((tag, idx) => (
                  <span 
                    key={idx} 
                    style={{ 
                      fontSize: "0.75rem", 
                      fontWeight: "700", 
                      background: "rgba(207, 46, 46, 0.25)", 
                      color: "#ff8a8a", 
                      border: "1px solid rgba(207, 46, 46, 0.4)",
                      padding: "4px 10px", 
                      borderRadius: "100px" 
                    }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Navigate to Full Memory Book Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedStory(null);
                setCurrentStoryIndex(0);
                setStoryProgress(0);
                
                console.log("Story:", selectedStory);

                let validBookingId = selectedStory.bookingId;
                if (!validBookingId) {
                  const relatedBooking = myBookings.find(b => String(b.id) === String(selectedStory.id) || String(b.bookingId) === String(selectedStory.id));
                  if (relatedBooking) validBookingId = relatedBooking.bookingId;
                }

                navigate(`/travel-memory/${validBookingId}`);
              }}
              style={{
                width: "100%",
                padding: "12px",
                background: "#cf2e2e",
                border: "none",
                borderRadius: "12px",
                color: "#ffffff",
                fontWeight: "800",
                fontSize: "0.9rem",
                fontFamily: "'Montserrat', sans-serif",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(207, 46, 46, 0.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                marginTop: "4px",
                transition: "transform 0.15s, background 0.15s"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.transform = "translateY(-1px)";
                e.currentTarget.style.background = "#b02525";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.transform = "none";
                e.currentTarget.style.background = "#cf2e2e";
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20M4 19.5V3.5A2.5 2.5 0 0 1 6.5 1h12.5a2.5 2.5 0 0 1 2.5 2.5V9" strokeLinecap="round" strokeLinejoin="round"/></svg>
              Open Full Diary Book
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!loggedInUser) return null;

  if (selectedBusForSeats) {
    return renderSeatSelectionPage(selectedBusForSeats);
  }

  return (
    <div className="jt-dashboard-page">
    
      {!showAdminPage && (
        <div className="jt-dash-header">
          <div 
            className="jt-dash-logo"
            style={{ cursor: "pointer" }}
            onClick={() => {
              setSelectedBusForSeats(null);
              setSearched(false);
              setShowBookingsPage(false);
              setShowAllBookingsPage(false);
              setShowProfilePage(false);
              setShowBookingsDropdown(false);
              setShowProfileDropdown(false);
              setShowAboutPage(false);
              if ((loggedInUser?.role || "").toLowerCase() === "admin") {
                setShowAdminPage(true);
              } else {
                setShowAdminPage(false);
              }
              setShowHelpPage(false);
              setReschedulingOldBooking(null);
              setSearchBookingId("");
              setSearchBookingEmail("");
              setSearchedBookingTicket(null);
            }}
          >
            <span className="jt-logo-main">JAGAN TRAVELS</span>
            <span className="jt-logo-sub">YOUR JOURNEY · OUR PRIDE</span>
          </div>

          <div className="jt-dash-nav-links">
            {loggedInUser?.role === "admin" ? (
              <span className="jt-nav-link active" style={{ cursor: "default", background: "#cf2e2e", boxShadow: "0 4px 14px rgba(207, 46, 46, 0.3)" }}>Admin Control Dashboard</span>
            ) : (
              <>
                <button 
                  type="button" 
                  className={`jt-nav-link ${(!searched && !selectedBusForSeats && !showBookingsPage && !showAboutPage && !showAllBookingsPage && !showProfilePage && !showAdminPage && !showHelpPage) ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setSearched(false);
                    setShowBookingsPage(false);
                    setShowAllBookingsPage(false);
                    setShowProfilePage(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(false);
                    setShowAdminPage(false);
                    setShowHelpPage(false);
                    setReschedulingOldBooking(null);
                    setSearchBookingId("");
                    setSearchBookingEmail("");
                    setSearchedBookingTicket(null);
                  }}
                >
                  Home
                </button>
                <button 
                  type="button" 
                  className={`jt-nav-link ${(searched && !selectedBusForSeats && !showBookingsPage && !showAboutPage && !showAllBookingsPage && !showProfilePage && !showAdminPage && !showHelpPage) ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setSearched(true);
                    setShowBookingsPage(false);
                    setShowAllBookingsPage(false);
                    setShowProfilePage(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(false);
                    setShowAdminPage(false);
                    setShowHelpPage(false);
                    setReschedulingOldBooking(null);
                    setSearchBookingId("");
                    setSearchBookingEmail("");
                    setSearchedBookingTicket(null);
                  }}
                >
                  Search Buses
                </button>
                <button 
                  type="button" 
                  className={`jt-nav-link ${(showAllBookingsPage && !showAboutPage && !showProfilePage && !showAdminPage && !showHelpPage) ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setShowBookingsPage(false);
                    setShowAllBookingsPage(true);
                    setShowProfilePage(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(false);
                    setShowAdminPage(false);
                    setShowHelpPage(false);
                    setReschedulingOldBooking(null);
                    setSearchBookingId("");
                    setSearchBookingEmail("");
                    setSearchedBookingTicket(null);
                  }}
                >
                  My Bookings
                </button>

                <button 
                  type="button" 
                  className={`jt-nav-link ${(showBookingsPage && !showAboutPage && !showProfilePage && !showAdminPage && !showHelpPage) ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setShowBookingsPage(true);
                    setShowAllBookingsPage(false);
                    setShowProfilePage(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(false);
                    setShowAdminPage(false);
                    setShowHelpPage(false);
                    setReschedulingOldBooking(null);
                    setSearchBookingId("");
                    setSearchBookingEmail("");
                    setSearchedBookingTicket(null);
                  }}
                >
                  Manage Bookings
                </button>
                <button 
                  type="button" 
                  className={`jt-nav-link ${(showAboutPage && !showProfilePage && !showAdminPage && !showHelpPage) ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setShowBookingsPage(false);
                    setShowAllBookingsPage(false);
                    setShowProfilePage(false);
                    setSearched(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(true);
                    setShowAdminPage(false);
                    setShowHelpPage(false);
                    setSearchBookingId("");
                    setReschedulingOldBooking(null);
                    setSearchBookingEmail("");
                    setSearchedBookingTicket(null);
                  }}
                >
                  About Us
                </button>
              </>
            )}
          </div>

          <div className="jt-header-controls">
            {loggedInUser?.role === "admin" ? (
              <button 
                type="button" 
                className="jt-logout-btn-dropdown" 
                onClick={handleLogout}
                style={{ padding: "10px 20px", borderRadius: "8px", fontSize: "0.9rem", fontWeight: "700", background: "#cf2e2e", color: "#fff", border: "none", cursor: "pointer" }}
              >
                Log Out
              </button>
            ) : (
              <>
                {(() => {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const upcomingCount = (myBookings || []).filter(b => {
                    const tripDate = parseBookingDate(b.date);
                    tripDate.setHours(0, 0, 0, 0);
                    return tripDate >= today;
                  }).length;

                  return (
                    <button
                      className={`jt-action-icon-btn${showBookingsDropdown ? " active" : ""}`}
                      onClick={toggleBookings}
                      title="My Bookings"
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
                        <path d="M12 5v14" strokeDasharray="3 3" />
                      </svg>
                      {upcomingCount > 0 && (
                        <span className="jt-badge-count">{upcomingCount}</span>
                      )}
                    </button>
                  );
                })()}

                {(() => {
                  const unreadCount = (notifications || []).filter(n => n.unread).length;
                  return (
                    <div style={{ position: "relative", display: "inline-block" }}>
                      <button
                        className={`jt-action-icon-btn${showNotificationsDropdown ? " active" : ""}`}
                        onClick={() => {
                          setShowNotificationsDropdown(!showNotificationsDropdown);
                          setShowBookingsDropdown(false);
                          setShowProfileDropdown(false);
                          
                          if (!showNotificationsDropdown && unreadCount > 0) {
                            const readNotifs = (notifications || []).map(n => ({ ...n, unread: false }));
                            setNotifications(readNotifs);
                            const mobileKey = getUserMobile(loggedInUser);
                            localStorage.setItem(`jt_passenger_notifications_${mobileKey}`, JSON.stringify(readNotifs));
                          }
                        }}
                        title="Notifications"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                        </svg>
                        {unreadCount > 0 && (
                          <span className="jt-badge-count" style={{ background: "#cf2e2e" }}>{unreadCount}</span>
                        )}
                      </button>
                      
                      {showNotificationsDropdown && (
                        <div className="jt-dropdown-panel" style={{
                          position: "absolute",
                          right: 0,
                          top: "45px",
                          width: "320px",
                          background: "#ffffff",
                          border: "1.5px solid #e2e8f0",
                          borderRadius: "16px",
                          padding: "16px",
                          boxShadow: "0 10px 25px rgba(0,0,0,0.1)",
                          zIndex: 1000,
                          textAlign: "left"
                        }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                            <span style={{ fontWeight: "800", fontSize: "0.9rem", color: "#1e293b", fontFamily: "'Montserrat', sans-serif" }}>Notifications</span>
                            {(notifications || []).length > 0 && (
                              <span 
                                style={{ fontSize: "0.75rem", fontWeight: "700", color: "#cf2e2e", cursor: "pointer" }}
                                onClick={() => {
                                  setNotifications([]);
                                  const mobileKey = getUserMobile(loggedInUser);
                                  localStorage.setItem(`jt_passenger_notifications_${mobileKey}`, JSON.stringify([]));
                                }}
                              >
                                Clear all
                              </span>
                            )}
                          </div>
                          
                          <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "260px", overflowY: "auto" }}>
                            {(!notifications || notifications.length === 0) ? (
                              <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontSize: "0.8rem" }}>
                                No notifications yet.
                              </div>
                            ) : (
                              (notifications || []).map((n) => (
                              <div 
                                key={n.id} 
                                style={{ display: "flex", gap: "10px", padding: "10px", borderRadius: "10px", background: n.unread ? "#fff5f5" : "transparent", borderBottom: "1px solid #f1f5f9", cursor: "pointer", alignItems: "flex-start" }}
                                onClick={() => {
                                   if (n.title && n.title.includes("Refund Completed")) {
                                     const amountMatch = n.body ? n.body.match(/Refund Amount:\s*₹?\s*(\d+)/i) : null;
                                     const amt = amountMatch ? parseInt(amountMatch[1], 10) : 1250;
                                     setRefundSuccessData({ amount: amt });
                                     setShowNotificationsDropdown(false);
                                     return;
                                   }

                                   if (n.title && (n.title.includes("Driver Assigned") || n.title.includes("Driver Assignment Updated") || n.title.includes("Driver"))) {
                                     setSelectedNotificationForDetail(n);
                                     setShowNotificationsDropdown(false);
                                     return;
                                   }

                                  const mobileKey = getUserMobile(loggedInUser);
                                  const freshBookings = JSON.parse(localStorage.getItem(`jt_bookings_${mobileKey}`) || "[]");
                                  setMyBookings(freshBookings);

                                  let targetBooking = null;
                                  if (n.bookingId) {
                                    targetBooking = freshBookings.find(bk => bk.bookingId === n.bookingId);
                                  } else if (n.title && n.title.includes("Cancelled")) {
                                    targetBooking = freshBookings.find(bk => 
                                      bk.status === "AdminCancelled" && 
                                      n.body && n.body.includes(bk.busName) && 
                                      n.body.includes(bk.date)
                                    );
                                  }
                                  
                                  if (targetBooking) {
                                    if (n.title && n.title.includes("Cancelled")) {
                                      targetBooking.status = "AdminCancelled";
                                      const reasonMatch = n.body ? n.body.match(/Reason:\s*([^.]+)/i) : null;
                                      targetBooking.adminCancelReason = reasonMatch ? reasonMatch[1].trim() : "Operational adjustments";
                                      // Check if already refunded or rescheduled
                                      const mKey = getUserMobile(loggedInUser);
                                      const refundedIds = JSON.parse(localStorage.getItem(`jt_refunded_bookings_${mKey}`) || "[]");
                                      const rescheduledIds = JSON.parse(localStorage.getItem(`jt_rescheduled_bookings_${mKey}`) || "[]");
                                      if (refundedIds.includes(targetBooking.bookingId)) {
                                        targetBooking.refundDone = true;
                                      }
                                      if (rescheduledIds.includes(targetBooking.bookingId)) {
                                        targetBooking.isRescheduled = true;
                                      }
                                    }
                                    setSelectedBookingForDetail(targetBooking);
                                    setShowNotificationsDropdown(false);
                                  } else if (n.title && n.title.includes("Cancelled")) {
                                    // Booking removed (refunded/rescheduled) — check which action was taken
                                    const mKey = getUserMobile(loggedInUser);
                                    const refundedIds = JSON.parse(localStorage.getItem(`jt_refunded_bookings_${mKey}`) || "[]");
                                    const rescheduledIds = JSON.parse(localStorage.getItem(`jt_rescheduled_bookings_${mKey}`) || "[]");
                                    const bookingIdInNotif = n.bookingId;
                                    if (bookingIdInNotif && refundedIds.includes(bookingIdInNotif)) {
                                      showAlert("✅ Your refund for this trip has already been processed. Amount will be credited in 5-7 business days.");
                                    } else if (bookingIdInNotif && rescheduledIds.includes(bookingIdInNotif)) {
                                      showAlert("✅ Your ticket has already been rescheduled successfully.");
                                    } else {
                                      showAlert("✅ This booking has already been rescheduled or refunded.");
                                    }
                                  } else if (n.title && (n.title.includes("Admin") || n.title.includes("reply") || n.title.includes("Message"))) {
                                    openSupportChat();
                                    setShowNotificationsDropdown(false);
                                  } else {
                                    setSelectedNotificationForDetail(n);
                                    setShowNotificationsDropdown(false);
                                  }
                                }}
                              >
                                <div style={{ flexShrink: 0, marginTop: "2px" }}>
                                  {n.title && n.title.includes("Refund") ? (
                                    <div style={{ width: "24px", height: "24px", borderRadius: "50%", background: "#ecfdf5", border: "1px solid #a7f3d0", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <line x1="12" y1="1" x2="12" y2="23"></line>
                                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                                      </svg>
                                    </div>
                                  ) : n.title && n.title.includes("Cancelled") ? (
                                    <div style={{ width: "24px", height: "24px", borderRadius: "50%", background: "#fef2f2", border: "1px solid #fecaca", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="10"></circle>
                                        <line x1="12" y1="8" x2="12" y2="12"></line>
                                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                                      </svg>
                                    </div>
                                  ) : (
                                    <div style={{ width: "24px", height: "24px", borderRadius: "50%", background: "#f0f4ff", border: "1px solid #c7d2fe", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                                      </svg>
                                    </div>
                                  )}
                                </div>

                                <div style={{ flexGrow: 1, display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                                    <span style={{ fontWeight: "800", fontSize: "0.82rem", color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                      {n.title ? n.title.replace(/[\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDC00-\uDFFF]/g, '').trim() : "Notification"}
                                    </span>
                                    <span style={{ fontSize: "0.65rem", color: "#94a3b8", flexShrink: 0, marginLeft: "8px" }}>{n.timestamp ? n.timestamp.split(",")[0] : ""}</span>
                                  </div>
                                  <span style={{ fontSize: "0.78rem", color: "#475569", lineHeight: "1.4", wordBreak: "break-word", whiteSpace: "pre-line" }}>{n.body || n.text || ""}</span>
                                </div>
                              </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <button
                  className={`jt-action-icon-btn${showHelpPage ? " active" : ""}`}
                  onClick={() => {
                    setSelectedBusForSeats(null);
                    setShowBookingsPage(false);
                    setShowAllBookingsPage(false);
                    setShowProfilePage(false);
                    setSearched(false);
                    setShowBookingsDropdown(false);
                    setShowProfileDropdown(false);
                    setShowAboutPage(false);
                    setShowAdminPage(false);
                    setShowHelpPage(true);
                    setSelectedHelpCategory(null);
                    setExpandedHelpFaqIndex(null);
                    setSelectedHelpFaq(null);
                    setHelpFeedback(null);
                    setHelpSection("main");
                  }}
                  title="Help Center"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                    <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                  </svg>
                </button>

                <button
                  className={`jt-action-icon-btn${showProfileDropdown ? " active" : ""}`}
                  onClick={toggleProfile}
                  title="Passenger Profile"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </button>

                {showProfileDropdown && (
                  <div className="jt-dropdown-panel" style={{ width: "220px", padding: "12px", borderRadius: "12px", boxShadow: "0 10px 25px rgba(0,0,0,0.1)" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <button 
                        type="button"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          borderRadius: "8px",
                          fontSize: "0.9rem",
                          fontWeight: "600",
                          color: "#374151",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          transition: "0.2s"
                        }}
                        onClick={() => {
                          setShowProfileDropdown(false);
                          setSelectedBusForSeats(null);
                          setSearched(false);
                          setShowBookingsPage(false);
                          setShowAllBookingsPage(false);
                          setReschedulingOldBooking(null);
                          setShowAboutPage(false);
                          setShowProfilePage(true);
                          setProfileSidebarTab("profile");
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                          <circle cx="12" cy="7" r="4"/>
                        </svg>
                        My Profile
                      </button>
                      <button 
                        type="button"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          borderRadius: "8px",
                          fontSize: "0.9rem",
                          fontWeight: "600",
                          color: "#374151",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          transition: "0.2s"
                        }}
                        onClick={() => {
                          setShowProfileDropdown(false);
                          setSelectedBusForSeats(null);
                          setSearched(false);
                          setShowBookingsPage(false);
                          setShowAllBookingsPage(false);
                          setReschedulingOldBooking(null);
                          setShowAboutPage(false);
                          setShowProfilePage(true);
                          setProfileSidebarTab("trips");
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/>
                        </svg>
                        My Trips
                      </button>
                      <button 
                        type="button"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          borderRadius: "8px",
                          fontSize: "0.9rem",
                          fontWeight: "600",
                          color: "#374151",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          transition: "0.2s"
                        }}
                        onClick={() => {
                          setShowProfileDropdown(false);
                          navigate("/travel-insights");
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="20" x2="18" y2="10"/>
                          <line x1="12" y1="20" x2="12" y2="4"/>
                          <line x1="6" y1="20" x2="6" y2="14"/>
                        </svg>
                        Travel Insights
                      </button>
                      <hr style={{ border: "none", borderTop: "1px solid #e5e7eb", margin: "4px 0" }} />
                      <button 
                        type="button"
                        className="jt-logout-btn-dropdown" 
                        onClick={handleLogout}
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", fontSize: "0.9rem", fontWeight: "700", textAlign: "center" }}
                      >
                        Log Out
                      </button>
                    </div>
                  </div>
                )}
                {showBookingsDropdown && (() => {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  const upcomingBookings = (myBookings || []).filter(b => {
                    const tripDate = parseBookingDate(b.date);
                    tripDate.setHours(0, 0, 0, 0);
                    return tripDate >= today;
                  });

                  return (
                    <div className="jt-dropdown-panel">
                      <div className="jt-dropdown-title">Upcoming Trips</div>
                      {upcomingBookings.length > 0 ? (
                        <div className="jt-booking-cards-list">
                          {upcomingBookings.map((b) => (
                            <div
                              key={b.bookingId}
                              className="jt-mini-ticket clickable"
                              onClick={() => {
                                setSelectedBookingForDetail(b);
                                setShowBookingsDropdown(false);
                              }}
                              title="Click to view full ticket details"
                            >
                              <div className="jt-ticket-header">
                                <span className="jt-ticket-id">{b.bookingId}</span>
                                <span className="jt-ticket-seat">{b.seat}</span>
                              </div>
                              <div className="jt-ticket-bus">{b.busName}</div>
                              <div className="jt-ticket-route">{b.from} → {b.to}</div>
                              <div className="jt-ticket-date">{b.date} · {b.dep}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="jt-empty-bookings">No upcoming trips found.</div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      )}

        <div className={`jt-main-dashboard${showAdminPage ? " jt-main-dashboard-admin" : ""}`}>
        {showAdminPage ? (
          renderAdminPage()
        ) : showAboutPage ? (
          renderAboutPage()
        ) : showBookingsPage ? (
          renderMyBookingsPage()
        ) : showAllBookingsPage ? (
          renderAllBookingsPage()
        ) : showProfilePage ? (
          renderProfilePage()
        ) : showHelpPage ? (
          renderHelpPage()
        ) : (
          <>
            <div className="jt-hero-banner">
          <div className="jt-hero-scene-html">
            <div className="jt-css-hill jt-css-hill-1" />
            <div className="jt-css-hill jt-css-hill-2" />
            <div className="jt-css-hill jt-css-hill-3" />

            <div className="jt-css-skyline">
              <div className="jt-css-building jt-css-building-1">
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
              </div>
              <div className="jt-css-building jt-css-building-2">
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
              </div>
              <div className="jt-css-building jt-css-building-3">
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
                <div className="jt-css-window" />
              </div>
              <div className="jt-css-building jt-css-building-4" />
              <div className="jt-css-building jt-css-building-5" />
            </div>

            <div className="jt-css-fore-hill-1" />
            <div className="jt-css-fore-hill-2" />

            <div className="jt-css-mid-hill-1" />
            <div className="jt-css-mid-hill-2" />

            <div className="jt-css-ground" />

            <div className="jt-css-road-base" />
            <div className="jt-css-road-kerb" />

            <div className="jt-css-road-dash-container">
              <div className="jt-css-road-dash jt-css-dash-1" />
              <div className="jt-css-road-dash jt-css-dash-2" />
              <div className="jt-css-road-dash jt-css-dash-3" />
              <div className="jt-css-road-dash jt-css-dash-4" />
            </div>

            <div className="jt-css-tree jt-css-tree-1">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>
            <div className="jt-css-tree jt-css-tree-2">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>
            <div className="jt-css-tree jt-css-tree-3">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>
            <div className="jt-css-tree jt-css-tree-4">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>
            <div className="jt-css-tree jt-css-tree-5">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>
            <div className="jt-css-tree jt-css-tree-6">
              <div className="jt-css-tree-trunk" />
              <div className="jt-css-tree-canopy-1" />
              <div className="jt-css-tree-canopy-2" />
            </div>

            <div className="jt-css-bus-container">
              <div className="jt-css-bus">
                
                <div className="jt-css-bus-shadow" />

                <div className="jt-css-bus-body" />

                <div className="jt-css-bus-roof-curve" />

                <div className="jt-css-bus-roof-rack" />

                <div className="jt-css-bus-windscreen">
                  <div className="jt-css-bus-windscreen-divider" />
                </div>

                <div className="jt-css-bus-windows-row">
                  <div className="jt-css-bus-window">
                    <div className="jt-css-bus-window-shine" />
                  </div>
                  <div className="jt-css-bus-window">
                    <div className="jt-css-bus-window-shine" />
                  </div>
                  <div className="jt-css-bus-window">
                    <div className="jt-css-bus-window-shine" />
                  </div>
                  <div className="jt-css-bus-window jt-css-window-warm">
                    <div className="jt-css-bus-window-shine" />
                  </div>
                  <div className="jt-css-bus-window">
                    <div className="jt-css-bus-window-shine" />
                  </div>
                </div>

                <div className="jt-css-bus-stripe" />

                <div className="jt-css-bus-front-face" />
                <div className="jt-css-bus-headlight-glow" />
                <div className="jt-css-bus-headlight" />
                <div className="jt-css-bus-grill" />

                <div className="jt-css-bus-wheel-arch jt-css-arch-1" />
                <div className="jt-css-bus-wheel jt-css-wheel-1">
                  <div className="jt-css-bus-wheel-hub" />
                </div>

                <div className="jt-css-bus-wheel-arch jt-css-arch-2" />
                <div className="jt-css-bus-wheel jt-css-wheel-2">
                  <div className="jt-css-bus-wheel-hub" />
                </div>

                <div className="jt-css-bus-name-label">JAGAN TRAVELS</div>
              </div>
            </div>
          </div>

          <div className="jt-hero-content">
            <p className="jt-hero-tagline">Comfortable · Reliable · On Time</p>
            <h1 className="jt-hero-headline">South India's No. 1<br />Bus Booking Service</h1>
            <div className="jt-hero-stats">
              <div className="jt-hero-stat">
                <span className="jt-stat-num">50+</span>
                <span className="jt-stat-lbl">Routes</span>
              </div>
              <div className="jt-hero-divider" />
              <div className="jt-hero-stat">
                <span className="jt-stat-num">200+</span>
                <span className="jt-stat-lbl">Buses</span>
              </div>
              <div className="jt-hero-divider" />
              <div className="jt-hero-stat">
                <span className="jt-stat-num">4.7★</span>
                <span className="jt-stat-lbl">Avg Rating</span>
              </div>
            </div>
          </div>
        </div>

        <div className="jt-search-panel jt-search-panel--large">
          <div className="jt-search-title">Search Buses</div>
          <form onSubmit={handleSearchSubmit} className="jt-search-grid jt-search-grid--large">

            <div id="search-from-container" className="jt-input-group jt-input-group--large" style={{ position: "relative" }}>
              <label htmlFor="search-from">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>
                From
              </label>
              <input
                type="text"
                id="search-from"
                className="jt-search-select jt-search-select--large"
                placeholder="Search City / Boarding Point"
                value={fromInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setFromInput(val);
                  if (val.trim() === "") {
                    setFromSuggestions([]);
                    setHighlightedFromIdx(-1);
                    setShowFromList(false);
                  } else {
                    setShowFromList(val.trim().length >= 2);
                    setHighlightedFromIdx(-1);
                  }
                }}
                onFocus={() => {
                  if (fromInput.trim().length >= 2) setShowFromList(true);
                }}
                onKeyDown={(e) => {
                  const flat = getFlatSuggestions(fromSuggestions);
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlightedFromIdx(prev => Math.min(prev + 1, flat.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlightedFromIdx(prev => Math.max(prev - 1, 0));
                  } else if (e.key === "Enter") {
                    if (highlightedFromIdx >= 0 && highlightedFromIdx < flat.length) {
                      e.preventDefault();
                      handleFromSelect(flat[highlightedFromIdx]);
                    }
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setShowFromList(false);
                  }
                }}
                onBlur={() => setTimeout(() => setShowFromList(false), 200)}
                autoComplete="off"
              />
              {showFromList && (
                <div className="jt-autocomplete-dropdown" style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  right: 0,
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                  zIndex: 1000,
                  maxHeight: "300px",
                  overflowY: "auto",
                  marginTop: "4px"
                }}>
                  {renderGroupedSuggestions(fromSuggestions, handleFromSelect, highlightedFromIdx, loadingFrom, errorFrom)}
                </div>
              )}
            </div>

            <div className="jt-swap-wrapper">
              <button
                type="button"
                className="jt-swap-btn"
                onClick={handleSwap}
                title="Swap cities"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4" />
                  <path d="M17 8v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </button>
            </div>

            <div id="search-to-container" className="jt-input-group jt-input-group--large" style={{ position: "relative" }}>
              <label htmlFor="search-to">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>
                To
              </label>
              <input
                type="text"
                id="search-to"
                className="jt-search-select jt-search-select--large"
                placeholder="Search City / Dropping Point"
                value={toInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setToInput(val);
                  if (val.trim() === "") {
                    setToSuggestions([]);
                    setHighlightedToIdx(-1);
                    setShowToList(false);
                  } else {
                    setShowToList(val.trim().length >= 2);
                    setHighlightedToIdx(-1);
                  }
                }}
                onFocus={() => {
                  if (toInput.trim().length >= 2) setShowToList(true);
                }}
                onKeyDown={(e) => {
                  const flat = getFlatSuggestions(toSuggestions);
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlightedToIdx(prev => Math.min(prev + 1, flat.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlightedToIdx(prev => Math.max(prev - 1, 0));
                  } else if (e.key === "Enter") {
                    if (highlightedToIdx >= 0 && highlightedToIdx < flat.length) {
                      e.preventDefault();
                      handleToSelect(flat[highlightedToIdx]);
                    }
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setShowToList(false);
                  }
                }}
                onBlur={() => setTimeout(() => setShowToList(false), 200)}
                autoComplete="off"
              />
              {showToList && (
                <div className="jt-autocomplete-dropdown" style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  right: 0,
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                  zIndex: 1000,
                  maxHeight: "300px",
                  overflowY: "auto",
                  marginTop: "4px"
                }}>
                  {renderGroupedSuggestions(toSuggestions, handleToSelect, highlightedToIdx, loadingTo, errorTo)}
                </div>
              )}
            </div>

            <div className="jt-input-group jt-input-group--large">
              <label htmlFor="search-date">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                Date of Journey
              </label>
              <input
                type="date"
                id="search-date"
                className="jt-search-date jt-search-date--large"
                value={searchParams.date}
                onChange={(e) => setSearchParams({ ...searchParams, date: e.target.value })}
              />
            </div>

            <button type="submit" className="jt-search-btn jt-search-btn--large">
              Search Buses
            </button>
          </form>
        </div>

        {/* Memories Flashback Snapchat stories circles */}
        {!searched && !selectedBusForSeats && !showBookingsPage && !showAboutPage && !showAllBookingsPage && !showProfilePage && !showHelpPage && !showAdminPage && (() => {
          const memories = JSON.parse(localStorage.getItem("jt_travel_memories") || "[]");
          const userMemories = memories.filter(m => m.userId === getUserMobile(loggedInUser) && m.uploadedImages?.length > 0);
          if (userMemories.length === 0) return null;
          return (
            <div style={{ marginTop: "24px", textAlign: "left", background: "#ffffff", padding: "20px", borderRadius: "18px", border: "1.5px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.01)", boxSizing: "border-box" }}>
              <h3 style={{ margin: "0 0 16px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.1rem", color: "#1e293b", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 8a2 2 0 1 1-2 2 2 2 0 0 1 2-2z"/></svg>
                My Memories Flashback
              </h3>
              <div style={{ display: "flex", gap: "20px", overflowX: "auto", padding: "4px 4px 10px 4px", scrollbarWidth: "none" }}>
                {userMemories.map((m) => {
                  const firstMedia = m.uploadedImages[0];
                  const isVideo = firstMedia.startsWith("data:video/");
                  return (
                    <div 
                      key={m.memoryId}
                      onClick={() => setSelectedStory(m)}
                      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", cursor: "pointer", flexShrink: 0 }}
                    >
                      {/* Circle Story Ring */}
                      <div style={{
                        width: "80px",
                        height: "80px",
                        borderRadius: "50%",
                        padding: "3px",
                        background: "linear-gradient(45deg, #f59e0b, #cf2e2e, #ec4899)",
                        boxShadow: "0 4px 12px rgba(207, 46, 46, 0.15)",
                        transition: "transform 0.2s",
                        boxSizing: "border-box"
                      }}
                      onMouseOver={(e) => e.currentTarget.style.transform = "scale(1.05)"}
                      onMouseOut={(e) => e.currentTarget.style.transform = "scale(1)"}
                      >
                        <div style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", border: "2px solid #ffffff", background: "#f1f5f9", boxSizing: "border-box" }}>
                          {isVideo ? (
                            <video src={firstMedia} style={{ width: "100%", height: "100%", objectFit: "cover" }} muted loop playsInline autoPlay />
                          ) : (
                            <img src={firstMedia} alt="Story Thumb" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          )}
                        </div>
                      </div>
                      
                      <div style={{ textAlign: "center", display: "flex", flexDirection: "column" }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: "800", color: "#1e293b", maxWidth: "90px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {m.route.split("→")[1]?.trim() || m.route}
                        </span>
                        <span style={{ fontSize: "0.7rem", color: "#64748b", fontWeight: "700" }}>
                          {getRelativeTime(m.journeyDate)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {!searched && !selectedBusForSeats && !showBookingsPage && !showAboutPage && !showAllBookingsPage && !showProfilePage && !showHelpPage && !showAdminPage && (
          <div 
            className="jt-travel-insights-promo-card" 
            style={{
              marginTop: "24px",
              background: "linear-gradient(135deg, #1e293b 0%, #cf2e2e 100%)",
              borderRadius: "18px",
              padding: "24px",
              color: "#ffffff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              boxShadow: "0 10px 25px rgba(207, 46, 46, 0.15)",
              cursor: "pointer",
              transition: "transform 0.25s, box-shadow 0.25s",
              textAlign: "left"
            }}
            onClick={() => navigate("/travel-insights")}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.boxShadow = "0 15px 30px rgba(207, 46, 46, 0.25)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "none";
              e.currentTarget.style.boxShadow = "0 10px 25px rgba(207, 46, 46, 0.15)";
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: "700", textTransform: "uppercase", letterSpacing: "1px", color: "#fecaca" }}>Discover Your Journey Patterns</span>
              <h3 style={{ margin: 0, fontSize: "1.5rem", fontWeight: "800", fontFamily: "'Montserrat', sans-serif" }}>Unlock Travel Insights</h3>
              <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.85, fontWeight: "500" }}>Check your most visited routes, predicted next trips, and personalized travel stats.</p>
            </div>
            <div style={{
              background: "rgba(255, 255, 255, 0.2)",
              padding: "12px 24px",
              borderRadius: "12px",
              fontWeight: "700",
              fontSize: "0.95rem",
              backdropFilter: "blur(4px)",
              border: "1px solid rgba(255,255,255,0.3)",
              whiteSpace: "nowrap",
              marginLeft: "16px"
            }}>
              View Insights →
            </div>
          </div>
        )}

        {!searched && !selectedBusForSeats && !showBookingsPage && (
          <div className="jt-offers-carousel-section" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.2rem", color: "#1e293b" }}>Special Offers For You</h3>
            </div>
            
            <div style={{ position: "relative", height: "140px", borderRadius: "18px", overflow: "hidden", boxShadow: "0 8px 20px rgba(0,0,0,0.04)", display: "flex", alignItems: "center", border: "1px solid #f1f5f9" }}>
              
              <button
                type="button"
                onClick={() => setActiveOfferIndex((prev) => (prev === 0 ? carouselOffers.length - 1 : prev - 1))}
                style={{
                  position: "absolute",
                  left: "15px",
                  zIndex: 20,
                  background: "rgba(255, 255, 255, 0.75)",
                  border: "1px solid rgba(0, 0, 0, 0.08)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#334155",
                  backdropFilter: "blur(4px)",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
                  transition: "all 0.2s"
                }}
                title="Previous Offer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6"/>
                </svg>
              </button>

              {carouselOffers.map((offer, idx) => {
                const safeActiveIdx = activeOfferIndex % Math.max(1, carouselOffers.length);
                const isActive = idx === safeActiveIdx;
                return (
                  <div
                    key={offer.code}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: "100%",
                      background: offer.bg,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "0 70px", /* Increased padding to prevent overlap with arrows */
                      boxSizing: "border-box",
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? "translateX(0)" : "translateX(30px)",
                      pointerEvents: isActive ? "auto" : "none",
                      transition: "all 0.5s ease-in-out",
                      color: offer.color
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "0.75rem", fontWeight: "800", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.8 }}>{offer.title}</span>
                      <h4 style={{ margin: 0, fontSize: "1.45rem", fontWeight: "900", fontFamily: "'Montserrat', sans-serif" }}>{offer.discount}</h4>
                      <p style={{ margin: 0, fontSize: "0.88rem", fontWeight: "500", opacity: 0.85 }}>{offer.desc}</p>
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                      <div style={{ border: `2px dashed ${offer.border}`, background: offer.badgeBg, color: offer.color, padding: "8px 16px", borderRadius: "8px", fontWeight: "800", letterSpacing: "0.5px", fontSize: "0.95rem" }}>
                        {offer.code}
                      </div>
                      <span style={{ fontSize: "0.72rem", fontWeight: "600", opacity: 0.75 }}>Use during payment</span>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setActiveOfferIndex((prev) => (prev === carouselOffers.length - 1 ? 0 : prev + 1))}
                style={{
                  position: "absolute",
                  right: "15px",
                  zIndex: 20,
                  background: "rgba(255, 255, 255, 0.75)",
                  border: "1px solid rgba(0, 0, 0, 0.08)",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#334155",
                  backdropFilter: "blur(4px)",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
                  transition: "all 0.2s"
                }}
                title="Next Offer"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </button>
            </div>
            
            <div style={{ display: "flex", justifyContent: "center", gap: "8px", marginTop: "4px" }}>
              {carouselOffers.map((_, idx) => {
                const safeActiveIdx = activeOfferIndex % Math.max(1, carouselOffers.length);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveOfferIndex(idx)}
                    style={{
                      width: safeActiveIdx === idx ? "24px" : "8px",
                      height: "8px",
                      borderRadius: "4px",
                      border: "none",
                      background: safeActiveIdx === idx ? "#cf2e2e" : "#cbd5e1",
                      cursor: "pointer",
                      padding: 0,
                      transition: "all 0.3s ease"
                    }}
                    title={`Slide ${idx + 1}`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {!searched && renderHomePageExtra()}

        {searched && (
          <div className="jt-results-container-layout">
            
            <div className="jt-filter-sidebar">
              <div className="jt-filter-card">
                <div className="jt-filter-card-header">Filter buses</div>
                <div className="jt-filter-list">
                 
                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("primo") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("primo")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-star"></i></span>
                    <span className="jt-filter-text">Primo Bus ({getFilterCount("primo")})</span>
                  </button>

                  
                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("freeCancel") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("freeCancel")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-shield"></i></span>
                    <span className="jt-filter-text">Free Cancellation ({getFilterCount("freeCancel")})</span>
                  </button>

            
                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("ac") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("ac")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-ac"></i></span>
                    <span className="jt-filter-text">AC ({getFilterCount("ac")})</span>
                  </button>

                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("sleeper") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("sleeper")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-sleeper"></i></span>
                    <span className="jt-filter-text">SLEEPER ({getFilterCount("sleeper")})</span>
                  </button>

                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("singleSeats") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("singleSeats")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-single"></i></span>
                    <span className="jt-filter-text">Single Seats ({getFilterCount("singleSeats")})</span>
                  </button>

                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("seater") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("seater")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-seater"></i></span>
                    <span className="jt-filter-text">SEATER ({getFilterCount("seater")})</span>
                  </button>

                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("hybrid") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("hybrid")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-hybrid"></i></span>
                    <span className="jt-filter-text">SLEEPER + SEATER ({getFilterCount("hybrid")})</span>
                  </button>

                  <button 
                    className={`jt-filter-btn${selectedFilters.includes("nonAc") ? " active" : ""}`}
                    onClick={() => handleToggleFilter("nonAc")}
                  >
                    <span className="jt-filter-icon"><i className="fi-icon fi-icon-nonac"></i></span>
                    <span className="jt-filter-text">NON-AC ({getFilterCount("nonAc")})</span>
                  </button>
                
                </div>
              </div>
            </div>
            <div className="jt-results-main">
              <div className="jt-section-title" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  Available Buses
                  <span className="jt-route-badge">
                    {activeSearch.from} → {activeSearch.to} {activeSearch.date ? `· ${formatDateToDisplay(activeSearch.date)}` : ""}
                  </span>
                  {(() => {
                    const firstBus = availableBuses[0];
                    if (!firstBus) return null;
                    if (firstBus.dynamicIncreasePct === undefined) {
                      return (
                        <span className="jt-route-badge" style={{ background: "#f1f5f9", color: "#64748b", border: "1.5px solid #cbd5e1", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.75rem", padding: "4px 8px", borderRadius: "6px" }}>
                          \u26a0\ufe0f Pricing Engine Offline (Fallback)
                        </span>
                      );
                    }
                    return firstBus.dynamicIncreasePct > 0 ? (
                      <span className="jt-route-badge" style={{ background: "#fef2f2", color: "#ef4444", border: "1.5px solid #fca5a5", display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.75rem", padding: "4px 8px", borderRadius: "6px", fontWeight: "700" }}>
                        \ud83d\udcc8 Dynamic Surge (+{firstBus.dynamicIncreasePct}%)
                      </span>
                    ) : null;
                  })()}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <label htmlFor="jt-sort-select" style={{ fontSize: "0.85rem", fontWeight: "600", color: "#64748b" }}>
                    Sort by:
                  </label>
                  <select
                    id="jt-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "8px",
                      border: "1.5px solid #cbd5e1",
                      background: "#ffffff",
                      color: "#1e293b",
                      fontSize: "0.85rem",
                      fontWeight: "600",
                      cursor: "pointer"
                    }}
                  >
                    <option value="recommended">Recommended</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="departure_asc">Departure: Earliest First</option>
                    <option value="seats_desc">Seats: Most Available</option>
                    <option value="rating_desc">Rating: Highest First</option>
                  </select>
                </div>
              </div>

              {(() => {
                console.log("Rendering bus cards...");
                console.log("displayedBuses length =", availableBuses.length);
                return null;
              })()}
              {availableBuses.length > 0 ? (
                <div className="jt-bus-list">
                  {[...availableBuses].sort((a, b) => {
                    if (sortBy === "price_asc") return (a.price || 0) - (b.price || 0);
                    if (sortBy === "price_desc") return (b.price || 0) - (a.price || 0);
                    if (sortBy === "departure_asc") return String(a.departureTime || "").localeCompare(String(b.departureTime || ""));
                    if (sortBy === "seats_desc") return (b.availableSeats || 0) - (a.availableSeats || 0);
                    if (sortBy === "rating_desc") return (b.rating || 0) - (a.rating || 0);
                    return 0;
                  }).map((bus) => {
                    console.log("Rendering bus:", bus);
                    console.log("Rendering Bus =", bus);
                    console.log("Rendering Price =", bus.price);
                    console.log("Rendering Original Price =", bus.originalPrice);
                    return (
                      <div key={bus.id} className="jt-bus-item-wrapper">
                        <div className="jt-bus-card">
                          <div className="jt-bus-info">
                            <div className="jt-bus-name">{bus.name}</div>
                            <div className="jt-bus-type">
                              {bus.isHybrid
                                ? `${bus.isAc ? "A/C" : "Non-A/C"} Sleeper + Seater (2+1/2+2)`
                                : bus.isSleeper
                                ? `${bus.isAc ? "A/C" : "Non-A/C"} Sleeper (2+1)`
                                : `${bus.isAc ? "A/C" : "Non-A/C"} Seater (2+2)`}
                            </div>
                            <div className="jt-bus-rating">★ {bus.rating} Rating</div>
                          </div>

                          <div className="jt-bus-timing">
                            <div className="jt-time-block">
                              <span className="jt-time">{bus.dep}</span>
                              <span className="jt-city">{bus.from}</span>
                            </div>
                            <div className="jt-duration-line">
                              <span className="jt-duration">{bus.duration}</span>
                              <div className="jt-line" />
                            </div>
                            <div className="jt-time-block">
                              <span className="jt-time">{bus.arr}</span>
                              <span className="jt-city">{bus.to}</span>
                            </div>
                          </div>

                          <div className="jt-bus-booking">
                            <div className="jt-bus-price">
                              <span className="jt-price-val">₹{bus.price}</span>
                              <span className="jt-price-lbl">per passenger</span>
                              {bus.festivalName && (
                                <div style={{ marginTop: "4px" }}>
                                  <span style={{
                                    fontSize: "0.68rem",
                                    fontWeight: "800",
                                    color: "#9f1239",
                                    background: "#ffe4e6",
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                    display: "inline-block",
                                    border: "1px solid rgba(225, 29, 72, 0.2)"
                                  }}>
                                    🎉 {bus.festivalName} Fare
                                  </span>
                                </div>
                              )}
                              {bus.dynamicIncreasePct > 0 && (
                                <div style={{ marginTop: "4px" }}>
                                  <span style={{
                                    fontSize: "0.68rem",
                                    fontWeight: "800",
                                    color: "#0f766e",
                                    background: "#ccfbf1",
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                    display: "inline-block",
                                    border: "1px solid rgba(13, 148, 136, 0.2)"
                                  }} title={`Base Fare: ₹${bus.originalPrice} | Basis: ${bus.dynamicBasis} | Demand Score: ${bus.dynamicDemandScore}/100`}>
                                    📈 Dynamic pricing (+{bus.dynamicIncreasePct}%)
                                  </span>
                                </div>
                              )}
                            </div>
                            {(() => {
                              const totalSeats = bus.totalSeats || bus.seats || 36;
                              const seatsLeft = bus.availableSeats !== undefined ? bus.availableSeats : totalSeats;
                              const bookedCount = Math.max(0, totalSeats - seatsLeft);
                              const occupancyPct = Math.min(100, Math.round((bookedCount / totalSeats) * 100));
                              const currentSeatsLeft = Math.max(0, totalSeats - bookedCount);

                              let statusLabel = "🟢 Available";
                              let barColor = "#059669"; // Green
                              if (occupancyPct > 80) {
                                statusLabel = "🔴 Almost Full";
                                barColor = "#dc2626"; // Red
                              } else if (occupancyPct > 40) {
                                statusLabel = "🟡 Filling Fast";
                                barColor = "#d97706"; // Orange
                              }

                              return (
                                <div className="jt-occupancy-container" style={{ margin: "12px 0", width: "100%", textAlign: "left", boxSizing: "border-box" }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem", fontWeight: "700", color: "#475569", marginBottom: "4px" }}>
                                    <span>Seat Occupancy</span>
                                    <span>{occupancyPct}%</span>
                                  </div>
                                  {/* Progress Bar Container */}
                                  <div style={{ height: "8px", width: "100%", background: "#e2e8f0", borderRadius: "4px", overflow: "hidden", display: "flex", alignItems: "center", marginBottom: "6px" }}>
                                    <div style={{ 
                                      height: "100%", 
                                      width: `${occupancyPct}%`, 
                                      background: barColor, 
                                      borderRadius: "4px",
                                      transition: "width 0.8s cubic-bezier(0.4, 0, 0.2, 1)" 
                                    }} />
                                  </div>
                                  {/* Status and Available Seats */}
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem", fontWeight: "700" }}>
                                    <span style={{ color: "#334155" }}>{statusLabel}</span>
                                    <span style={{ color: seatsLeft <= 3 ? "#dc2626" : "#64748b" }}>
                                      {seatsLeft <= 3 ? `🔥 Only ${seatsLeft} Seats Left` : `${seatsLeft} Seats Available`}
                                    </span>
                                  </div>
                                </div>
                              );
                            })()}
                            {(() => {
                              const operatorCancelledTrips = JSON.parse(localStorage.getItem("jt_operator_cancelled_trips") || "[]") || [];
                              const cancelInfo = operatorCancelledTrips.find(
                                (t) => t.busId === bus.id && isSameDate(t.date, searchParams.date)
                              );
                              if (cancelInfo) {
                                return (
                                  <div style={{ background: "#fee2e2", border: "1.5px solid #fca5a5", color: "#991b1b", padding: "10px 12px", borderRadius: "10px", fontSize: "0.82rem", fontWeight: "700", width: "100%", boxSizing: "border-box", textAlign: "center", marginTop: "10px", lineHeight: "1.4" }}>
                                    ⚠️ This bus is cancelled today due to: <span style={{ textDecoration: "underline", color: "#7f1d1d" }}>{cancelInfo.reason}</span>. Try another bus or select another date.
                                  </div>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  className="jt-book-btn"
                                  onClick={() => handleToggleSeats(bus.id)}
                                >
                                  View Seats
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="jt-no-results">
                  No buses found for this route matching the selected filters.<br />
                  <span style={{ fontSize: "0.85rem", color: "#6f7ed5", display: "inline-block", marginTop: "10px", fontWeight: "700" }}>
                    Try clearing some filters or searching: Chennai to Bangalore
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
          </>
        )}
      </div>
      {loggedInUser?.role !== "admin" && renderFooter()}
      {renderDetailedTicketModal()}
      {renderCancellationModal()}
      {renderRouteModal()}
      {renderNotificationDetailModal()}
      {customAlert.show && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          background: "rgba(15, 23, 42, 0.6)",
          backdropFilter: "blur(4px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 9999,
        }}>
          <div style={{
            background: "#ffffff",
            padding: "30px 40px",
            borderRadius: "20px",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
            maxWidth: "400px",
            width: "90%",
            textAlign: "center",
            border: "1.5px solid #e2e8f0",
          }}>
            <div style={{
              background: "#fef3c7",
              color: "#d97706",
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 20px auto",
              fontSize: "1.6rem",
              fontWeight: "700"
            }}>
              ★
            </div>
            <h4 style={{ margin: "0 0 10px 0", fontFamily: "'Montserrat', sans-serif", fontWeight: 800, fontSize: "1.15rem", color: "#1e293b" }}>Notification</h4>
            <p style={{ margin: "0 0 24px 0", fontSize: "0.92rem", color: "#475569", lineHeight: "1.6", fontWeight: 500 }}>
              {customAlert.message}
            </p>
            <button
              type="button"
              onClick={() => {
                const cb = customAlert.onClose;
                setCustomAlert({ show: false, message: "", onClose: null });
                if (cb) cb();
              }}
              style={{
                padding: "10px 24px",
                background: "#cf2e2e",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontWeight: "700",
                fontSize: "0.9rem",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)",
                width: "100%"
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {rescheduleData && (
        <div className="jt-modal-overlay" style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "90%", maxWidth: "450px", border: "1.5px solid #e2e8f0", textAlign: "left" }}>
            <h3 style={{ margin: "0 0 20px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.4rem" }}>Reschedule Journey</h3>
            <p style={{ margin: "0 0 15px 0", fontSize: "0.9rem", color: "#475569", fontWeight: "600" }}>Available Buses</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "300px", overflowY: "auto", marginBottom: "20px" }}>
              {rescheduleData.availableBuses.map((bus, idx) => (
                <label key={bus.id} style={{
                  display: "flex", alignItems: "center", gap: "12px", padding: "12px", border: selectedRescheduleBus?.id === bus.id ? "1.5px solid #cf2e2e" : "1px solid #cbd5e1", borderRadius: "10px", background: selectedRescheduleBus?.id === bus.id ? "#fff5f5" : "#f8fafc", cursor: "pointer"
                }}>
                  <input
                    type="radio"
                    name="rescheduleBus"
                    checked={selectedRescheduleBus?.id === bus.id}
                    onChange={() => setSelectedRescheduleBus(bus)}
                    style={{ accentColor: "#cf2e2e", width: "18px", height: "18px" }}
                  />
                  <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                      <span style={{ fontSize: "0.95rem", fontWeight: "700", color: "#1e293b" }}>{idx + 1}. {bus.name}</span>
                      <span style={{ fontSize: "0.9rem", color: "#059669", fontWeight: "800", whiteSpace: "nowrap" }}>₹{bus.price}</span>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "#cf2e2e", fontWeight: "600" }}>
                      {bus.isHybrid
                        ? `${bus.isAc ? "A/C" : "Non-A/C"} Sleeper + Seater`
                        : bus.isSleeper
                        ? `${bus.isAc ? "A/C" : "Non-A/C"} Sleeper (2+1)`
                        : `${bus.isAc ? "A/C" : "Non-A/C"} Seater (2+2)`}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", marginTop: "2px" }}>
                      <span style={{ fontWeight: "700", color: "#1e293b" }}>{bus.dep}</span>
                      <span style={{ color: "#64748b" }}>{bus.from}</span>
                      <span style={{ color: "#cbd5e1" }}>➔</span>
                      <span style={{ fontWeight: "700", color: "#1e293b" }}>{bus.arr}</span>
                      <span style={{ color: "#64748b" }}>{bus.to}</span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8", display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "2px" }}>
                      <span>Duration: {bus.duration}</span>
                      <span>★ {bus.rating}</span>
                    </div>
                  </div>
                </label>
              ))}
              {rescheduleData.availableBuses.length === 0 && (
                <div style={{ fontSize: "0.9rem", color: "#cf2e2e", textAlign: "center", padding: "10px" }}>No alternative buses available for this route.</div>
              )}
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button type="button" onClick={() => { setRescheduleData(null); setSelectedRescheduleBus(null); }} style={{ flex: 1, padding: "12px", background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "10px", fontWeight: "700", color: "#475569", cursor: "pointer" }}>Cancel</button>
              <button type="button" onClick={proceedToRescheduleSeats} style={{ flex: 1, padding: "12px", background: "#059669", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "700", cursor: "pointer" }}>Select Seats</button>
            </div>
          </div>
        </div>
      )}

      {reschedulePaymentData && (
        <div className="jt-modal-overlay" style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "90%", maxWidth: "420px", border: "1.5px solid #e2e8f0", textAlign: "left" }}>
            <h3 style={{ margin: "0 0 20px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.3rem", fontWeight: "800", textAlign: "center" }}>
              {reschedulePaymentData.isGreater ? "Additional Fare Required" : reschedulePaymentData.isLess ? "Fare Difference Refundable" : "Confirm Reschedule"}
            </h3>
            
            <div style={{ background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem" }}>
                <span style={{ color: "#64748b", fontWeight: "600" }}>Previous Bus Fare:</span>
                <span style={{ color: "#1e293b", fontWeight: "700" }}>₹{reschedulePaymentData.oldPrice}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem" }}>
                <span style={{ color: "#64748b", fontWeight: "600" }}>New Bus Fare:</span>
                <span style={{ color: "#1e293b", fontWeight: "700" }}>₹{reschedulePaymentData.newPrice}</span>
              </div>
              <div style={{ borderTop: "1.5px dashed #cbd5e1", margin: "4px 0" }} />
              
              {reschedulePaymentData.isGreater && (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                  <span style={{ color: "#cf2e2e", fontWeight: "800" }}>Remaining to Pay:</span>
                  <span style={{ color: "#cf2e2e", fontWeight: "800" }}>₹{reschedulePaymentData.diff}</span>
                </div>
              )}
              
              {reschedulePaymentData.isLess && (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                  <span style={{ color: "#059669", fontWeight: "800" }}>Remaining to Claim:</span>
                  <span style={{ color: "#059669", fontWeight: "800" }}>₹{reschedulePaymentData.diff}</span>
                </div>
              )}
              
              {!reschedulePaymentData.isGreater && !reschedulePaymentData.isLess && (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.1rem" }}>
                  <span style={{ color: "#64748b", fontWeight: "800" }}>Fare Difference:</span>
                  <span style={{ color: "#475569", fontWeight: "800" }}>₹0</span>
                </div>
              )}
            </div>
            
            <p style={{ margin: "0 0 20px 0", fontSize: "0.82rem", color: "#64748b", lineHeight: "1.5", textAlign: "center" }}>
              {reschedulePaymentData.isGreater 
                ? "You need to pay the remaining balance to confirm this reschedule." 
                : reschedulePaymentData.isLess 
                  ? "The remaining balance will be claimed and refunded back to your source account/wallet."
                  : "Both fares are equal. No additional payment or refund is required."}
            </p>

            {reschedulePaymentData.isGreater && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                    Mobile Number for Verification
                  </label>
                  <input
                    type="tel"
                    value={reschedulePhone}
                    onChange={(e) => setReschedulePhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    maxLength={10}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1.5px solid #cbd5e1",
                      fontSize: "0.9rem",
                      fontWeight: "600",
                      color: "#1e293b",
                      outline: "none",
                      boxSizing: "border-box"
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px" }}>
                    Select Payment Mode
                  </label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    {["upi", "card", "netbanking"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setReschedulePaymentMode(mode)}
                        style={{
                          flex: 1,
                          padding: "10px 8px",
                          borderRadius: "8px",
                          border: reschedulePaymentMode === mode ? "1.5px solid #cf2e2e" : "1.5px solid #cbd5e1",
                          background: reschedulePaymentMode === mode ? "#fff5f5" : "#ffffff",
                          color: reschedulePaymentMode === mode ? "#cf2e2e" : "#475569",
                          fontWeight: "800",
                          fontSize: "0.75rem",
                          cursor: "pointer",
                          textTransform: "uppercase"
                        }}
                      >
                        {mode === "netbanking" ? "Netbank" : mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            <div style={{ display: "flex", gap: "12px" }}>
              <button type="button" onClick={() => setReschedulePaymentData(null)} style={{ flex: 1, padding: "12px", background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "10px", fontWeight: "700", color: "#475569", cursor: "pointer" }}>Cancel</button>
              <button 
                type="button" 
                onClick={() => executeFinalizeReschedule(reschedulePaymentData.newSeat, reschedulePaymentData.newBus, reschedulePaymentData.newPrice, reschedulePaymentData.oldPrice)} 
                style={{ 
                  flex: 1, 
                  padding: "12px", 
                  background: reschedulePaymentData.isLess ? "#059669" : "#cf2e2e", 
                  color: "#ffffff", 
                  border: "none", 
                  borderRadius: "10px", 
                  fontWeight: "700", 
                  cursor: "pointer", 
                  boxShadow: reschedulePaymentData.isLess ? "0 4px 12px rgba(5, 150, 105, 0.2)" : "0 4px 12px rgba(207, 46, 46, 0.2)" 
                }}
              >
                {reschedulePaymentData.isGreater ? "Pay & Confirm" : reschedulePaymentData.isLess ? "Claim & Confirm" : "Confirm Reschedule"}
              </button>
            </div>
          </div>
        </div>
      )}

      {refundData && (
        <div className="jt-modal-overlay" style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "90%", maxWidth: "400px", border: "1.5px solid #e2e8f0", textAlign: "center" }}>
            <h3 style={{ margin: "0 0 15px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.4rem" }}>Refund Request</h3>
            <div style={{ background: "#ffebeb", border: "1.5px solid #fca5a5", borderRadius: "12px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px", marginBottom: "20px" }}>
              <span style={{ color: "#cf2e2e", fontWeight: "800", fontSize: "1.2rem" }}>Amount: ₹{refundData.amount}</span>
            </div>
            <p style={{ margin: "0 0 20px 0", fontSize: "0.9rem", color: "#475569", fontWeight: "600", lineHeight: "1.5" }}>
              Refund will be credited to your original payment method within 5-7 business days.
            </p>
            <div style={{ display: "flex", gap: "12px" }}>
              <button type="button" onClick={() => setRefundData(null)} style={{ flex: 1, padding: "12px", background: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "10px", fontWeight: "700", color: "#475569", cursor: "pointer" }}>Cancel</button>
              <button type="button" onClick={confirmRefund} style={{ flex: 1, padding: "12px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "700", cursor: "pointer" }}>Confirm Refund</button>
            </div>
          </div>
        </div>
      )}

      {refundSuccessData && (
        <div className="jt-modal-overlay" style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 99999
        }}>
          <div style={{ background: "#ffffff", padding: "30px", borderRadius: "20px", width: "90%", maxWidth: "400px", border: "1.5px solid #e2e8f0", textAlign: "center" }}>
            <div style={{ background: "#ecfdf5", color: "#10b981", width: "56px", height: "56px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px auto", fontSize: "1.8rem" }}>✓</div>
            <h3 style={{ margin: "0 0 20px 0", color: "#1e293b", fontFamily: "'Montserrat', sans-serif", fontSize: "1.3rem" }}>Refund Initiated Successfully</h3>
            <div style={{ textAlign: "left", background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Refund Amount:</span>
                <span style={{ fontSize: "1rem", color: "#cf2e2e", fontWeight: "800" }}>₹{refundSuccessData.amount}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>Expected Credit:</span>
                <span style={{ fontSize: "0.9rem", color: "#1e293b", fontWeight: "700" }}>5-7 Business Days</span>
              </div>
            </div>
            <button type="button" onClick={() => setRefundSuccessData(null)} style={{ padding: "12px 30px", background: "#cf2e2e", color: "#ffffff", border: "none", borderRadius: "10px", fontWeight: "700", cursor: "pointer", width: "100%" }}>OK</button>
          </div>
        </div>
      )}

      {showSupportChat && (
        <div className="jt-support-chat-widget">
          <div className="jt-chat-widget-header">
            <div className="jt-chat-widget-title-area">
              <div className="jt-chat-widget-avatar">J</div>
              <div className="jt-chat-widget-info">
                <span className="jt-chat-widget-name">Jagan Support</span>
                <span className="jt-chat-widget-status">Online</span>
              </div>
            </div>
            <button type="button" className="jt-chat-widget-close" onClick={() => setShowSupportChat(false)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <div className="jt-chat-widget-body" id="jt-chat-body">
            {chatMessages.map(msg => (
              <div key={msg.id} className={`jt-chat-msg-row ${msg.sender}`}>
                <div className="jt-chat-msg-bubble">
                  {msg.text}
                  {msg.sender === 'bot' && (
                    <div className="jt-chat-feedback-row" style={{ marginTop: "10px" }}>
                      <button 
                        type="button" 
                        className="jt-chat-feedback-btn yes" 
                        onClick={() => handleAdminConnectionAnswer("yes")}
                        style={{
                          background: "#cf2e2e",
                          color: "#ffffff",
                          border: "none",
                          borderRadius: "8px",
                          padding: "8px 16px",
                          fontWeight: "700",
                          fontSize: "0.85rem",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          transition: "all 0.2s"
                        }}
                      >
                        Connect Admin
                      </button>
                    </div>
                  )}
                  {msg.type === "admin_connect_confirm" && !msg.resolved && (
                    <div className="jt-chat-feedback-row">
                      <button type="button" className="jt-chat-feedback-btn yes" onClick={() => handleAdminConnectionAnswer("yes")}>
                        Yes
                      </button>
                      <button type="button" className="jt-chat-feedback-btn no" onClick={() => handleAdminConnectionAnswer("no")}>
                        No
                      </button>
                    </div>
                  )}
                  <span className="jt-chat-msg-time">{msg.time}</span>
                </div>
              </div>
            ))}
          </div>
          <form className="jt-chat-widget-footer" onSubmit={handleSupportChatSend}>
            <input 
              type="text" 
              className="jt-chat-input" 
              placeholder="Type your message..." 
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
            />
            <button type="submit" className="jt-chat-send-btn" disabled={!chatInput.trim()}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          </form>
        </div>
      )}
      {renderSnapchatStoryModal()}
    </div>
  )
  }
