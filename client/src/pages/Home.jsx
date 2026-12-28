import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, Search, SlidersHorizontal, Sparkles, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { get, post, todayString } from '../services/api';
import { useAuth } from '../context/AuthContext';
import HotelCard from '../components/HotelCard';

export default function Home() {
  const { user } = useAuth();
  const [hotels, setHotels] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('all');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState('2');
  const [sort, setSort] = useState('recommended');
  const [maxPrice, setMaxPrice] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);

  async function loadHotels() {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams();
      if (checkIn && checkOut) { params.set('checkIn', checkIn); params.set('checkOut', checkOut); }
      params.set('guests', guests);
      setHotels(await get(`/hotels?${params.toString()}`));
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadHotels(); /* initial catalogue */ }, []);
  useEffect(() => {
    if (user?.role === 'customer') get('/me/favorites').then(setFavorites).catch(() => setFavorites([]));
    else { setFavorites([]); setSavedOnly(false); }
  }, [user]);

  const cities = useMemo(() => [...new Set(hotels.map((hotel) => hotel.city).filter(Boolean))].sort(), [hotels]);
  const shownHotels = useMemo(() => {
    let result = hotels.filter((hotel) => {
      const searchable = `${hotel.name} ${hotel.city} ${hotel.description}`.toLowerCase();
      const matchesText = searchable.includes(query.toLowerCase());
      const matchesCity = city === 'all' || hotel.city === city;
      const matchesSaved = !savedOnly || favorites.some((id) => String(id) === String(hotel._id));
      const matchesPrice = !maxPrice || hotel.minPriceCents == null || hotel.minPriceCents <= Number(maxPrice) * 100;
      return matchesText && matchesCity && matchesSaved && matchesPrice;
    });
    if (sort === 'price-low') result.sort((a, b) => (a.minPriceCents ?? Infinity) - (b.minPriceCents ?? Infinity));
    if (sort === 'price-high') result.sort((a, b) => (b.minPriceCents ?? 0) - (a.minPriceCents ?? 0));
    if (sort === 'rating') result.sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0));
    return result;
  }, [hotels, query, city, favorites, savedOnly, maxPrice, sort]);

  async function toggleFavorite(hotelId) {
    if (user?.role !== 'customer') { window.location.href = '/login'; return; }
    try {
      const result = await post(`/me/favorites/${hotelId}`);
      setFavorites((current) => result.saved ? [...current, hotelId] : current.filter((id) => String(id) !== String(hotelId)));
    } catch (err) { setError(err.message); }
  }

  function submitSearch(event) {
    event.preventDefault();
    if (Boolean(checkIn) !== Boolean(checkOut)) { setError('Please provide both check-in and check-out dates.'); return; }
    if (checkIn && checkOut && checkOut <= checkIn) { setError('Check-out must be after check-in.'); return; }
    loadHotels();
  }

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> STAYS THAT FEEL LIKE SOMEWHERE</div>
          <h1>Find your next<br /><em>good place.</em></h1>
          <p>Considered stays for the journeys you’ll remember. Find a room that feels right, then make it yours.</p>
          <div className="hero-note"><Sparkles size={16} /> Thoughtful places. Easy reservations. Better getaways.</div>
        </div>
        <div className="hero-photo"><img src="https://images.unsplash.com/photo-1601918774946-25832a4be0d6?auto=format&fit=crop&w=1600&q=90" alt="Warm, sunlit hotel lounge" /><div className="photo-caption"><span>ROOMKEY JOURNAL</span><strong>Stay a little differently.</strong></div></div>
      </section>

      <section className="search-panel" aria-label="Search stays">
        <form onSubmit={submitSearch} className="search-grid">
          <label className="search-field search-destination"><span>DESTINATION OR HOTEL</span><div><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Where would you like to go?" /></div></label>
          <label className="search-field"><span>CHECK IN</span><div><CalendarDays size={17} /><input type="date" min={todayString()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></div></label>
          <label className="search-field"><span>CHECK OUT</span><div><CalendarDays size={17} /><input type="date" min={checkIn || todayString()} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></div></label>
          <label className="search-field search-guests"><span>GUESTS</span><div><Users size={17} /><select value={guests} onChange={(e) => setGuests(e.target.value)}><option value="1">1 guest</option><option value="2">2 guests</option><option value="3">3 guests</option><option value="4">4 guests</option><option value="5">5 guests</option><option value="6">6 guests</option></select><ChevronDown size={15} /></div></label>
          <button className="button button-dark search-button" type="submit"><Search size={17} /> Search stays</button>
        </form>
      </section>

      <section className="section-block" id="stays">
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> THE COLLECTION</div><h2>Places worth <em>staying for.</em></h2><p>Find your kind of escape, from city hideaways to mountain air.</p></div><span className="result-count">{shownHotels.length} stays found</span></div>
        <div className="catalogue-toolbar">
          <div className="toolbar-left">
            <label className="compact-select"><SlidersHorizontal size={15} /><select value={city} onChange={(e) => setCity(e.target.value)}><option value="all">All destinations</option>{cities.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="compact-input"><span>MAX / NIGHT</span><input type="number" min="0" placeholder="Any price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} /></label>
            {user?.role === 'customer' && <label className="saved-filter"><input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} /> Saved stays</label>}
          </div>
          <label className="compact-select sort-select"><span>Sort:</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Top rated</option></select></label>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        {loading ? <div className="loading-grid">{[1,2,3].map((n) => <div className="skeleton-card" key={n} />)}</div> : shownHotels.length ? (
          <div className="hotel-grid">{shownHotels.map((hotel) => <HotelCard key={hotel._id} hotel={hotel} saved={favorites.some((id) => String(id) === String(hotel._id))} onFavorite={toggleFavorite} />)}</div>
        ) : <div className="empty-state"><div className="empty-icon"><Search /></div><h3>No stays found just yet</h3><p>Try another destination or adjust your dates and filters.</p><button className="button button-outline" onClick={() => { setQuery(''); setCity('all'); setCheckIn(''); setCheckOut(''); setGuests('2'); setMaxPrice(''); setSavedOnly(false); setTimeout(loadHotels, 0); }}>Clear all filters</button></div>}
      </section>
      <section className="closing-banner"><div><div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> A BETTER WAY TO GET AWAY</div><h2>Make room for<br /><em>somewhere new.</em></h2></div><Link to="/" className="button button-light">Explore the collection <span>↗</span></Link></section>
      <footer className="site-footer"><Link to="/" className="brand"><span className="brand-mark"><span>r</span></span><span>roomkey<span className="brand-dot">.</span></span></Link><span>Thoughtful stays, simple reservations.</span><span>© {new Date().getFullYear()} Roomkey</span></footer>
    </>
  );
}
