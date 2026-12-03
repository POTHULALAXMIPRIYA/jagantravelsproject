import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './App.css';
import LandingPage from './components/JaganTravels/LandingPage.jsx';
import Dashboard from './components/JaganTravels/Dashboard.jsx';
import TravelMemoryPage from './components/JaganTravels/TravelMemoryPage.jsx';
import AdminDashboard from './components/JaganTravels/AdminDashboard.jsx';
import TravelInsights from "./pages/TravelInsights";
import { UserProvider } from './context/UserContext.jsx';

function App() {
  return (
    <UserProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/admin-dashboard" element={<AdminDashboard />} />
          <Route path="/travel-memory/:bookingId" element={<TravelMemoryPage />} />
          <Route path="/travel-insights" element={<TravelInsights />} />
        </Routes>
      </BrowserRouter>
    </UserProvider>
  );
}

export default App;

