import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, Heart, MapPin, ShieldCheck, Star, Users, Wifi } from 'lucide-react';
import { get, post, money, todayString } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function HotelDetail() {
  const { hotelId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [checkIn, setCheckIn] = useState(todayString());
  const [checkOut, setCheckOut] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [guests, setGuests] = useState('2');
  const [couponCode, setCouponCode] = useState('');
  const [busyRoom, setBusyRoom] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState({ rating: '5', comment: '' });
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    Promise.all([get(`/hotels/${hotelId}`), get(`/hotels/${hotelId}/reviews`)]).then(([hotelData, reviewData]) => {
      setData(hotelData); setReviews(reviewData);
    }).catch((err) => setError(err.message));
    if (user?.role === 'customer') get('/me/favorites').then(setFavorites).catch(() => {});
  }, [hotelId, user]);

  const nights = useMemo(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return 0;
    return Math.round((new Date(`${checkOut}T00:00:00Z`) - new Date(`${checkIn}T00:00:00Z`)) / 86400000);
  }, [checkIn, checkOut]);

  async function toggleFavorite() {
    if (user?.role !== 'customer') { navigate('/login', { state: { from: `/hotels/${hotelId}` } }); return; }
    try {
      const result = await post(`/me/favorites/${hotelId}`);
      setFavorites((current) => result.saved ? [...current, hotelId] : current.filter((id) => String(id) !== String(hotelId)));
    } catch (err) { setError(err.message); }
  }

  async function bookRoom(room) {
    if (!user || user.role !== 'customer') { navigate('/login', { state: { from: `/hotels/${hotelId}` } }); return; }
    setError(''); setNotice('');
    if (nights < 1) { setError('Choose a valid check-in and check-out date.'); return; }
    if (Number(guests) > room.capacity) { setError(`This room accommodates up to ${room.capacity} guests.`); return; }
    setBusyRoom(room._id);
    try {
      const result = await post('/me/bookings', { roomId: room._id, checkIn, checkOut, couponCode: couponCode.trim() || undefined });
      navigate('/bookings', { state: { newBookingId: result.booking._id } });
    } catch (err) { setError(err.message); }
    finally { setBusyRoom(''); }
  }

  async function submitReview(event) {
    event.preventDefault();
    if (!user) { navigate('/login', { state: { from: `/hotels/${hotelId}` } }); return; }
    setReviewBusy(true); setError(''); setNotice('');
    try {
      const saved = await post(`/me/hotels/${hotelId}/reviews`, { rating: Number(review.rating), comment: review.comment });
      setReviews((current) => [saved, ...current.filter((item) => String(item._id) !== String(saved._id))]);
      setNotice('Your review has been saved.'); setReview({ rating: '5', comment: '' });
    } catch (err) { setError(err.message); }
    finally { setReviewBusy(false); }
  }

  if (!data && !error) return <div className="page-loading">Loading this stay…</div>;
  if (!data) return <div className="page-shell"><div className="alert alert-error">{error}</div><Link to="/" className="text-link">Back to stays</Link></div>;

  const { hotel, rooms } = data;
  const isSaved = favorites.some((id) => String(id) === String(hotel._id));
  return (
    <div className="detail-page">
      <Link to="/" className="back-link detail-back"><ArrowLeft size={16} /> All stays</Link>
      <div className="detail-hero"><img src={hotel.image} alt={hotel.name} /><div className="detail-hero-overlay"><div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> ROOMKEY COLLECTION</div><h1>{hotel.name}</h1><p><MapPin size={16} /> {hotel.city}</p></div><button className={`detail-favorite ${isSaved ? 'is-saved' : ''}`} onClick={toggleFavorite}><Heart size={17} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save stay'}</button></div>
      <div className="detail-content-grid">
        <main className="detail-main">
          <div className="detail-intro"><div><div className="eyebrow"><span className="eyebrow-line" /> THE STAY</div><h2>A place to <em>settle in.</em></h2></div>{hotel.avgRating && <div className="detail-rating"><Star size={16} fill="currentColor" /> <strong>{hotel.avgRating.toFixed(1)}</strong><span>({hotel.reviewCount} reviews)</span></div>}</div>
          <p className="detail-description">{hotel.description}</p>
          <div className="amenity-list">{hotel.amenities?.map((amenity) => <span key={amenity}><Check size={14} /> {amenity}</span>)}</div>
          <div className="rooms-section"><div className="section-heading compact-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> MAKE IT YOURS</div><h2>Choose your <em>room.</em></h2></div><span className="result-count">{rooms.length} options</span></div>
            <div className="room-list">{rooms.map((room) => <article className="room-card" key={room._id}><img src={room.image || hotel.image} alt={room.name} /><div className="room-info"><span className="room-type">{room.type || 'ROOM'}</span><h3>{room.name}</h3><p>{room.description || 'A comfortable room with everything you need for a restful stay.'}</p><div className="room-meta"><span><Users size={14} /> Up to {room.capacity} guests</span><span><Wifi size={14} /> Wi-Fi</span></div></div><div className="room-book"><div><strong>{money(room.pricePerNightCents)}</strong><span> / night</span></div><button className="button button-dark button-small" disabled={busyRoom === room._id || nights < 1} onClick={() => bookRoom(room)}>{busyRoom === room._id ? 'Reserving…' : 'Reserve'} <ArrowUpRight size={15} /></button></div></article>)}</div>
          </div>
          <section className="reviews-section"><div className="eyebrow"><span className="eyebrow-line" /> GUEST NOTES</div><h2>Stories from <em>the stay.</em></h2>{reviews.length ? <div className="review-grid">{reviews.map((item) => <article className="review-card" key={item._id}><div className="review-stars">{'★'.repeat(item.rating)}<span>{'★'.repeat(5 - item.rating)}</span></div><p>“{item.comment || 'A lovely stay.'}”</p><strong>{item.userName}</strong><span>{new Date(item.createdAt).toLocaleDateString()}</span></article>)}</div> : <p className="muted-copy">No reviews yet. Be the first guest to leave a note.</p>}
            {user?.role === 'customer' && <form className="review-form" onSubmit={submitReview}><h3>Leave your review</h3><div className="review-inputs"><label className="form-field"><span>RATING</span><select value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>{[5,4,3,2,1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select></label><label className="form-field review-comment"><span>YOUR NOTE</span><input value={review.comment} maxLength={1000} onChange={(e) => setReview({ ...review, comment: e.target.value })} placeholder="What made this stay special?" /></label><button className="button button-dark button-small" disabled={reviewBusy}>{reviewBusy ? 'Saving…' : 'Post review'}</button></div></form>}
          </section>
        </main>
        <aside className="booking-aside"><div className="booking-aside-card"><div className="eyebrow"><span className="eyebrow-line" /> PLAN YOUR STAY</div><h3>Make it <em>happen.</em></h3><p>Choose your dates and we’ll show you the right room options.</p><label className="form-field"><span>CHECK IN</span><input type="date" min={todayString()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></label><label className="form-field"><span>CHECK OUT</span><input type="date" min={checkIn || todayString()} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label><label className="form-field"><span>GUESTS</span><select value={guests} onChange={(e) => setGuests(e.target.value)}>{[1,2,3,4,5,6].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}</select></label><label className="form-field"><span>COUPON CODE (OPTIONAL)</span><input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="Enter code" /></label><div className="stay-summary"><span>{nights > 0 ? `${nights} night${nights > 1 ? 's' : ''}` : 'Choose your dates'}</span><span>{guests} guests</span></div><div className="secure-note"><ShieldCheck size={16} /> Secure payment with Razorpay</div></div></aside>
      </div>
      {error && <div className="floating-alert alert-error">{error}<button onClick={() => setError('')}>×</button></div>}
      {notice && <div className="floating-alert alert-success">{notice}<button onClick={() => setNotice('')}>×</button></div>}
    </div>
  );
}
