import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header from './components/Header';
import ProtectedRoute from './components/ProtectedRoute';
import SupportWidget from './components/SupportWidget';
import Home from './pages/Home';
import HotelDetail from './pages/HotelDetail';
import AuthPage from './pages/AuthPage';
import Bookings from './pages/Bookings';
import AdminDashboard from './pages/AdminDashboard';

function AppFrame() {
  const { user } = useAuth();
  return <>
    <Header />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/hotels/:hotelId" element={<HotelDetail />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/bookings" element={<ProtectedRoute role="customer"><Bookings /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    {user?.role === 'customer' && <SupportWidget />}
  </>;
}

export default function App() {
  return <AuthProvider><BrowserRouter><AppFrame /></BrowserRouter></AuthProvider>;
}
