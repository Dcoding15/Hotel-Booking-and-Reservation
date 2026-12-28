import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Hotel from '../models/Hotel.js';
import Room from '../models/Room.js';
import Booking from '../models/Booking.js';
import Coupon from '../models/Coupon.js';
import BookingSlot from '../models/BookingSlot.js';
import Review from '../models/Review.js';
import Favorite from '../models/Favorite.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { AppError, asyncHandler, requireObjectId } from '../utils.js';
import { adminCancelBooking } from '../services/bookingService.js';

const router = Router();
router.use(authenticate, requireAdmin);

const cleanHotelInput = (body) => {
  const name = String(body.name || '').trim();
  if (!name) throw new AppError('Hotel name is required.', 400);
  return {
    name,
    city: String(body.city || '').trim(),
    description: String(body.description || '').trim(),
    image: String(body.image || '').trim(),
    amenities: Array.isArray(body.amenities) ? body.amenities.map((v) => String(v).trim()).filter(Boolean) : [],
    isActive: body.isActive !== false
  };
};

const cleanRoomInput = (body) => {
  const name = String(body.name || '').trim();
  const pricePerNightCents = Number(body.pricePerNightCents);
  const capacity = Number(body.capacity || 2);
  if (!name) throw new AppError('Room name is required.', 400);
  if (!Number.isSafeInteger(pricePerNightCents) || pricePerNightCents < 0) throw new AppError('A valid price per night is required.', 400);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) throw new AppError('Room capacity must be between 1 and 20.', 400);
  return {
    name,
    type: String(body.type || '').trim(),
    description: String(body.description || '').trim(),
    image: String(body.image || '').trim(),
    capacity,
    pricePerNightCents,
    isActive: body.isActive !== false
  };
};

router.get('/hotels', asyncHandler(async (_req, res) => {
  const hotels = await Hotel.find().sort({ createdAt: -1 }).lean();
  const result = await Promise.all(hotels.map(async (hotel) => {
    const rooms = await Room.find({ hotelId: hotel._id }).select('pricePerNightCents');
    return { ...hotel, roomCount: rooms.length, minPriceCents: rooms.length ? Math.min(...rooms.map((r) => r.pricePerNightCents)) : null };
  }));
  res.json(result);
}));

router.post('/hotels', asyncHandler(async (req, res) => {
  const hotel = await Hotel.create(cleanHotelInput(req.body));
  res.status(201).json(hotel);
}));

router.put('/hotels/:id', asyncHandler(async (req, res) => {
  const hotel = await Hotel.findByIdAndUpdate(requireObjectId(req.params.id, 'hotel ID'), cleanHotelInput(req.body), { new: true, runValidators: true });
  if (!hotel) throw new AppError('Hotel not found.', 404);
  res.json(hotel);
}));

router.delete('/hotels/:id', asyncHandler(async (req, res) => {
  const hotelId = requireObjectId(req.params.id, 'hotel ID');
  const hotel = await Hotel.findByIdAndDelete(hotelId);
  if (!hotel) throw new AppError('Hotel not found.', 404);
  const rooms = await Room.find({ hotelId }).select('_id');
  const roomIds = rooms.map((room) => room._id);
  await Promise.all([
    Room.deleteMany({ hotelId }),
    Review.deleteMany({ hotelId }),
    Favorite.deleteMany({ hotelId }),
    BookingSlot.deleteMany({ roomId: { $in: roomIds } })
  ]);
  res.json({ ok: true, message: `Hotel "${hotel.name}" and its rooms were deleted.` });
}));

router.get('/hotels/:hotelId/rooms', asyncHandler(async (req, res) => {
  const hotelId = requireObjectId(req.params.hotelId, 'hotel ID');
  if (!(await Hotel.exists({ _id: hotelId }))) throw new AppError('Hotel not found.', 404);
  res.json(await Room.find({ hotelId }).sort({ pricePerNightCents: 1 }));
}));

router.post('/hotels/:hotelId/rooms', asyncHandler(async (req, res) => {
  const hotelId = requireObjectId(req.params.hotelId, 'hotel ID');
  if (!(await Hotel.exists({ _id: hotelId }))) throw new AppError('Hotel not found.', 404);
  const room = await Room.create({ ...cleanRoomInput(req.body), hotelId });
  res.status(201).json(room);
}));

router.put('/rooms/:id', asyncHandler(async (req, res) => {
  const room = await Room.findByIdAndUpdate(requireObjectId(req.params.id, 'room ID'), cleanRoomInput(req.body), { new: true, runValidators: true });
  if (!room) throw new AppError('Room not found.', 404);
  res.json(room);
}));

