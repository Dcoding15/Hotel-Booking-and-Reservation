import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Hotel, LogOut, UserRound, CalendarDays, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const signOut = () => { logout(); navigate('/'); };
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand"><span className="brand-mark"><Hotel size={19} /></span><span>roomkey<span className="brand-dot">.</span></span></Link>
        <nav className="main-nav">
          <NavLink to="/" end>Explore stays</NavLink>
          {user?.role === 'customer' && <NavLink to="/bookings"><CalendarDays size={15} /> My bookings</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin"><LayoutDashboard size={15} /> Dashboard</NavLink>}
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span className="user-chip"><span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span><span>{user.name.split(' ')[0]}</span></span>
              <button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={17} /></button>
            </>
          ) : <Link className="button button-dark button-small" to="/login"><UserRound size={16} /> Sign in</Link>}
        </div>
      </div>
    </header>
  );
}
