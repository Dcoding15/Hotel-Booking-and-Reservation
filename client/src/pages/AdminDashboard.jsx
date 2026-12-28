import { useCallback, useEffect, useState } from 'react';
import { BarChart3, BedDouble, Building2, CalendarDays, MessageSquare, Plus, TicketPercent, Trash2, Users, Wallet, ChevronDown, RefreshCw } from 'lucide-react';
import { del, get, money, post, put, dateLabel } from '../services/api';
import SupportConsole from '../components/SupportConsole';

const tabs = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'hotels', label: 'Hotels & rooms', icon: Building2 },
  { id: 'bookings', label: 'Bookings', icon: CalendarDays },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'coupons', label: 'Coupons', icon: TicketPercent },
  { id: 'support', label: 'Support', icon: MessageSquare }
];

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [hotels, setHotels] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [expandedHotel, setExpandedHotel] = useState('');
  const [rooms, setRooms] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [hotelForm, setHotelForm] = useState({ name: '', city: '', description: '', image: '', amenities: '' });
  const [roomForm, setRoomForm] = useState({ name: '', type: 'Deluxe', capacity: '2', price: '', image: '' });
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'customer' });
  const [couponForm, setCouponForm] = useState({ code: '', discountType: 'percent', discountValue: '10', maxUses: '' });

  const loadData = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const [stats, hotelList, bookingList, userList, couponList] = await Promise.all([
        get('/admin/analytics'), get('/admin/hotels'), get('/admin/bookings'), get('/admin/users'), get('/admin/coupons')
      ]);
      setAnalytics(stats); setHotels(hotelList); setBookings(bookingList); setUsers(userList); setCoupons(couponList);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function addHotel(event) {
    event.preventDefault(); setError('');
    try {
      await post('/admin/hotels', { ...hotelForm, amenities: hotelForm.amenities.split(',').map((item) => item.trim()).filter(Boolean) });
      setHotelForm({ name: '', city: '', description: '', image: '', amenities: '' }); setNotice('Hotel created.'); await loadData();
    } catch (err) { setError(err.message); }
  }

  async function toggleHotel(hotel) {
    try {
      await put(`/admin/hotels/${hotel._id}`, { ...hotel, isActive: !hotel.isActive });
      setNotice(`${hotel.name} ${hotel.isActive ? 'hidden' : 'published'}.`); await loadData();
    } catch (err) { setError(err.message); }
  }

  async function removeHotel(hotel) {
    if (!window.confirm(`Delete ${hotel.name} and its rooms?`)) return;
    try { await del(`/admin/hotels/${hotel._id}`); setNotice('Hotel deleted.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  async function loadRooms(hotelId) {
    if (expandedHotel === hotelId) { setExpandedHotel(''); return; }
    setExpandedHotel(hotelId);
    try { const list = await get(`/admin/hotels/${hotelId}/rooms`); setRooms((current) => ({ ...current, [hotelId]: list })); }
    catch (err) { setError(err.message); }
  }

  async function addRoom(event, hotelId) {
    event.preventDefault(); setError('');
    try {
      await post(`/admin/hotels/${hotelId}/rooms`, {
        name: roomForm.name, type: roomForm.type, capacity: Number(roomForm.capacity),
        pricePerNightCents: Math.round(Number(roomForm.price) * 100), image: roomForm.image
      });
      setRoomForm({ name: '', type: 'Deluxe', capacity: '2', price: '', image: '' });
      setNotice('Room added.'); setRooms((current) => ({ ...current, [hotelId]: undefined }));
      const list = await get(`/admin/hotels/${hotelId}/rooms`); setRooms((current) => ({ ...current, [hotelId]: list })); await loadData();
    } catch (err) { setError(err.message); }
  }

  async function removeRoom(room) {
    if (!window.confirm(`Delete room ${room.name}?`)) return;
    try { await del(`/admin/rooms/${room._id}`); setRooms((current) => ({ ...current, [room.hotelId]: current[room.hotelId].filter((item) => item._id !== room._id) })); setNotice('Room deleted.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  async function addUser(event) {
    event.preventDefault(); setError('');
    try { await post('/admin/users', userForm); setUserForm({ name: '', email: '', password: '', role: 'customer' }); setNotice('User created.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  async function removeUser(user) {
    if (!window.confirm(`Delete user ${user.name}?`)) return;
    try { await del(`/admin/users/${user._id}`); setNotice('User deleted.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  async function addCoupon(event) {
    event.preventDefault(); setError('');
    try {
      await post('/admin/coupons', { ...couponForm, discountValue: Number(couponForm.discountValue), maxUses: couponForm.maxUses ? Number(couponForm.maxUses) : null });
      setCouponForm({ code: '', discountType: 'percent', discountValue: '10', maxUses: '' }); setNotice('Coupon created.'); await loadData();
    } catch (err) { setError(err.message); }
  }

  async function removeCoupon(coupon) {
    try { await del(`/admin/coupons/${coupon._id}`); setNotice('Coupon deleted.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  async function cancelBooking(booking) {
    if (!window.confirm(`Cancel booking for ${booking.userName || booking.userEmail || 'this customer'}? A paid booking will be refunded via Razorpay.`)) return;
    setError('');
    try { await post(`/admin/bookings/${booking._id}/cancel`); setNotice('Booking cancellation processed.'); await loadData(); }
    catch (err) { setError(err.message); }
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar"><div className="admin-side-title"><span className="eyebrow">ROOMKEY</span><h2>Control<br /><em>room.</em></h2></div><div className="admin-nav-label">WORKSPACE</div><nav>{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={17} /> {label}</button>)}</nav><div className="admin-sidebar-foot"><span className="admin-status-dot" /> All systems operational</div></aside>
      <main className="admin-main"><div className="admin-topbar"><div><div className="eyebrow"><span className="eyebrow-line" /> ADMINISTRATION</div><h1>{tabs.find((item) => item.id === tab)?.label}</h1></div><button className="button button-outline button-small" onClick={loadData} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} /> Refresh</button></div>
        {error && <div className="alert alert-error">{error}</div>}{notice && <div className="alert alert-success">{notice}<button onClick={() => setNotice('')}>×</button></div>}
        {tab === 'overview' && <section className="admin-content"><div className="stat-grid">{[
          { label: 'Total revenue', value: money(analytics?.totalRevenueCents), icon: Wallet, tint: 'green' },
          { label: 'Confirmed bookings', value: analytics?.confirmedBookings ?? '—', icon: CalendarDays, tint: 'sand' },
          { label: 'Pending bookings', value: analytics?.pendingBookings ?? '—', icon: Clock3, tint: 'blue' },
          { label: 'Registered users', value: analytics?.totalUsers ?? '—', icon: Users, tint: 'rose' },
          { label: 'Hotels', value: analytics?.totalHotels ?? '—', icon: Building2, tint: 'sand' },
          { label: 'Rooms', value: analytics?.totalRooms ?? '—', icon: BedDouble, tint: 'blue' }
        ].map(({ label, value, icon: Icon, tint }) => <article className="stat-card" key={label}><span className={`stat-icon ${tint}`}><Icon size={18} /></span><span className="stat-label">{label}</span><strong>{value}</strong></article>)}</div><section className="admin-panel"><div className="panel-heading"><div><h2>Top performing stays</h2><p>Revenue from confirmed reservations</p></div></div>{analytics?.topHotels?.length ? <div className="table-wrap"><table><thead><tr><th>HOTEL</th><th>BOOKINGS</th><th>REVENUE</th></tr></thead><tbody>{analytics.topHotels.map((item) => <tr key={item.hotelName}><td><strong>{item.hotelName}</strong></td><td>{item.bookingsCount}</td><td>{money(item.revenueCents)}</td></tr>)}</tbody></table></div> : <p className="table-empty">Confirmed booking data will appear here.</p>}</section></section>}

        {tab === 'hotels' && <section className="admin-content"><section className="admin-panel"><div className="panel-heading"><div><h2>Add a hotel</h2><p>Publish a new property to the catalogue.</p></div></div><form className="admin-form-grid" onSubmit={addHotel}><label>Hotel name<input required value={hotelForm.name} onChange={(e) => setHotelForm({ ...hotelForm, name: e.target.value })} /></label><label>City<input value={hotelForm.city} onChange={(e) => setHotelForm({ ...hotelForm, city: e.target.value })} /></label><label className="span-two">Description<input value={hotelForm.description} onChange={(e) => setHotelForm({ ...hotelForm, description: e.target.value })} /></label><label className="span-two">Image URL<input value={hotelForm.image} onChange={(e) => setHotelForm({ ...hotelForm, image: e.target.value })} /></label><label className="span-two">Amenities (comma separated)<input value={hotelForm.amenities} onChange={(e) => setHotelForm({ ...hotelForm, amenities: e.target.value })} /></label><div className="span-two form-actions"><button className="button button-dark button-small"><Plus size={15} /> Add hotel</button></div></form></section><section className="admin-panel"><div className="panel-heading"><div><h2>Hotel catalogue</h2><p>Manage property details and room inventory.</p></div><span className="result-count">{hotels.length} properties</span></div><div className="admin-hotel-list">{hotels.map((hotel) => <article className="admin-hotel-item" key={hotel._id}><img src={hotel.image || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=500&q=80'} alt="" /><div className="admin-hotel-copy"><strong>{hotel.name}</strong><span>{hotel.city} · {hotel.roomCount} rooms</span><small>{hotel.isActive ? 'Published' : 'Hidden'}{hotel.minPriceCents != null ? ` · from ${money(hotel.minPriceCents)}` : ''}</small></div><div className="admin-row-actions"><button className="button button-outline button-small" onClick={() => loadRooms(hotel._id)}><BedDouble size={14} /> Rooms <ChevronDown size={13} /></button><button className="button button-quiet button-small" onClick={() => toggleHotel(hotel)}>{hotel.isActive ? 'Hide' : 'Publish'}</button><button className="icon-button danger-icon" onClick={() => removeHotel(hotel)} title="Delete hotel"><Trash2 size={16} /></button></div>{expandedHotel === hotel._id && <div className="room-manager"><div className="room-manager-title"><strong>Room inventory · {hotel.name}</strong></div><form className="admin-form-grid room-form" onSubmit={(e) => addRoom(e, hotel._id)}><label>Room name<input required value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })} /></label><label>Room type<input value={roomForm.type} onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })} /></label><label>Capacity<input type="number" min="1" max="20" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} /></label><label>Price / night (₹)<input type="number" min="1" value={roomForm.price} onChange={(e) => setRoomForm({ ...roomForm, price: e.target.value })} /></label><label className="span-two">Image URL<input value={roomForm.image} onChange={(e) => setRoomForm({ ...roomForm, image: e.target.value })} /></label><div className="span-two"><button className="button button-dark button-small"><Plus size={14} /> Add room</button></div></form><div className="room-admin-list">{(rooms[hotel._id] || []).map((room) => <div key={room._id}><span><strong>{room.name}</strong><small>{room.type} · {room.capacity} guests · {money(room.pricePerNightCents)} / night</small></span><button className="icon-button danger-icon" onClick={() => removeRoom(room)}><Trash2 size={15} /></button></div>)}</div></div>}</article>)}</div></section></section>}

        {tab === 'bookings' && <section className="admin-content"><section className="admin-panel"><div className="panel-heading"><div><h2>All reservations</h2><p>Review customer stays and payment status.</p></div><span className="result-count">{bookings.length} records</span></div><div className="table-wrap"><table><thead><tr><th>CUSTOMER</th><th>STAY</th><th>DATES</th><th>AMOUNT</th><th>STATUS</th><th></th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking._id}><td><strong>{booking.userName || 'Customer'}</strong><small>{booking.userEmail}</small></td><td>{booking.hotel.name}<small>{booking.room.name}</small></td><td>{dateLabel(booking.checkIn)}<small>to {dateLabel(booking.checkOut)}</small></td><td>{money(booking.totalCents)}</td><td><span className={`status-pill status-${booking.status}`}><span /> {booking.status}</span></td><td>{booking.status !== 'cancelled' && <button className="button button-quiet button-small" onClick={() => cancelBooking(booking)}>Cancel / refund</button>}</td></tr>)}</tbody></table>{!bookings.length && <p className="table-empty">No bookings yet.</p>}</div></section></section>}

        {tab === 'users' && <section className="admin-content"><section className="admin-panel"><div className="panel-heading"><div><h2>Create a user</h2><p>Add a customer or administrator account.</p></div></div><form className="admin-form-grid" onSubmit={addUser}><label>Name<input required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} /></label><label>Email<input required type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></label><label>Password<input required type="password" minLength="8" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} /></label><label>Role<select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}><option value="customer">Customer</option><option value="admin">Admin</option></select></label><div className="span-two"><button className="button button-dark button-small"><Plus size={15} /> Create user</button></div></form></section><section className="admin-panel"><div className="panel-heading"><div><h2>People</h2><p>Accounts registered in Roomkey.</p></div></div><div className="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>JOINED</th><th></th></tr></thead><tbody>{users.map((item) => <tr key={item._id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td><span className="role-pill">{item.role}</span></td><td>{dateLabel(item.createdAt)}</td><td><button className="icon-button danger-icon" onClick={() => removeUser(item)} title="Delete user"><Trash2 size={15} /></button></td></tr>)}</tbody></table></div></section></section>}

        {tab === 'coupons' && <section className="admin-content"><section className="admin-panel"><div className="panel-heading"><div><h2>Create a coupon</h2><p>Offer percentage or fixed-value discounts.</p></div></div><form className="admin-form-grid" onSubmit={addCoupon}><label>Coupon code<input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} /></label><label>Discount type<select value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}><option value="percent">Percentage (%)</option><option value="flat">Flat amount (paise)</option></select></label><label>Discount value<input type="number" min="1" max={couponForm.discountType === 'percent' ? 95 : undefined} required value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} /></label><label>Maximum uses<input type="number" min="1" placeholder="Unlimited" value={couponForm.maxUses} onChange={(e) => setCouponForm({ ...couponForm, maxUses: e.target.value })} /></label><div className="span-two"><button className="button button-dark button-small"><Plus size={15} /> Create coupon</button></div></form></section><section className="admin-panel"><div className="panel-heading"><div><h2>Active and past coupons</h2><p>Usage and availability.</p></div></div><div className="coupon-grid">{coupons.map((coupon) => <article className="coupon-card" key={coupon._id}><div className="coupon-stub"><TicketPercent size={20} /></div><div><strong>{coupon.code}</strong><p>{coupon.discountType === 'percent' ? `${coupon.discountValue}% off` : `${money(coupon.discountValue)} off`}</p><small>{coupon.usedCount} used{coupon.maxUses ? ` of ${coupon.maxUses}` : ''}</small></div><button className="icon-button danger-icon" onClick={() => removeCoupon(coupon)}><Trash2 size={15} /></button></article>)}</div>{!coupons.length && <p className="table-empty">No coupons created yet.</p>}</section></section>}

        {tab === 'support' && <section className="admin-content"><section className="admin-panel support-admin-panel"><div className="panel-heading"><div><h2>Customer support</h2><p>Live conversations from the Roomkey chat widget.</p></div><span className="live-dot-label"><i /> LIVE CHAT</span></div><SupportConsole /></section></section>}
      </main>
    </div>
  );
}
