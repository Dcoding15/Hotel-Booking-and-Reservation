import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CircleCheck, Clock3, CreditCard, MapPin, RefreshCw, XCircle } from 'lucide-react';
import { get, post, money, dateLabel } from '../services/api';
import { useLocation } from 'react-router-dom';

export default function Bookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const location = useLocation();

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try { setBookings(await get('/me/bookings')); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadBookings(); }, [loadBookings]);

  async function payBooking(booking) {
    setBusyId(booking._id); setError(''); setNotice('');
    try {
      const result = await post(`/me/bookings/${booking._id}/order`);
      if (!window.Razorpay) throw new Error('Razorpay Checkout did not load. Refresh the page and try again.');
      const checkout = new window.Razorpay({
        key: result.keyId,
        amount: result.order.amount,
        currency: result.order.currency,
        name: 'Roomkey',
        description: `${booking.hotel.name} — ${booking.room.name}`,
        order_id: result.order.id,
        prefill: { name: booking.userName, email: booking.userEmail },
        theme: { color: '#284638' },
        handler: async (response) => {
          try {
            await post(`/me/bookings/${booking._id}/verify`, response);
            setNotice('Payment verified. Your stay is confirmed.');
            await loadBookings();
          } catch (err) { setError(err.message); }
          finally { setBusyId(''); }
        },
        modal: { ondismiss: () => setBusyId('') }
      });
      checkout.on('payment.failed', (response) => setError(response.error?.description || 'Payment could not be completed.'));
      checkout.open();
    } catch (err) { setError(err.message); setBusyId(''); }
  }

  async function checkPayment(booking) {
    setBusyId(booking._id); setError(''); setNotice('');
    try {
      const result = await post(`/me/bookings/${booking._id}/check-payment`);
      setNotice(`Booking status: ${result.booking.status}.`); await loadBookings();
    } catch (err) { setError(err.message); }
    finally { setBusyId(''); }
  }

  async function cancelBooking(booking) {
    if (!window.confirm('Cancel this unpaid reservation?')) return;
    setBusyId(booking._id); setError(''); setNotice('');
    try {
      await post(`/me/bookings/${booking._id}/cancel`);
      setNotice('Reservation cancelled.'); await loadBookings();
    } catch (err) { setError(err.message); }
    finally { setBusyId(''); }
  }

  return (
    <div className="page-shell bookings-page">
      <div className="page-title-block"><div className="eyebrow"><span className="eyebrow-line" /> YOUR ROOMKEY</div><h1>Your <em>journeys.</em></h1><p>All your reservations, in one thoughtful little place.</p></div>
      {error && <div className="alert alert-error">{error}</div>}{notice && <div className="alert alert-success">{notice}</div>}
      {loading ? <div className="loading-stack"><div className="skeleton-row" /><div className="skeleton-row" /></div> : bookings.length ? <div className="booking-ledger">{bookings.map((booking) => {
        const pending = booking.status === 'pending';
        const confirmed = booking.status === 'confirmed';
        return <article className="booking-ledger-card" key={booking._id}>
          <img src={booking.hotel.image || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80'} alt={booking.hotel.name} />
          <div className="booking-ledger-main"><div className="booking-status-line"><span className={`status-pill status-${booking.status}`}><span /> {booking.status}</span>{booking.refundStatus !== 'none' && <span className="refund-label">Refund: {booking.refundStatus}</span>}</div><h3>{booking.hotel.name}</h3><p className="booking-room-name">{booking.room.name} {booking.room.type ? `· ${booking.room.type}` : ''}</p><div className="booking-facts"><span><MapPin size={14} /> {booking.hotel.city}</span><span><CalendarDays size={14} /> {dateLabel(booking.checkIn)} – {dateLabel(booking.checkOut)}</span><span><Clock3 size={14} /> {booking.nights} nights</span></div><div className="booking-actions">{pending && <><button className="button button-dark button-small" disabled={busyId === booking._id} onClick={() => payBooking(booking)}><CreditCard size={15} /> {busyId === booking._id ? 'Opening…' : 'Pay with Razorpay'}</button>{booking.paymentOrderId && <button className="button button-outline button-small" disabled={busyId === booking._id} onClick={() => checkPayment(booking)}><RefreshCw size={14} /> Check payment</button>}<button className="button button-quiet button-small" disabled={busyId === booking._id} onClick={() => cancelBooking(booking)}><XCircle size={14} /> Cancel</button></>}{confirmed && <span className="confirmed-note"><CircleCheck size={15} /> Your stay is confirmed</span>}</div></div>
          <div className="booking-total"><span>TOTAL</span><strong>{money(booking.totalCents)}</strong>{booking.discountCents > 0 && <small>{money(booking.discountCents)} saved</small>}</div>
        </article>;
      })}</div> : <div className="empty-state"><div className="empty-icon"><CalendarDays /></div><h3>No bookings yet</h3><p>Your next good stay is waiting to be found.</p><a href="/#stays" className="button button-dark">Explore stays</a></div>}
    </div>
  );
}
