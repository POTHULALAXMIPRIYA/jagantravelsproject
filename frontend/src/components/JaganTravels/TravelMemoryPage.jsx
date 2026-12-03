import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import "./JaganTravels.css";
import travelMemoryBg from "../../assets/travel_memory_bg.png";
import { API_BASE_URL } from "../../services/api.js";

const getUserMobile = (user) => user?.mobile || user?.phone || user?.email || user?.username || "default_user";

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

const TravelMemoryPage = () => {
  console.log("TravelMemoryPage Loaded");
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState(null);
  const [loggedInUser, setLoggedInUser] = useState(null);

  // Form States
  const [images, setImages] = useState([]);
  const [experienceText, setExperienceText] = useState("");
  const [placesVisited, setPlacesVisited] = useState([]);
  const [placeInput, setPlaceInput] = useState("");

  // Travel Planner States
  const [packingChecklist, setPackingChecklist] = useState([]);
  const [newPackItem, setNewPackItem] = useState("");
  const [placesToVisit, setPlacesToVisit] = useState([]);
  const [newVisitPlace, setNewVisitPlace] = useState("");
  const [personalNotes, setPersonalNotes] = useState("");

  // UI States
  const [isSaved, setIsSaved] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [activeLightbox, setActiveLightbox] = useState(null);
  const [alertMsg, setAlertMsg] = useState("");

  useEffect(() => {
    // Get logged in user
    const userStr = localStorage.getItem("jt_current_user");

    if (!userStr) {
      navigate("/");
      return;
    }

    const user = JSON.parse(userStr);
    setLoggedInUser(user);

    const userMobile = getUserMobile(user);
    const userEmail = user?.email || "";
    const username = user?.username || "";

    // Load bookings
    const userBookings = [
      ...JSON.parse(localStorage.getItem(`jt_bookings_${userMobile}`) || "[]"),
      ...JSON.parse(localStorage.getItem(`jt_bookings_${userEmail}`) || "[]"),
      ...JSON.parse(localStorage.getItem(`jt_bookings_${username}`) || "[]")
    ];

    const globalBookings = JSON.parse(
      localStorage.getItem("jt_global_bookings") || "[]"
    );

    // Find the booking
    let foundBooking =
      userBookings.find(
        (booking) =>
          String(booking.bookingId).trim() === String(bookingId).trim() ||
          String(booking.id).trim() === String(bookingId).trim()
      ) ||
      globalBookings.find(
        (booking) =>
          String(booking.bookingId).trim() === String(bookingId).trim() ||
          String(booking.id).trim() === String(bookingId).trim()
      );

    const loadMemory = (bk) => {
      // Load saved memory if it exists
      const memories = JSON.parse(
        localStorage.getItem("jt_travel_memories") || "[]"
      );

      const existing = memories.find(
        (m) =>
          (String(m.bookingId).trim() === String(bookingId).trim() ||
           String(m.id).trim() === String(bookingId).trim()) &&
          String(m.userId) === String(userMobile)
      );

      if (existing) {
        setImages(existing.uploadedImages || []);
        setExperienceText(existing.experienceText || "");
        setPlacesVisited(existing.placesVisited || []);
        setPackingChecklist(existing.packingChecklist || []);
        setPlacesToVisit(existing.placesToVisit || []);
        setPersonalNotes(existing.personalNotes || "");
        setIsSaved(true);
      } else {
        // New memory for this booking
        setImages([]);
        setExperienceText("");
        setPlacesVisited([]);
        setPackingChecklist([
          { id: 1, text: "Tickets / Boarding Pass", checked: false },
          { id: 2, text: "ID Card / Passport", checked: false },
          { id: 3, text: "Phone Charger", checked: false },
          { id: 4, text: "Medicines & Toiletries", checked: false }
        ]);
        setPlacesToVisit([]);
        setPersonalNotes("");
        setIsSaved(false);
      }
    };

    if (foundBooking) {
      setBooking(foundBooking);
      loadMemory(foundBooking);
    } else {
      // Fallback: Query backend API to look up the booking
      fetch(`${API_BASE_URL}/api/bookings`)
        .then(res => {
          if (!res.ok) throw new Error("API error");
          return res.json();
        })
        .then(apiBookings => {
          const found = apiBookings.find(
            (b) =>
              String(b.bookingId).trim() === String(bookingId).trim() ||
              String(b.id).trim() === String(bookingId).trim()
          );
          if (found) {
            // Map keys to match frontend model
            const normalized = {
              ...found,
              date: found.journeyDate,
              from: found.fromCity,
              to: found.toCity,
              price: found.fare,
              seat: found.seatNumber,
              seatNo: found.seatNumber,
              busName: found.busName || "Jagan Travels"
            };
            setBooking(normalized);
            // Save to local storage so it displays in future loads
            const nextB = [normalized, ...userBookings];
            localStorage.setItem(`jt_bookings_${userMobile}`, JSON.stringify(nextB));
            loadMemory(normalized);
          } else {
            console.error("Booking lookup failed.");
            setAlertMsg("Booking not found.");
            setTimeout(() => navigate("/dashboard"), 1500);
          }
        })
        .catch(err => {
          console.error("API error during lookup:", err);
          setAlertMsg("Booking not found.");
          setTimeout(() => navigate("/dashboard"), 1500);
        });
    }
  }, [bookingId, navigate]);

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    const validTypes = [
      "image/jpeg", "image/jpg", "image/png", "image/webp",
      "video/mp4", "video/webm", "video/ogg", "video/quicktime"
    ];
    
    const newImages = [...images];

    let allowedFiles = files.filter(file => {
      if (!validTypes.includes(file.type)) {
        alert(`${file.name} is not a supported format. Please upload photos (jpg, jpeg, png, webp) or videos (mp4, webm, ogg, mov).`);
        return false;
      }
      return true;
    });

    if (allowedFiles.length === 0) return;

    if (images.length + allowedFiles.length > 10) {
      alert("You can upload a maximum of 10 photos/videos in total.");
      return;
    }

    let processed = 0;
    allowedFiles.forEach((file) => {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onloadend = () => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement("canvas");
            let width = img.width;
            let height = img.height;
            const MAX_WIDTH = 800;
            const MAX_HEIGHT = 800;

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
            
            // Highly compressed JPEG at 0.6 quality (reduces size from megabytes to ~40KB-80KB)
            const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.6);
            newImages.push(compressedDataUrl);
            processed++;
            if (processed === allowedFiles.length) {
              setImages(newImages);
            }
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      } else {
        // Video file size cap for local storage
        if (file.size > 2 * 1024 * 1024) {
          alert(`Video "${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please upload videos smaller than 2MB.`);
          processed++;
          if (processed === allowedFiles.length) {
            setImages(newImages);
          }
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          newImages.push(reader.result);
          processed++;
          if (processed === allowedFiles.length) {
            setImages(newImages);
          }
        };
        reader.readAsDataURL(file);
      }
    });
  };

  const removeImage = (indexToRemove) => {
    setImages(images.filter((_, i) => i !== indexToRemove));
  };

  const addPlace = () => {
    const cleaned = placeInput.trim();
    if (!cleaned) return;
    if (placesVisited.includes(cleaned)) {
      setPlaceInput("");
      return;
    }
    setPlacesVisited([...placesVisited, cleaned]);
    setPlaceInput("");
  };

  const removePlace = (placeToRemove) => {
    setPlacesVisited(placesVisited.filter((p) => p !== placeToRemove));
  };

  const toggleChecklistItem = (id) => {
    setPackingChecklist(packingChecklist.map(item => item.id === id ? { ...item, checked: !item.checked } : item));
  };

  const addChecklistItem = () => {
    const cleaned = newPackItem.trim();
    if (!cleaned) return;
    setPackingChecklist([...packingChecklist, { id: Date.now(), text: cleaned, checked: false }]);
    setNewPackItem("");
  };

  const removeChecklistItem = (id) => {
    setPackingChecklist(packingChecklist.filter(item => item.id !== id));
  };

  const addPlaceToVisit = () => {
    const cleaned = newVisitPlace.trim();
    if (!cleaned) return;
    if (placesToVisit.includes(cleaned)) {
      setNewVisitPlace("");
      return;
    }
    setPlacesToVisit([...placesToVisit, cleaned]);
    setNewVisitPlace("");
  };

  const removePlaceToVisit = (place) => {
    setPlacesToVisit(placesToVisit.filter(p => p !== place));
  };

  const saveMemory = () => {
    const tripDate = parseBookingDate(booking.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    tripDate.setHours(0, 0, 0, 0);
    const isFuture = tripDate.getTime() > today.getTime();

    if (!isFuture && !experienceText.trim()) {
      alert("Please write about your journey experience before saving.");
      return;
    }

    const userMobile = getUserMobile(loggedInUser);
    const newMemory = {
      memoryId: `mem-${bookingId}`,
      userId: userMobile,
      bookingId,
      route: `${booking.from} → ${booking.to}`,
      journeyDate: booking.date,
      busName: booking.busName,
      seatNumber: booking.seat,
      uploadedImages: images,
      experienceText,
      placesVisited,
      packingChecklist,
      placesToVisit,
      personalNotes,
      createdAt: new Date().toISOString()
    };

    console.log("Saving Memory:", newMemory);

    try {
      const memories = JSON.parse(localStorage.getItem("jt_travel_memories") || "[]");
      const index = memories.findIndex(
  (m) =>
    String(m.bookingId).trim() === String(bookingId).trim() &&
    String(m.userId).trim() === String(userMobile).trim()
);

      if (index > -1) {
        memories[index] = newMemory;
      } else {
        memories.push(newMemory);
      }

      localStorage.setItem("jt_travel_memories", JSON.stringify(memories));
      setIsSaved(true);
      setIsEditing(false);
    } catch (error) {
      console.error("Failed to save travel memory:", error);
      
      if (error.name === "QuotaExceededError" || error.message.includes("quota") || error.message.includes("Quota") || error.message.includes("setItem")) {
        const clearConfirm = window.confirm("Your browser's storage is full of previous high-resolution images. Would you like to clear previous memory records to save this new memory?");
        if (clearConfirm) {
          try {
            localStorage.removeItem("jt_travel_memories");
            localStorage.setItem("jt_travel_memories", JSON.stringify([newMemory]));
            setIsSaved(true);
            setIsEditing(false);
            alert("Storage cleared! Your new memory has been saved successfully.");
          } catch (retryError) {
            alert("Still failing to save due to storage limit. Try removing some photos or using a smaller image. Error: " + retryError.message);
          }
        }
      } else {
        alert("Failed to save memory. Error: " + error.message);
      }
    }
  };

  const deleteMemory = () => {
    const confirmMsg = isFuture 
      ? "Are you sure you want to delete this travel plan?" 
      : "Are you sure you want to delete this travel memory?";
    if (window.confirm(confirmMsg)) {
      const memories = JSON.parse(localStorage.getItem("jt_travel_memories") || "[]");
      const userMobile = getUserMobile(loggedInUser);
      const filtered = memories.filter(m => !(m.bookingId === bookingId && m.userId === userMobile));
      localStorage.setItem("jt_travel_memories", JSON.stringify(filtered));

      setImages([]);
      setExperienceText("");
      setPlacesVisited([]);
      setPackingChecklist([
        { id: 1, text: "Tickets / Boarding Pass", checked: false },
        { id: 2, text: "ID Card / Passport", checked: false },
        { id: 3, text: "Phone Charger", checked: false },
        { id: 4, text: "Medicines & Toiletries", checked: false }
      ]);
      setPlacesToVisit([]);
      setPersonalNotes("");
      setIsSaved(false);
      setIsEditing(false);
    }
  };

  // Find next trip chronologically
  let nextBooking = null;
  if (loggedInUser && booking) {
    const userMobile = getUserMobile(loggedInUser);
    const userEmail = loggedInUser.email || "";
    const username = loggedInUser.username || "";

    const userBookings = [
      ...JSON.parse(localStorage.getItem(`jt_bookings_${userMobile}`) || "[]"),
      ...JSON.parse(localStorage.getItem(`jt_bookings_${userEmail}`) || "[]"),
      ...JSON.parse(localStorage.getItem(`jt_bookings_${username}`) || "[]")
    ];

    // Deduplicate bookings
    const seen = new Set();
    const uniqueBookings = [];
    userBookings.forEach(b => {
      const key = b.bookingId || b.id;
      if (key && !seen.has(key)) {
        seen.add(key);
        uniqueBookings.push(b);
      }
    });

    const sortedBookings = uniqueBookings.sort((a, b) => parseBookingDate(a.date) - parseBookingDate(b.date));
    const currentIdx = sortedBookings.findIndex(b => String(b.bookingId).trim() === String(bookingId).trim() || String(b.id).trim() === String(bookingId).trim());
    if (currentIdx !== -1 && currentIdx < sortedBookings.length - 1) {
      nextBooking = sortedBookings[currentIdx + 1];
    }
  }

  if (alertMsg) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", fontFamily: "'Montserrat', sans-serif" }}>
        <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", color: "#991b1b", padding: "24px 40px", borderRadius: "12px", textAlign: "center" }}>
          <h2>{alertMsg}</h2>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", fontFamily: "'Montserrat', sans-serif" }}>
        <div style={{ fontSize: "1.2rem", fontWeight: "700", color: "#cf2e2e" }}>Loading Travel Memory Book...</div>
      </div>
    );
  }

  const tripDate = booking ? parseBookingDate(booking.date) : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  tripDate.setHours(0, 0, 0, 0);
  const isFuture = tripDate.getTime() > today.getTime();

  return (
    <div style={{
      backgroundImage: `url(${travelMemoryBg})`,
      backgroundRepeat: "no-repeat",
      backgroundSize: "100% 100%",
      backgroundPosition: "center",
      backgroundAttachment: "fixed",
      minHeight: "100vh",
      fontFamily: "'Montserrat', sans-serif",
      color: "#1e293b",
      padding: "40px 20px"
    }}>
      <div style={{ maxWidth: "800px", margin: "0 auto" }}>
        
        {/* Navigation back and Next Trip Widget */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", marginBottom: "24px", gap: "16px" }}>
          <button 
            onClick={() => navigate("/dashboard")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "none",
              border: "none",
              color: "#64748b",
              fontSize: "0.9rem",
              fontWeight: "700",
              cursor: "pointer",
              padding: "8px 0"
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
            Back to Dashboard
          </button>

          {nextBooking && (
            <div style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "12px",
              background: "rgba(255, 255, 255, 0.95)",
              border: "1.5px solid #e2e8f0",
              borderRadius: "12px",
              padding: "8px 16px",
              boxShadow: "0 4px 10px rgba(0,0,0,0.03)",
              fontSize: "0.85rem",
              fontWeight: "700"
            }}>
              <span style={{ color: "#64748b" }}>Next Trip ID: <strong style={{ color: "#cf2e2e" }}>{nextBooking.bookingId || nextBooking.id}</strong></span>
              <button
                onClick={() => navigate(`/travel-memory/${nextBooking.bookingId || nextBooking.id}`)}
                style={{
                  background: "#cf2e2e",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "6px",
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: "800",
                  cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseOver={(e) => e.currentTarget.style.background = "#b02525"}
                onMouseOut={(e) => e.currentTarget.style.background = "#cf2e2e"}
              >
                View Next Memory
              </button>
            </div>
          )}
        </div>

        {/* Top Header Card */}
        <div style={{
          background: "linear-gradient(135deg, #cf2e2e 0%, #a81c1c 100%)",
          borderRadius: "20px",
          padding: "30px",
          color: "#ffffff",
          boxShadow: "0 10px 30px rgba(207, 46, 46, 0.25)",
          marginBottom: "30px",
          textAlign: "left"
        }}>
          <span style={{ fontSize: "0.8rem", fontWeight: "800", color: "#ffebeb", letterSpacing: "2px", textTransform: "uppercase", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            {isFuture ? "TRIP PLANNER" : "PERSONAL JOURNAL"}
          </span>
          <h1 style={{ fontSize: "2rem", fontWeight: "900", margin: "8px 0 24px 0", letterSpacing: "-0.5px", color: "#ffffff" }}>
            {isFuture ? "Travel Planner" : "Travel Memory Book"}
          </h1>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "20px" }}>
            <div>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: "600", textTransform: "uppercase" }}>Route</span>
              <span style={{ display: "block", fontSize: "1.1rem", fontWeight: "800", color: "#f8fafc", marginTop: "4px" }}>
                {booking.from} &rarr; {booking.to}
              </span>
            </div>
            <div>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: "600", textTransform: "uppercase" }}>Journey Date</span>
              <span style={{ display: "block", fontSize: "1.1rem", fontWeight: "800", color: "#f8fafc", marginTop: "4px" }}>
                {booking.date}
              </span>
            </div>
            <div>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: "600", textTransform: "uppercase" }}>Bus Service</span>
              <span style={{ display: "block", fontSize: "0.95rem", fontWeight: "700", color: "#cbd5e1", marginTop: "4px" }}>
                {booking.busName}
              </span>
            </div>
            <div>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: "600", textTransform: "uppercase" }}>Seat Number</span>
              <span style={{ display: "block", fontSize: "0.95rem", fontWeight: "700", color: "#cbd5e1", marginTop: "4px" }}>
                Seat {booking.seat}
              </span>
            </div>
          </div>
        </div>

        {/* Memory Form (Create/Edit mode) */}
        {(!isSaved || isEditing) ? (
          isFuture ? (
            /* Future Trip: Travel Planner Form */
            <div style={{
              background: "#ffffff",
              border: "1.5px solid #e2e8f0",
              borderRadius: "20px",
              padding: "30px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.02)",
              textAlign: "left"
            }}>
              <h2 style={{ fontSize: "1.3rem", fontWeight: "800", marginBottom: "20px", color: "#0f172a" }}>
                {isEditing ? "Edit Your Travel Plan" : "Plan Your Upcoming Journey"}
              </h2>

              {/* Packing checklist */}
              <div style={{ marginBottom: "24px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                  Packing Checklist
                </label>
                
                <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
                  <input 
                    type="text" 
                    value={newPackItem}
                    onChange={(e) => setNewPackItem(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addChecklistItem()}
                    placeholder="Add item (e.g. Camera)"
                    style={{
                      flex: "1",
                      padding: "12px 16px",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "10px",
                      fontSize: "0.9rem"
                    }}
                  />
                  <button 
                    type="button" 
                    onClick={addChecklistItem}
                    style={{
                      padding: "12px 24px",
                      background: "#0f172a",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "10px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Add Item
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {packingChecklist.map((item) => (
                    <div 
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "#f8fafc",
                        padding: "10px 16px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0"
                      }}
                    >
                      <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "0.95rem", color: item.checked ? "#94a3b8" : "#1e293b", textDecoration: item.checked ? "line-through" : "none", fontWeight: "600", width: "100%" }}>
                        <input 
                          type="checkbox" 
                          checked={item.checked} 
                          onChange={() => toggleChecklistItem(item.id)}
                          style={{ width: "18px", height: "18px", accentColor: "#cf2e2e", cursor: "pointer" }}
                        />
                        {item.text}
                      </label>
                      <button 
                        type="button"
                        onClick={() => removeChecklistItem(item.id)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#ef4444",
                          cursor: "pointer",
                          fontWeight: "800",
                          fontSize: "1.1rem"
                        }}
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Places to Visit */}
              <div style={{ marginBottom: "24px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  Places to Visit
                </label>
                
                <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
                  <input 
                    type="text" 
                    value={newVisitPlace}
                    onChange={(e) => setNewVisitPlace(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addPlaceToVisit()}
                    placeholder="e.g. Cubbon Park"
                    style={{
                      flex: "1",
                      padding: "12px 16px",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "10px",
                      fontSize: "0.9rem"
                    }}
                  />
                  <button 
                    type="button" 
                    onClick={addPlaceToVisit}
                    style={{
                      padding: "12px 24px",
                      background: "#0f172a",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "10px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Add Place
                  </button>
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {placesToVisit.map((place) => (
                    <span 
                      key={place}
                      style={{
                        background: "#f1f5f9",
                        border: "1px solid #cbd5e1",
                        borderRadius: "20px",
                        padding: "6px 14px",
                        fontSize: "0.85rem",
                        fontWeight: "700",
                        color: "#475569",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      {place}
                      <button 
                        type="button"
                        onClick={() => removePlaceToVisit(place)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#94a3b8",
                          cursor: "pointer",
                          fontWeight: "900",
                          fontSize: "0.95rem",
                          padding: 0,
                          display: "inline-flex"
                        }}
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Personal Notes */}
              <div style={{ marginBottom: "28px" }}>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Personal Notes
                </label>
                <textarea
                  value={personalNotes}
                  onChange={(e) => setPersonalNotes(e.target.value)}
                  placeholder="Write any thoughts, plans, hotel bookings or details here..."
                  style={{
                    width: "100%",
                    minHeight: "150px",
                    padding: "16px",
                    borderRadius: "12px",
                    border: "1.5px solid #cbd5e1",
                    fontSize: "0.95rem",
                    fontFamily: "inherit",
                    boxSizing: "border-box",
                    resize: "vertical"
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => setIsEditing(false)}
                    style={{
                      padding: "12px 24px",
                      background: "#f1f5f9",
                      color: "#475569",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "10px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                )}
                <button 
                  type="button" 
                  onClick={saveMemory}
                  style={{
                    padding: "12px 30px",
                    background: "#cf2e2e",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "10px",
                    fontWeight: "700",
                    cursor: "pointer",
                    boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)"
                  }}
                >
                  Save Travel Plan
                </button>
              </div>
            </div>
          ) : (
            /* Today/Past Trip: Travel Memory Form */
            <div style={{
              background: "#ffffff",
              border: "1.5px solid #e2e8f0",
              borderRadius: "20px",
              padding: "30px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.02)",
              textAlign: "left"
            }}>
              <h2 style={{ fontSize: "1.3rem", fontWeight: "800", marginBottom: "20px", color: "#0f172a" }}>
                {isEditing ? "Edit Your Travel Story" : "Capture Your Journey"}
              </h2>

              {/* experience story textarea */}
              <div style={{ marginBottom: "24px" }}>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  Share Journey Experience
                </label>
                <textarea
                  value={experienceText}
                  onChange={(e) => setExperienceText(e.target.value)}
                  placeholder="Tell us about your journey...&#10;&#10;Where did you visit?&#10;&#10;What memorable experiences did you have?&#10;&#10;How was your trip?&#10;&#10;Share your story..."
                  style={{
                    width: "100%",
                    minHeight: "150px",
                    padding: "16px",
                    borderRadius: "12px",
                    border: "1.5px solid #cbd5e1",
                    fontSize: "0.95rem",
                    fontFamily: "inherit",
                    boxSizing: "border-box",
                    resize: "vertical"
                  }}
                />
              </div>

              {/* Places visited tagging */}
              <div style={{ marginBottom: "28px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  Places Visited
                </label>
                
                <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
                  <input 
                    type="text" 
                    value={placeInput}
                    onChange={(e) => setPlaceInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addPlace()}
                    placeholder="e.g. Bangalore Palace"
                    style={{
                      flex: "1",
                      padding: "12px 16px",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "10px",
                      fontSize: "0.9rem"
                    }}
                  />
                  <button 
                    type="button" 
                    onClick={addPlace}
                    style={{
                      padding: "12px 24px",
                      background: "#0f172a",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "10px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Add Place
                  </button>
                </div>

                {/* Tag Chips Grid */}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {placesVisited.map((place) => (
                    <span 
                      key={place}
                      style={{
                        background: "#f1f5f9",
                        border: "1px solid #cbd5e1",
                        borderRadius: "20px",
                        padding: "6px 14px",
                        fontSize: "0.85rem",
                        fontWeight: "700",
                        color: "#475569",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      {place}
                      <button 
                        type="button"
                        onClick={() => removePlace(place)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#94a3b8",
                          cursor: "pointer",
                          fontWeight: "900",
                          fontSize: "0.95rem",
                          padding: 0,
                          display: "inline-flex"
                        }}
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Photo Uploader */}
              <div style={{ marginBottom: "30px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", fontWeight: "800", color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                  Upload Travel Photos (Max 10)
                </label>

                <div style={{ position: "relative", marginBottom: "16px" }}>
                  <input 
                    type="file" 
                    multiple 
                    accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm,video/ogg,video/quicktime" 
                    onChange={handleImageUpload}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: "100%",
                      opacity: 0,
                      cursor: "pointer",
                      zIndex: 10
                    }}
                  />
                  <div style={{
                    border: "2px dashed #cbd5e1",
                    borderRadius: "12px",
                    padding: "30px",
                    textAlign: "center",
                    background: "#f8fafc",
                    cursor: "pointer",
                    transition: "border 0.2s"
                  }}>
                    <span style={{ fontSize: "0.9rem", fontWeight: "700", color: "#cf2e2e" }}>
                      + Add Photos
                    </span>
                    <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>
                      Supported formats: jpg, jpeg, png, webp, mp4, webm, ogg, mov
                    </span>
                  </div>
                </div>

                {/* Preview image grid */}
                {images.length > 0 && (
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(5, 1fr)",
                    gap: "10px"
                  }}>
                    {images.map((img, index) => (
                      <div 
                        key={index}
                        style={{
                          position: "relative",
                          aspectRatio: "1/1",
                          borderRadius: "8px",
                          overflow: "hidden",
                          border: "1px solid #cbd5e1"
                        }}
                      >
                        {img.startsWith("data:video/") ? (
                          <video src={img} style={{ width: "100%", height: "100%", objectFit: "cover" }} muted loop playsInline autoPlay />
                        ) : (
                          <img 
                            src={img} 
                            alt="Preview" 
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        )}
                        <button 
                          type="button"
                          onClick={() => removeImage(index)}
                          style={{
                            position: "absolute",
                            top: "4px",
                            right: "4px",
                            background: "rgba(15, 23, 42, 0.75)",
                            color: "#ffffff",
                            border: "none",
                            borderRadius: "50%",
                            width: "20px",
                            height: "20px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                            fontWeight: "900"
                          }}
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => setIsEditing(false)}
                    style={{
                      padding: "12px 24px",
                      background: "#f1f5f9",
                      color: "#475569",
                      border: "1.5px solid #cbd5e1",
                      borderRadius: "10px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                )}
                <button 
                  type="button" 
                  onClick={saveMemory}
                  style={{
                    padding: "12px 30px",
                    background: "#cf2e2e",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "10px",
                    fontWeight: "700",
                    cursor: "pointer",
                    boxShadow: "0 4px 12px rgba(207, 46, 46, 0.2)"
                  }}
                >
                  Save Memory
                </button>
              </div>
            </div>
          )
        ) : (
          isFuture ? (
            /* Future Trip: Saved Travel Planner View */
            <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
              
              {/* Confirmation status banner */}
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #e2e8f0",
                borderRadius: "20px",
                padding: "24px 30px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "0 4px 15px rgba(0,0,0,0.01)"
              }}>
                <div style={{ textAlign: "left" }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: "800", color: "#10b981", textTransform: "uppercase" }}>
                    ✓ Travel Plan Saved
                  </span>
                  <div style={{ display: "flex", gap: "16px", marginTop: "6px", fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>
                    <span>Checklist Items: {packingChecklist.length}</span>
                    <span>Places to Visit: {placesToVisit.length}</span>
                  </div>
                </div>
                
                <div style={{ display: "flex", gap: "10px" }}>
                  <button 
                    type="button"
                    onClick={() => setIsEditing(true)}
                    style={{ padding: "8px 16px", background: "#ffffff", color: "#cf2e2e", border: "1.5px solid #cf2e2e", borderRadius: "8px", fontWeight: "700", fontSize: "0.85rem", cursor: "pointer" }}
                  >
                    Edit Plan
                  </button>
                  <button 
                    type="button"
                    onClick={deleteMemory}
                    style={{ padding: "8px 16px", background: "#fee2e2", color: "#ef4444", border: "1.5px solid #fca5a5", borderRadius: "8px", fontWeight: "700", fontSize: "0.85rem", cursor: "pointer" }}
                  >
                    Delete Plan
                  </button>
                </div>
              </div>

              {/* Travel Planner Details panel */}
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #e2e8f0",
                borderRadius: "20px",
                padding: "30px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.01)",
                textAlign: "left",
                display: "flex",
                flexDirection: "column",
                gap: "24px"
              }}>
                {/* Packing Checklist */}
                <div>
                  <h3 style={{ fontSize: "1.1rem", fontWeight: "800", color: "#0f172a", marginBottom: "12px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    Packing Checklist
                  </h3>
                  {packingChecklist.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      {packingChecklist.map((item) => (
                        <div key={item.id} style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "0.95rem", color: item.checked ? "#94a3b8" : "#334155", textDecoration: item.checked ? "line-through" : "none", fontWeight: "600" }}>
                          <input 
                            type="checkbox" 
                            checked={item.checked} 
                            onChange={() => {
                              const updated = packingChecklist.map(i => i.id === item.id ? { ...i, checked: !i.checked } : i);
                              setPackingChecklist(updated);
                              const userMobile = getUserMobile(loggedInUser);
                              const memories = JSON.parse(localStorage.getItem("jt_travel_memories") || "[]");
                              const index = memories.findIndex(m => String(m.bookingId).trim() === String(bookingId).trim() && String(m.userId).trim() === String(userMobile).trim());
                              if (index > -1) {
                                memories[index].packingChecklist = updated;
                                localStorage.setItem("jt_travel_memories", JSON.stringify(memories));
                              }
                            }}
                            style={{ width: "16px", height: "16px", accentColor: "#cf2e2e" }}
                          />
                          {item.text}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: "0.9rem", color: "#64748b", fontStyle: "italic" }}>No packing items added yet.</span>
                  )}
                </div>

                {/* Places to Visit */}
                <div>
                  <h3 style={{ fontSize: "1.1rem", fontWeight: "800", color: "#0f172a", marginBottom: "12px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#cf2e2e" strokeWidth="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    Places to Visit
                  </h3>
                  {placesToVisit.length > 0 ? (
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {placesToVisit.map((p) => (
                        <span 
                          key={p}
                          style={{
                            background: "#e0e7ff",
                            color: "#3730a3",
                            border: "1px solid #c7d2fe",
                            borderRadius: "20px",
                            padding: "6px 14px",
                            fontSize: "0.82rem",
                            fontWeight: "700"
                          }}
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: "0.9rem", color: "#64748b", fontStyle: "italic" }}>No places added yet.</span>
                  )}
                </div>

                {/* Personal Notes */}
                {personalNotes.trim() && (
                  <div>
                    <h3 style={{ fontSize: "1.1rem", fontWeight: "800", color: "#0f172a", marginBottom: "8px" }}>
                      Personal Notes
                    </h3>
                    <p style={{
                      fontSize: "0.95rem",
                      lineHeight: "1.6",
                      color: "#334155",
                      whiteSpace: "pre-line",
                      background: "#f8fafc",
                      padding: "16px",
                      borderRadius: "12px",
                      border: "1px solid #e2e8f0",
                      margin: 0
                    }}>
                      {personalNotes}
                    </p>
                  </div>
                )}
              </div>

            </div>
          ) : (
            /* Today/Past Trip: Saved Memory view */
            <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
              
              {/* Confirmation status banner */}
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #e2e8f0",
                borderRadius: "20px",
                padding: "24px 30px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "0 4px 15px rgba(0,0,0,0.01)"
              }}>
                <div style={{ textAlign: "left" }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: "800", color: "#10b981", textTransform: "uppercase" }}>
                    ✓ Memory Saved Successfully
                  </span>
                  <div style={{ display: "flex", gap: "16px", marginTop: "6px", fontSize: "0.85rem", color: "#64748b", fontWeight: "700" }}>
                    <span>Photos Added: {images.length}</span>
                    <span>Places Visited: {placesVisited.length}</span>
                  </div>
                </div>
                
                <div style={{ display: "flex", gap: "10px" }}>
                  <button 
                    type="button"
                    onClick={() => {
                      const el = document.getElementById("memory-gallery-sec");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    style={{ padding: "8px 16px", background: "#f1f5f9", color: "#475569", border: "1.5px solid #cbd5e1", borderRadius: "8px", fontWeight: "700", fontSize: "0.85rem", cursor: "pointer" }}
                  >
                    View Gallery
                  </button>
                  <button 
                    type="button"
                    onClick={() => setIsEditing(true)}
                    style={{ padding: "8px 16px", background: "#ffffff", color: "#cf2e2e", border: "1.5px solid #cf2e2e", borderRadius: "8px", fontWeight: "700", fontSize: "0.85rem", cursor: "pointer" }}
                  >
                    Edit Memory
                  </button>
                  <button 
                    type="button"
                    onClick={deleteMemory}
                    style={{ padding: "8px 16px", background: "#fee2e2", color: "#ef4444", border: "1.5px solid #fca5a5", borderRadius: "8px", fontWeight: "700", fontSize: "0.85rem", cursor: "pointer" }}
                  >
                    Delete Memory
                  </button>
                </div>
              </div>

              {/* Travel Diary Story panel */}
              <div style={{
                background: "#ffffff",
                border: "1.5px solid #e2e8f0",
                borderRadius: "20px",
                padding: "30px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.01)",
                textAlign: "left"
              }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: "900", color: "#0f172a", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "0.5px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                  Travel Diary
                </h3>
                
                <p style={{
                  fontSize: "1rem",
                  lineHeight: "1.8",
                  color: "#334155",
                  whiteSpace: "pre-line",
                  background: "#f8fafc",
                  padding: "20px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  fontStyle: "italic",
                  margin: "0 0 24px 0"
                }}>
                  "{experienceText}"
                </p>

                {placesVisited.length > 0 && (
                  <div>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", fontWeight: "800", color: "#64748b", textTransform: "uppercase", marginBottom: "10px", letterSpacing: "0.5px" }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      Places Visited
                    </span>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {placesVisited.map((p) => (
                        <span 
                          key={p}
                          style={{
                            background: "#e0e7ff",
                            color: "#3730a3",
                            border: "1px solid #c7d2fe",
                            borderRadius: "20px",
                            padding: "6px 14px",
                            fontSize: "0.82rem",
                            fontWeight: "700"
                          }}
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Photo Gallery Panel */}
              {images.length > 0 && (
                <div 
                  id="memory-gallery-sec"
                  style={{
                    background: "#ffffff",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "20px",
                    padding: "30px",
                    boxShadow: "0 4px 15px rgba(0,0,0,0.01)",
                    textAlign: "left"
                  }}
                >
                  <h3 style={{ fontSize: "1.2rem", fontWeight: "900", color: "#0f172a", marginBottom: "20px", textTransform: "uppercase", letterSpacing: "0.5px", display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#cf2e2e" }}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                    Memory Gallery
                  </h3>
                  
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: "16px"
                  }}>
                    {images.map((img, idx) => (
                      <div 
                        key={idx}
                        onClick={() => setActiveLightbox(img)}
                        style={{
                          aspectRatio: "4/3",
                          borderRadius: "12px",
                          overflow: "hidden",
                          border: "1px solid #cbd5e1",
                          cursor: "zoom-in",
                          transition: "transform 0.2s"
                        }}
                        onMouseOver={(e) => e.currentTarget.style.transform = "scale(1.02)"}
                        onMouseOut={(e) => e.currentTarget.style.transform = "scale(1.0)"}
                      >
                        {img.startsWith("data:video/") ? (
                          <video 
                            src={img} 
                            style={{ width: "100%", height: "100%", objectFit: "cover" }} 
                            muted 
                            loop 
                            playsInline
                          />
                        ) : (
                          <img 
                            src={img} 
                            alt="Gallery" 
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )
        )}

      </div>

      {/* Lightbox Enlargement Modal */}
      {activeLightbox && (
        <div 
          onClick={() => setActiveLightbox(null)}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(15, 23, 42, 0.9)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "zoom-out",
            animation: "fadeIn 0.2s ease"
          }}
        >
          {activeLightbox.startsWith("data:video/") ? (
            <video 
              src={activeLightbox} 
              controls 
              autoPlay 
              style={{
                maxWidth: "90%",
                maxHeight: "90%",
                borderRadius: "12px",
                boxShadow: "0 25px 50px rgba(0, 0, 0, 0.5)",
                border: "2px solid #ffffff"
              }}
            />
          ) : (
            <img 
              src={activeLightbox} 
              alt="Enlarged" 
              style={{
                maxWidth: "90%",
                maxHeight: "90%",
                borderRadius: "12px",
                boxShadow: "0 25px 50px rgba(0, 0, 0, 0.5)",
                border: "2px solid #ffffff",
                objectFit: "contain"
              }}
            />
          )}
        </div>
      )}

    </div>
  );
};

export default TravelMemoryPage;
