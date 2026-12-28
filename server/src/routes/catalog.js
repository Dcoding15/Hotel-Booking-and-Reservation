import { Router } from 'express';
import Hotel from '../models/Hotel.js';
import Room from '../models/Room.js';
import Review from '../models/Review.js';
import BookingSlot from '../models/BookingSlot.js';
import Booking from '../models/Booking.js';
import { AppError, asyncHandler, parseDateOnly, addDays, dateKey } from '../utils.js';

const router = Router();

async function hotelSummary(hotel, { guests = 1, checkIn = null, checkOut = null } = {}) {
  const roomQuery = { hotelId: hotel._id, isActive: true, capacity: { $gte: guests } };
  const rooms = await Room.find(roomQuery).select('pricePerNightCents');
  let availableRoomIds = rooms.map((room) => room._id);
  if (checkIn && checkOut && availableRoomIds.length) {
    const blocked = await BookingSlot.distinct('roomId', {
      roomId: { $in: availableRoomIds },
      stayDate: { $gte: checkIn, $lt: checkOut },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    });
    const blockedSet = new Set(blocked.map(String));
    availableRoomIds = availableRoomIds.filter((id) => !blockedSet.has(String(id)));
  }
  const availableRooms = rooms.filter((room) => availableRoomIds.some((id) => String(id) === String(room._id)));
  const rating = await Review.aggregate([
    { $match: { hotelId: hotel._id } },
    { $group: { _id: null, avgRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } }
  ]);
  return {
    ...hotel.toObject(),
    minPriceCents: availableRooms.length ? Math.min(...availableRooms.map((room) => room.pricePerNightCents)) : null,
    roomCount: availableRooms.length,
    avgRating: rating[0]?.avgRating ? Math.round(rating[0].avgRating * 10) / 10 : null,
    reviewCount: rating[0]?.reviewCount || 0
  };
}

router.get('/hotels', asyncHandler(async (req, res) => {
  const guests = Math.max(1, Math.min(20, Number(req.query.guests || 1)));
  const hasDates = Boolean(req.query.checkIn || req.query.checkOut);
  let checkIn = null;
  let checkOut = null;
  if (hasDates) {
    if (!req.query.checkIn || !req.query.checkOut) throw new AppError('Please provide both check-in and check-out dates.', 400);
    checkIn = parseDateOnly(req.query.checkIn, 'check-in date');
    checkOut = parseDateOnly(req.query.checkOut, 'check-out date');
    if (checkOut <= checkIn) throw new AppError('Check-out must be after check-in.', 400);
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    if (checkIn < today) throw new AppError('Check-in cannot be in the past.', 400);
  }
  const hotels = await Hotel.find({ isActive: true }).sort({ name: 1 });
  const summaries = await Promise.all(hotels.map((hotel) => hotelSummary(hotel, { guests, checkIn, checkOut })));
  res.json(summaries.filter((hotel) => hotel.roomCount > 0));
}));

router.get('/hotels/:hotelId', asyncHandler(async (req, res) => {
  const hotel = await Hotel.findOne({ _id: req.params.hotelId, isActive: true });
  if (!hotel) throw new AppError('Hotel not found.', 404);
  const [rooms, summary] = await Promise.all([
    Room.find({ hotelId: hotel._id, isActive: true }).sort({ pricePerNightCents: 1 }),
    hotelSummary(hotel)
  ]);
  res.json({ hotel: summary, rooms });
}));

router.get('/hotels/:hotelId/reviews', asyncHandler(async (req, res) => {
  const reviews = await Review.find({ hotelId: req.params.hotelId }).sort({ createdAt: -1 }).limit(50);
  res.json(reviews);
}));

router.get('/rooms/:roomId/booked', asyncHandler(async (req, res) => {
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const slots = await BookingSlot.find({
    roomId: req.params.roomId,
    stayDate: { $gte: today },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
  }).sort({ stayDate: 1 }).select('stayDate');
  // Return each reserved night as a half-open one-night range.
  res.json(slots.map((slot) => ({ checkIn: dateKey(slot.stayDate), checkOut: dateKey(addDays(slot.stayDate, 1)) })));
}));

export default router;
