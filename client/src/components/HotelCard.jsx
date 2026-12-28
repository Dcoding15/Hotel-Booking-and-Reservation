import { Link } from 'react-router-dom';
import { Heart, MapPin, Star, ArrowUpRight } from 'lucide-react';
import { money } from '../services/api';

export default function HotelCard({ hotel, saved = false, onFavorite }) {
  return (
    <article className="hotel-card">
      <div className="hotel-image-wrap">
        <img src={hotel.image || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80'} alt={hotel.name} loading="lazy" />
        <button className={`favorite-button ${saved ? 'is-saved' : ''}`} onClick={() => onFavorite?.(hotel._id)} aria-label={saved ? 'Remove saved hotel' : 'Save hotel'}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /></button>
        {hotel.avgRating && <span className="rating-pill"><Star size={13} fill="currentColor" /> {hotel.avgRating.toFixed(1)}</span>}
      </div>
      <div className="hotel-card-body">
        <div className="hotel-card-title-row"><div><h3>{hotel.name}</h3><p className="hotel-location"><MapPin size={14} /> {hotel.city || 'Destination'}</p></div><Link to={`/hotels/${hotel._id}`} className="round-arrow" aria-label={`View ${hotel.name}`}><ArrowUpRight size={18} /></Link></div>
        <p className="hotel-description">{hotel.description || 'A comfortable stay, thoughtfully put together.'}</p>
        <div className="hotel-card-footer"><div><span className="price-label">From</span><strong>{hotel.minPriceCents != null ? money(hotel.minPriceCents) : '—'}</strong><span className="price-label"> / night</span></div><span className="room-count">{hotel.roomCount || 0} room types</span></div>
      </div>
    </article>
  );
}