router.delete('/rooms/:id', asyncHandler(async (req, res) => {
  const roomId = requireObjectId(req.params.id, 'room ID');
  const room = await Room.findByIdAndDelete(roomId);
  if (!room) throw new AppError('Room not found.', 404);
  await BookingSlot.deleteMany({ roomId });
  res.json({ ok: true, message: `Room "${room.name}" was deleted.` });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const filter = ['admin', 'customer'].includes(req.query.role) ? { role: req.query.role } : {};
  const users = await User.find(filter).sort({ createdAt: -1 }).select('-passwordHash');
  res.json(users);
}));

router.post('/users', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role === 'admin' ? 'admin' : 'customer';
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('A valid name and email are required.', 400);
  if (password.length < 8) throw new AppError('Password must be at least 8 characters.', 400);
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role });
  res.status(201).json({ id: user._id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt });
}));

router.put('/users/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(requireObjectId(req.params.id, 'user ID')).select('+passwordHash');
  if (!user) throw new AppError('User not found.', 404);
  if (req.body.name != null) user.name = String(req.body.name).trim();
  if (req.body.email != null) user.email = String(req.body.email).trim().toLowerCase();
  if (req.body.role != null) {
    if (!['admin', 'customer'].includes(req.body.role)) throw new AppError('Invalid user role.', 400);
    user.role = req.body.role;
  }
  if (req.body.password) {
    if (String(req.body.password).length < 8) throw new AppError('Password must be at least 8 characters.', 400);
    user.passwordHash = await bcrypt.hash(String(req.body.password), 12);
  }
  await user.save();
  res.json({ id: user._id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt });
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  const userId = requireObjectId(req.params.id, 'user ID');
  if (String(userId) === String(req.user._id)) throw new AppError('You cannot delete your own administrator account.', 400);
  const user = await User.findByIdAndDelete(userId);
  if (!user) throw new AppError('User not found.', 404);
  res.json({ ok: true, message: `User "${user.name}" was deleted.` });
}));

router.get('/bookings', asyncHandler(async (_req, res) => {
  const bookings = await Booking.find().sort({ createdAt: -1 }).limit(200);
  res.json(bookings);
}));

router.post('/bookings/:id/cancel', asyncHandler(async (req, res) => {
  const booking = await adminCancelBooking(requireObjectId(req.params.id, 'booking ID'));
  res.json({ booking });
}));

router.get('/analytics', asyncHandler(async (_req, res) => {
  const [hotelCount, roomCount, userCount, summary, topHotels] = await Promise.all([
    Hotel.countDocuments(), Room.countDocuments(), User.countDocuments(),
    Booking.aggregate([{ $group: {
      _id: null,
      totalRevenueCents: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, '$totalCents', 0] } },
      confirmedBookings: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
      pendingBookings: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      cancelledBookings: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
      refundPendingBookings: { $sum: { $cond: [{ $eq: ['$refundStatus', 'pending'] }, 1, 0] } }
    } }]),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $group: { _id: '$hotel.name', bookingsCount: { $sum: 1 }, revenueCents: { $sum: '$totalCents' } } },
      { $sort: { revenueCents: -1, bookingsCount: -1 } }, { $limit: 5 },
      { $project: { _id: 0, hotelName: '$_id', bookingsCount: 1, revenueCents: 1 } }
    ])
  ]);
  res.json({
    totalRevenueCents: summary[0]?.totalRevenueCents || 0,
    confirmedBookings: summary[0]?.confirmedBookings || 0,
    pendingBookings: summary[0]?.pendingBookings || 0,
    refundPendingBookings: summary[0]?.refundPendingBookings || 0,
    cancelledBookings: summary[0]?.cancelledBookings || 0,
    totalHotels: hotelCount,
    totalRooms: roomCount,
    totalUsers: userCount,
    topHotels
  });
}));

router.get('/coupons', asyncHandler(async (_req, res) => {
  res.json(await Coupon.find().sort({ createdAt: -1 }));
}));

router.post('/coupons', asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const discountType = req.body.discountType;
  const discountValue = Number(req.body.discountValue);
  const maxUses = req.body.maxUses == null || req.body.maxUses === '' ? null : Number(req.body.maxUses);
  if (!code) throw new AppError('Coupon code is required.', 400);
  if (!['percent', 'flat'].includes(discountType)) throw new AppError('Discount type must be percent or flat.', 400);
  if (!Number.isSafeInteger(discountValue) || discountValue < 1 || (discountType === 'percent' && discountValue > 95)) throw new AppError('Invalid discount value.', 400);
  if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1)) throw new AppError('Maximum uses must be a positive integer.', 400);
  const coupon = await Coupon.create({ code, discountType, discountValue, maxUses, expiresAt: req.body.expiresAt || null });
  res.status(201).json(coupon);
}));

router.delete('/coupons/:id', asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(requireObjectId(req.params.id, 'coupon ID'));
  if (!coupon) throw new AppError('Coupon not found.', 404);
  res.json({ ok: true, message: `Coupon "${coupon.code}" deleted.` });
}));

export default router;
