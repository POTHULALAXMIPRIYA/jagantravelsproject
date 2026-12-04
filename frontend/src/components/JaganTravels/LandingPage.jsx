import { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import "./JaganTravels.css";
import busImage from "../../assets/bus_image.png";
import { API_BASE_URL } from "../../services/api.js";
import { UserContext } from "../../context/UserContext.jsx";

export default function LandingPage() {
  const navigate = useNavigate();
  const { setLoggedInUser } = useContext(UserContext);
  const [flipped, setFlipped] = useState(false);
  const [loginRole, setLoginRole] = useState("passenger");
  const [loginData, setLoginData] = useState({ mobile: "", password: "" });
  const [signupData, setSignupData] = useState({ name: "", mobile: "", email: "", password: "", role: "passenger" });
  const [themeIndex, setThemeIndex] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [customAlert, setCustomAlert] = useState({ show: false, message: "", onClose: null });
  const [isBusHovered, setIsBusHovered] = useState(false);
  const themes = [
    
    { hue: 0, accent: "#8a1a9b", lightAccent: "#fae8ff", gradient: "linear-gradient(135deg, #1d0d46 0%, #8a1a9b 50%, #10b981 100%)", roleBg: "#8a1a9b", roleShadow: "0 4px 15px rgba(138, 26, 155, 0.35)", btnShadow: "0 8px 24px rgba(138, 26, 155, 0.3)" },
    
    { hue: 275, accent: "#0054a6", lightAccent: "#e6f2ff", gradient: "linear-gradient(135deg, #07193f 0%, #0054a6 50%, #00d2ff 100%)", roleBg: "#0054a6", roleShadow: "0 4px 15px rgba(0,84,166,0.35)", btnShadow: "0 8px 24px rgba(0,84,166,0.3)" },
    
    { hue: 65, accent: "#e31b23", lightAccent: "#ffebee", gradient: "linear-gradient(135deg, #3d070c 0%, #e31b23 50%, #ff7675 100%)", roleBg: "#e31b23", roleShadow: "0 4px 15px rgba(227,27,35,0.35)", btnShadow: "0 8px 24px rgba(227,27,35,0.3)" },
   
    { hue: 105, accent: "#ffc20e", lightAccent: "#fffde7", gradient: "linear-gradient(135deg, #3f3207 0%, #ffc20e 50%, #ffeaa7 100%)", roleBg: "#ffc20e", roleShadow: "0 4px 15px rgba(255,194,14,0.35)", btnShadow: "0 8px 24px rgba(255,194,14,0.3)" },
    
    { hue: 190, accent: "#39b54a", lightAccent: "#e8f5e9", gradient: "linear-gradient(135deg, #083f12 0%, #39b54a 50%, #55efc4 100%)", roleBg: "#39b54a", roleShadow: "0 4px 15px rgba(57,181,74,0.35)", btnShadow: "0 8px 24px rgba(57,181,74,0.3)" },
   
    { hue: 95, accent: "#f7931e", lightAccent: "#fff3e0", gradient: "linear-gradient(135deg, #442204 0%, #f7931e 50%, #ffeaa7 100%)", roleBg: "#f7931e", roleShadow: "0 4px 15px rgba(247,147,30,0.35)", btnShadow: "0 8px 24px rgba(247,147,30,0.3)" },
    
    { hue: 240, accent: "#00a99d", lightAccent: "#e0f2f1", gradient: "linear-gradient(135deg, #033c39 0%, #00a99d 50%, #81ecec 100%)", roleBg: "#00a99d", roleShadow: "0 4px 15px rgba(0,169,157,0.35)", btnShadow: "0 8px 24px rgba(0,169,157,0.3)" }
  ];

  const showAlert = (message, onClose = null) => {
    setCustomAlert({ show: true, message, onClose });
  };

  useEffect(() => {
    const currentUser = localStorage.getItem("jt_current_user");
    if (currentUser) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!loginData.mobile || !loginData.password) {
      showAlert("Please fill in all fields.");
      return;
    }

    try {
      const response = await axios.post(`${API_BASE_URL}/api/auth/login`, {
        email: loginData.mobile,
        password: loginData.password,
        role: loginRole.toUpperCase()
      });

      if (response.data === "Invalid Credentials") {
        showAlert(`Invalid credentials or role! Please check your ${loginRole === "admin" ? "email" : "mobile/email"} and password.`);
      } else if (response.data && typeof response.data === "object") {
        showAlert(`Welcome back, ${response.data.name || response.data.fullName || "User"}! Login successful.`, () => {
          setLoginData({ mobile: "", password: "" });
          localStorage.setItem("jt_current_user", JSON.stringify(response.data));
          if (setLoggedInUser) {
            setLoggedInUser(response.data);
          }
          navigate("/dashboard");
        });
      } else {
        showAlert(`Invalid credentials or role! Please check your ${loginRole === "admin" ? "email" : "mobile/email"} and password.`);
      }
    } catch (error) {
      showAlert(`Invalid credentials or role! Please check your ${loginRole === "admin" ? "email" : "mobile/email"} and password.`);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    const isCtrlAdmin = signupData.role === "admin";
    if (isCtrlAdmin) {
      if (!signupData.email || !signupData.password) {
        showAlert("Please fill in all fields.");
        return;
      }
    } else {
      if (!signupData.name || !signupData.mobile || !signupData.email || !signupData.password) {
        showAlert("Please fill in all fields.");
        return;
      }
    }

    const finalEmail = signupData.email.trim();
    const finalMobile = isCtrlAdmin ? finalEmail : signupData.mobile.trim();
    const finalName = isCtrlAdmin ? "Admin" : signupData.name.trim();

    try {
      const response = await axios.post(`${API_BASE_URL}/api/auth/register`, {
        fullName: finalName,
        mobile: finalMobile,
        email: finalEmail,
        password: signupData.password,
        role: signupData.role.toUpperCase()
      });

      if (response.data === "Registration Successful") {
        showAlert("Sign up successful! Please log in.", () => {
          setLoginData({
            mobile: finalMobile,
            password: signupData.password
          });
          setFlipped(false);
        });
      } else if (response.data === "Email already exists") {
        showAlert("A user with this mobile number or email already exists.");
      } else {
        showAlert(response.data || "Registration failed. Please try again.");
      }
    } catch (error) {
      if (error.response && error.response.data === "Email already exists") {
        showAlert("A user with this mobile number or email already exists.");
      } else {
        showAlert(error.response?.data || "Registration failed. Please try again.");
      }
    }
  };

  return (
    <div className="jt-landing-page" style={{ "--dyn-bus-hue": themes[themeIndex].hue + "deg", "--dyn-btn-grad": themes[themeIndex].gradient, "--dyn-role-bg": themes[themeIndex].roleBg, "--dyn-role-shadow": themes[themeIndex].roleShadow, "--dyn-btn-shadow": themes[themeIndex].btnShadow, "--dyn-accent": themes[themeIndex].accent, "--dyn-accent-light": themes[themeIndex].lightAccent }}>
      <div className="jt-landing-bg-overlay"></div>
      
      {/* Top Left Logo Header */}
      <div className="jt-logo-header-wrap">
        <div className="jt-logo-graphics">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 3H12V6H7.5V17C7.5 19.2 5.8 21 3.5 21C2.5 21 1.5 20.5 1 19.5H3.5C4 19.5 4.5 19 4.5 18.5V6H3V3Z" fill="var(--dyn-accent-light)"/>
            <path d="M12 3H21V6H18V21H15V6H12V3Z" fill="var(--dyn-accent)"/>
          </svg>
        </div>
        <div className="jt-logo-text-details">
          <div className="jt-logo-brand-main">JAGAN</div>
          <div className="jt-logo-brand-sub">TRAVELS</div>
        </div>
      </div>

      <div className="jt-scene">
        <div className="jt-left-panel">
          <div className="jt-hero-content">
            <h1 className="jt-hero-title">
              YOUR JOURNEY <br />
              <span className="jt-hero-gradient">OUR PRIDE</span>
            </h1>
            <div className="jt-hero-dots">
              <span className="jt-dot"></span>
              <span className="jt-dot"></span>
              <span className="jt-dot"></span>
            </div>
            <p className="jt-hero-tagline">Travel safe. Travel smart.</p>
          </div>

          <div 
            className="jt-bus-photo-wrap" 
            onMouseEnter={() => setIsBusHovered(true)}
            onMouseLeave={() => setIsBusHovered(false)}
            onClick={() => {
              setFlipped(!flipped);
              setThemeIndex((prev) => (prev + 1) % themes.length);
            }} 
            title="Click to flip card and change color"
          >
            <img 
              key={themeIndex} 
              src={busImage} 
              alt="Jagan Travels Bus" 
              className="jt-bus-img" 
              style={{
                filter: isBusHovered
                  ? `hue-rotate(${themes[themeIndex].hue}deg) drop-shadow(0 25px 45px rgba(0, 0, 0, 0.4))`
                  : `hue-rotate(${themes[themeIndex].hue}deg) drop-shadow(0 15px 30px rgba(0, 0, 0, 0.5))`
              }}
            />
          </div>
        </div>

        <div className="jt-card-wrap">
          <div className={`jt-card-inner${flipped ? " flipped" : ""}`}>

            <div className="jt-card-face jt-card-front">
              <div className="jt-c-icon-badge">
                <div className="jt-c-icon-wrapper">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                    <path d="M6 21v-2"/>
                    <path d="M18 21v-2"/>
                    <path d="M2 12h20"/>
                    <circle cx="6.5" cy="15.5" r="1.5"/>
                    <circle cx="17.5" cy="15.5" r="1.5"/>
                  </svg>
                </div>
              </div>
              
              <div className="jt-c-head-center">
                <h2 className="jt-c-title">Welcome Back!</h2>
                <p className="jt-c-subtitle">Sign in to continue your journey</p>
              </div>

              <div className="jt-role-switch">
                <div 
                  onClick={() => setLoginRole("passenger")}
                  className={`jt-role-option ${loginRole === "passenger" ? "active" : ""}`}
                >
                  Passenger
                </div>
                <div 
                  onClick={() => setLoginRole("admin")}
                  className={`jt-role-option ${loginRole === "admin" ? "active" : ""}`}
                >
                  Admin
                </div>
              </div>

              <form onSubmit={handleLoginSubmit} className="jt-login-form">
                <div className="jt-input-wrapper">
                  <label htmlFor="login-username" className="jt-f-lbl">
                    {loginRole === "admin" ? "Email Address" : "Email Address / Mobile"}
                  </label>
                  <div className="jt-input-icon-container">
                    <span className="jt-input-icon">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                        <polyline points="22,6 12,13 2,6"/>
                      </svg>
                    </span>
                    <input
                      type="text"
                      name="username"
                      id="login-username"
                      placeholder="Enter your email"
                      autoComplete="username"
                      value={loginData.mobile}
                      onChange={(e) => setLoginData({ ...loginData, mobile: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="jt-input-wrapper">
                  <label htmlFor="login-password" className="jt-f-lbl">Password</label>
                  <div className="jt-input-icon-container">
                    <span className="jt-input-icon">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                      </svg>
                    </span>
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      id="login-password"
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      value={loginData.password}
                      onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                      required
                    />
                    <button 
                      type="button" 
                      className="jt-input-action-btn"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                          <line x1="1" y1="1" x2="23" y2="23"/>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="jt-form-options-row">
                  <label className="jt-remember-me-container">
                    <input 
                      type="checkbox" 
                      checked={rememberMe} 
                      onChange={(e) => setRememberMe(e.target.checked)} 
                    />
                    <span className="jt-checkbox-custom"></span>
                    <span className="jt-checkbox-label">Remember me</span>
                  </label>
                  <a href="#forgot" className="jt-forgot-link" onClick={(e) => { e.preventDefault(); showAlert("Password recovery feature coming soon!"); }}>Forgot Password?</a>
                </div>

                <button type="submit" className="jt-btn jt-btn-gradient">
                  <span>SIGN IN</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"/>
                    <polyline points="12,5 19,12 12,19"/>
                  </svg>
                </button>
              </form>

              <div className="jt-divider-row">
                <span className="jt-divider-line"></span>
                <span className="jt-divider-text">OR</span>
                <span className="jt-divider-line"></span>
              </div>

              <div className="jt-flip-lnk" onClick={() => setFlipped(true)}>
                Don't have an account? <span>Sign Up</span>
              </div>
            </div>

            <div className="jt-card-face jt-card-back">
              <div className="jt-c-icon-badge">
                <div className="jt-c-icon-wrapper">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                    <circle cx="8.5" cy="7" r="4"/>
                    <line x1="20" y1="8" x2="20" y2="14"/>
                    <line x1="23" y1="11" x2="17" y2="11"/>
                  </svg>
                </div>
              </div>

              <div className="jt-c-head-center">
                <h2 className="jt-c-title">Join the Journey!</h2>
                <p className="jt-c-subtitle">Create your Jagan Travels account</p>
              </div>
              
              <div className="jt-role-switch">
                <div 
                  onClick={() => setSignupData({ ...signupData, role: "passenger" })}
                  className={`jt-role-option ${signupData.role === "passenger" ? "active" : ""}`}
                >
                  Passenger
                </div>
                <div 
                  onClick={() => setSignupData({ ...signupData, role: "admin" })}
                  className={`jt-role-option ${signupData.role === "admin" ? "active" : ""}`}
                >
                  Admin
                </div>
              </div>

              <form onSubmit={handleSignupSubmit} className="jt-login-form">
                {signupData.role !== "admin" && (
                  <>
                    <div className="jt-input-wrapper">
                      <label htmlFor="signup-name" className="jt-f-lbl">Full Name</label>
                      <div className="jt-input-icon-container">
                        <span className="jt-input-icon">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                            <circle cx="12" cy="7" r="4"/>
                          </svg>
                        </span>
                        <input
                          type="text"
                          name="name"
                          id="signup-name"
                          placeholder="Enter your name"
                          autoComplete="name"
                          value={signupData.name}
                          onChange={(e) => setSignupData({ ...signupData, name: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="jt-input-wrapper">
                      <label htmlFor="signup-username" className="jt-f-lbl">Mobile Number</label>
                      <div className="jt-input-icon-container">
                        <span className="jt-input-icon">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                          </svg>
                        </span>
                        <input
                          type="text"
                          name="username"
                          id="signup-username"
                          placeholder="Enter mobile number"
                          autoComplete="username"
                          value={signupData.mobile}
                          onChange={(e) => setSignupData({ ...signupData, mobile: e.target.value })}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}
                
                <div className="jt-input-wrapper">
                  <label htmlFor="signup-email" className="jt-f-lbl">Email Address</label>
                  <div className="jt-input-icon-container">
                    <span className="jt-input-icon">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                        <polyline points="22,6 12,13 2,6"/>
                      </svg>
                    </span>
                    <input
                      type="email"
                      name="email"
                      id="signup-email"
                      placeholder="email@example.com"
                      autoComplete="email"
                      value={signupData.email}
                      onChange={(e) => setSignupData({ ...signupData, email: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="jt-input-wrapper">
                  <label htmlFor="signup-password" className="jt-f-lbl">Password</label>
                  <div className="jt-input-icon-container">
                    <span className="jt-input-icon">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                      </svg>
                    </span>
                    <input
                      type={showSignupPassword ? "text" : "password"}
                      name="password"
                      id="signup-password"
                      placeholder="Min 8 chars"
                      autoComplete="new-password"
                      value={signupData.password}
                      onChange={(e) => setSignupData({ ...signupData, password: e.target.value })}
                      required
                    />
                    <button 
                      type="button" 
                      className="jt-input-action-btn"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                    >
                      {showSignupPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                          <line x1="1" y1="1" x2="23" y2="23"/>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <button type="submit" className="jt-btn jt-btn-gradient">Create Account</button>
              </form>

              <div className="jt-divider-row">
                <span className="jt-divider-line"></span>
                <span className="jt-divider-text">OR</span>
                <span className="jt-divider-line"></span>
              </div>

              <div className="jt-flip-lnk" onClick={() => setFlipped(false)}>
                Already a member? <span>Sign in instead</span>
              </div>
            </div>

          </div>
        </div>
      </div>

      <div className="jt-features-bar-container">
        <div className="jt-features-bar-inner">
          <div className="jt-feature-card">
            <div className="jt-feature-icon-wrapper">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                <path d="M6 21v-2"/>
                <path d="M18 21v-2"/>
                <path d="M2 12h20"/>
                <circle cx="6.5" cy="15.5" r="1.5"/>
                <circle cx="17.5" cy="15.5" r="1.5"/>
              </svg>
            </div>
            <div className="jt-feature-text">Live Bus Tracking</div>
          </div>
          
          <div className="jt-feature-card">
            <div className="jt-feature-icon-wrapper">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v7"/>
                <path d="M3 12h18"/>
                <path d="M6 18h12"/>
                <path d="M10 21h4"/>
                <circle cx="7" cy="15" r="1"/>
                <circle cx="17" cy="15" r="1"/>
              </svg>
            </div>
            <div className="jt-feature-text">Smart Seat Selection</div>
          </div>

          <div className="jt-feature-card">
            <div className="jt-feature-icon-wrapper">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                <polyline points="9,11 11,13 15,9"/>
              </svg>
            </div>
            <div className="jt-feature-text">Secure Payments</div>
          </div>

          <div className="jt-feature-card">
            <div className="jt-feature-icon-wrapper">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2"/>
                <line x1="9" y1="9" x2="15" y2="15"/>
                <line x1="15" y1="9" x2="9" y2="15"/>
              </svg>
            </div>
            <div className="jt-feature-text">Easy Cancellation</div>
          </div>

          <div className="jt-feature-card">
            <div className="jt-feature-icon-wrapper">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6"/>
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
              </svg>
            </div>
            <div className="jt-feature-text">24/7 Customer Support</div>
          </div>
        </div>
      </div>

      <footer className="jt-landing-footer">
        <div className="jt-footer-copyright">
          © 2024 Jagan Travels. All rights reserved.
        </div>
      </footer>

      {customAlert.show && (
        <div className="jt-custom-alert-overlay">
          <div className="jt-custom-alert-box">
            <div className="jt-alert-star">★</div>
            <h4 className="jt-alert-title">Notification</h4>
            <p className="jt-alert-message">{customAlert.message}</p>
            <button
              type="button"
              onClick={() => {
                const cb = customAlert.onClose;
                setCustomAlert({ show: false, message: "", onClose: null });
                if (cb) cb();
              }}
              className="jt-alert-ok-btn"
            >
              OK
            </button>
          </div>
        </div>
      )}

      <svg style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0.01, pointerEvents: 'none', left: '-9999px' }} aria-hidden="true">
        <defs>
          <filter id="selective-bus-color" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1 -1 2 0 -0.1"
              result="purple-mask"
            />
            <feColorMatrix
              type="hueRotate"
              values={themes[themeIndex].hue}
              in="SourceGraphic"
              result="rotated-graphic"
            />
            <feComposite
              in="rotated-graphic"
              in2="purple-mask"
              operator="in"
              result="colored-body"
            />
            <feComposite
              in="colored-body"
              in2="SourceGraphic"
              operator="over"
            />
          </filter>
        </defs>
      </svg>
    </div>
  );
}
