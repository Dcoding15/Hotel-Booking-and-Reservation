import { Router } from 'express';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Favorite from '../models/Favorite.js';
import Hotel from '../models/Hotel.js';
import Review from '../models/Review.js';
import Coupon from '../models/Coupon.js';
import BookingSlot from '../models/BookingSlot.js';
import { authenticate, requireCustomer } from '../middleware/auth.js';
import { AppError, asyncHandler, requireObjectId } from '../utils.js';
import {
  createPendingBooking, createPaymentOrder, verifyBookingPayment,
  checkBookingPayment, cancelCustomerBooking, calculateDiscount
} from '../services/bookingService.js';

const router = Router();
router.use(authenticate, requireCustomer);

router.get('/bookings', asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ userId: req.user._id }).sort({ createdAt: -1 });
  res.json(bookings);
}));

router.post('/bookings', asyncHandler(async (req, res) => {
  const booking = await createPendingBooking(req.user, req.body);
  res.status(201).json({ booking });
}));

router.post('/bookings/:id/order', asyncHandler(async (req, res) => {
  const result = await createPaymentOrder(req.user._id, requireObjectId(req.params.id, 'booking ID'));
  res.json(result);
}));

router.post('/bookings/:id/verify', asyncHandler(async (req, res) => {
  const booking = await verifyBookingPayment(req.user._id, requireObjectId(req.params.id, 'booking ID'), req.body);
  res.json({ booking });
}));

router.post('/bookings/:id/check-payment', asyncHandler(async (req, res) => {
  const booking = await checkBookingPayment(req.user._id, requireObjectId(req.params.id, 'booking ID'));
  res.json({ booking });
}));

router.post('/bookings/:id/cancel', asyncHandler(async (req, res) => {
  const booking = await cancelCustomerBooking(req.user._id, requireObjectId(req.params.id, 'booking ID'));
  res.json({ booking });
}));

router.get('/favorites', asyncHandler(async (req, res) => {
  const favorites = await Favorite.find({ userId: req.user._id }).sort({ createdAt: -1 }).select('hotelId');
  res.json(favorites.map((item) => item.hotelId));
}));

router.post('/favorites/:hotelId', asyncHandler(async (req, res) => {
  const hotelId = requireObjectId(req.params.hotelId, 'hotel ID');
  const existing = await Favorite.findOne({ userId: req.user._id, hotelId });
  if (existing) {
    await existing.deleteOne();
    return res.json({ saved: false });
  }
  if (!(await Hotel.exists({ _id: hotelId }))) throw new AppError('Hotel not found.', 404);
  await Favorite.create({ userId: req.user._id, hotelId });
  res.json({ saved: true });
}));

router.post('/hotels/:hotelId/reviews', asyncHandler(async (req, res) => {
  const hotelId = requireObjectId(req.params.hotelId, 'hotel ID');
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment || '').trim().slice(0, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError('Rating must be between 1 and 5.', 400);
  const hasConfirmed = await Booking.exists({ userId: req.user._id, hotelId, status: 'confirmed' });
  if (!hasConfirmed) throw new AppError('You can leave a review after confirming a booking at this hotel.', 403);
  const review = await Review.findOneAndUpdate(
    { hotelId, userId: req.user._id },
    { $set: { rating, comment, userName: req.user.name } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.json(review);
}));

router.post('/coupons/validate', asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const subtotalCents = Number(req.body.subtotalCents);
  if (!code) throw new AppError('Please enter a coupon code.', 400);
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents < 100) throw new AppError('Select dates before applying a coupon.', 400);
  const coupon = await Coupon.findOne({ code });
  if (!coupon) throw new AppError('Coupon code not found.', 404);
  const discountCents = calculateDiscount(coupon, subtotalCents);
  res.json({ code: coupon.code, discountCents, finalTotalCents: Math.max(100, subtotalCents - discountCents) });
}));

export default router;
