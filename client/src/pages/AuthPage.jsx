import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Hotel, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />;

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const currentUser = isRegister ? await register(form) : await login({ email: form.email, password: form.password });
      navigate(location.state?.from || (currentUser.role === 'admin' ? '/admin' : '/'), { replace: true });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="auth-layout">
      <div className="auth-visual"><img src="https://images.unsplash.com/photo-1601918774946-25832a4be0d6?auto=format&fit=crop&w=1400&q=90" alt="Hotel interior" /><div className="auth-visual-copy"><div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> ROOMKEY COLLECTION</div><h2>Good stays<br /><em>start here.</em></h2><p>A little place to plan your next somewhere.</p></div></div>
      <div className="auth-form-side"><Link to="/" className="back-link"><ArrowLeft size={16} /> Back to explore</Link><div className="auth-card"><div className="auth-brand"><span className="brand-mark"><Hotel size={18} /></span> roomkey<span className="brand-dot">.</span></div><div className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT STAY</div><h1>{isRegister ? 'Create your account.' : 'Welcome back.'}</h1><p className="auth-subtitle">{isRegister ? 'Join Roomkey and keep your favourite stays in one place.' : 'Sign in to manage your reservations and saved stays.'}</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={submit} className="auth-form">
          {isRegister && <label className="form-field"><span>FULL NAME</span><div><UserRound size={17} /><input required autoComplete="name" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div></label>}
          <label className="form-field"><span>EMAIL ADDRESS</span><div><Mail size={17} /><input required type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div></label>
          <label className="form-field"><span>PASSWORD</span><div><LockKeyhole size={17} /><input required type="password" minLength={isRegister ? 8 : 1} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div></label>
          <button className="button button-dark button-full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <span>↗</span></button>
        </form>
        <p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to Roomkey?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>
        <p className="auth-footnote">By continuing, you agree to our booking terms and privacy policy.</p>
      </div></div>
    </main>
  );
}
