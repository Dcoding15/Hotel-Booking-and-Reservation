import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import BookingSlot from '../models/BookingSlot.js';
import Room from '../models/Room.js';
import Hotel from '../models/Hotel.js';
import Coupon from '../models/Coupon.js';
import User from '../models/User.js';
import { AppError, addDays, dateKey, nightsBetween, parseDateOnly } from '../utils.js';
import { getRazorpay, verifyCheckoutSignature } from './razorpay.js';

const HOLD_MINUTES = Math.max(5, Number(process.env.BOOKING_HOLD_MINUTES || 15));
const MINIMUM_TOTAL_CENTS = 100;

function validateDates(checkInValue, checkOutValue) {
  const checkIn = parseDateOnly(checkInValue, 'check-in date');
  const checkOut = parseDateOnly(checkOutValue, 'check-out date');
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (checkIn < today) throw new AppError('Check-in cannot be in the past.', 400);
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 60) throw new AppError('Choose a stay between 1 and 60 nights.', 400);
  return { checkIn, checkOut, nights };
}

function calculateDiscount(coupon, subtotalCents) {
  if (!coupon || !coupon.isActive) throw new AppError('Invalid or inactive coupon code.', 400);
  if (coupon.expiresAt && coupon.expiresAt <= new Date()) throw new AppError('This coupon has expired.', 400);
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) throw new AppError('This coupon has reached its usage limit.', 400);
  const value = coupon.discountType === 'percent'
    ? Math.floor(subtotalCents * coupon.discountValue / 100)
    : coupon.discountValue;
  return Math.min(subtotalCents, Math.max(0, value));
}

async function reserveNights(roomId, bookingId, checkIn, nights, expiresAt) {
  // TTL cleanup is asynchronous in MongoDB, so proactively clear expired holds for these nights.
  await BookingSlot.deleteMany({
    roomId,
    stayDate: { $gte: checkIn, $lt: addDays(checkIn, nights) },
    expiresAt: { $lte: new Date() }
  });
  const slots = Array.from({ length: nights }, (_, index) => ({
    roomId,
    stayDate: addDays(checkIn, index),
    bookingId,
    expiresAt
  }));
  try {
    await BookingSlot.insertMany(slots, { ordered: true });
  } catch (error) {
    await BookingSlot.deleteMany({ bookingId });
    if (error?.code === 11000 || error?.writeErrors?.some((item) => item.code === 11000)) {
      throw new AppError('Those dates are no longer available. Pick different dates.', 409);
    }
    throw error;
  }
}

export async function createPendingBooking(user, input) {
  const { checkIn, checkOut, nights } = validateDates(input.checkIn, input.checkOut);
  const room = await Room.findOne({ _id: input.roomId, isActive: true });
  if (!room) throw new AppError('Room not found or unavailable.', 404);
  const hotel = await Hotel.findOne({ _id: room.hotelId, isActive: true });
  if (!hotel) throw new AppError('Hotel not found or unavailable.', 404);

  const subtotalCents = room.pricePerNightCents * nights;
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents < MINIMUM_TOTAL_CENTS) {
    throw new AppError('The total payment must be at least ₹1.00.', 400);
  }

  let coupon = null;
  let discountCents = 0;
  let couponCode = null;
  const cleanCode = String(input.couponCode || '').trim().toUpperCase();
  if (cleanCode) {
    coupon = await Coupon.findOne({ code: cleanCode });
    discountCents = calculateDiscount(coupon, subtotalCents);
    // Atomically claim a use so concurrent bookings cannot exceed maxUses.
    const filter = { _id: coupon._id, isActive: true };
    if (coupon.expiresAt) filter.expiresAt = { $gt: new Date() };
    if (coupon.maxUses != null) filter.usedCount = { $lt: coupon.maxUses };
    const claimed = await Coupon.findOneAndUpdate(filter, { $inc: { usedCount: 1 } }, { new: true });
    if (!claimed) throw new AppError('This coupon is no longer available.', 409);
    couponCode = claimed.code;
  }

  const bookingId = new mongoose.Types.ObjectId();
  const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);
  try {
    await reserveNights(room._id, bookingId, checkIn, nights, expiresAt);
    const booking = await Booking.create({
      _id: bookingId,
      userId: user._id,
      hotelId: hotel._id,
      roomId: room._id,
      hotel: { id: hotel._id, name: hotel.name, city: hotel.city, image: hotel.image },
      room: { id: room._id, name: room.name, type: room.type, image: room.image },
      userEmail: user.email,
      userName: user.name,
      checkIn,
      checkOut,
      nights,
      subtotalCents,
      discountCents,
      totalCents: Math.max(MINIMUM_TOTAL_CENTS, subtotalCents - discountCents),
      couponCode,
      status: 'pending',
      paymentExpiresAt: expiresAt
    });
    return booking;
  } catch (error) {
    await BookingSlot.deleteMany({ bookingId });
    if (couponCode) await Coupon.updateOne({ code: couponCode }, { $inc: { usedCount: -1 } });
    throw error;
  }
}

export async function createPaymentOrder(userId, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking) throw new AppError('Booking not found.', 404);
  if (booking.status !== 'pending') throw new AppError('This booking is no longer awaiting payment.', 409);
  if (!booking.paymentExpiresAt || booking.paymentExpiresAt <= new Date()) {
    await expireBooking(booking);
    throw new AppError('This reservation has expired. Choose dates and create a new booking.', 409);
  }
  const { client, keyId } = getRazorpay();
  if (booking.paymentOrderId) {
    return {
      keyId,
      order: { id: booking.paymentOrderId, amount: booking.totalCents, currency: 'INR' },
      booking
    };
  }
  const order = await client.orders.create({
    amount: booking.totalCents,
    currency: 'INR',
    receipt: String(booking._id),
    notes: { bookingId: String(booking._id), userId: String(userId) }
  });
  if (!order?.id || order.amount !== booking.totalCents || order.currency !== 'INR') {
    throw new AppError('Razorpay returned an invalid payment order.', 502);
  }
  booking.paymentOrderId = order.id;
  await booking.save();
  return { keyId, order: { id: order.id, amount: order.amount, currency: order.currency }, booking };
}

async function captureAndConfirm(booking, paymentId, orderId) {
  const { client } = getRazorpay();
  const payment = await client.payments.fetch(paymentId);
  if (payment.order_id !== orderId) throw new AppError('Payment order does not match this booking.', 400);
  if (payment.amount !== booking.totalCents || payment.currency !== 'INR') {
    throw new AppError('Payment amount does not match this booking.', 400);
  }
  let settled = payment;
  if (payment.status === 'authorized') {
    settled = await client.payments.capture(paymentId, booking.totalCents, 'INR');
  }
  if (settled.status !== 'captured') throw new AppError('Payment has not been captured yet.', 409);

  const reservedNights = await BookingSlot.countDocuments({ bookingId: booking._id });
  if (booking.status !== 'pending' || reservedNights !== booking.nights) {
    // A checkout can finish after a hold expires or is cancelled. Do not confirm
    // a room-night that may already belong to another reservation; refund instead.
    if (booking.refundId && booking.paymentId === paymentId) {
      throw new AppError('This payment has already been sent for refund.', 409);
    }
    const refund = await client.payments.refund(paymentId, {
      amount: booking.totalCents,
      notes: { bookingId: String(booking._id), reason: 'Reservation hold expired or was cancelled before payment confirmation' }
    });
    booking.status = 'cancelled';
    booking.paymentId = paymentId;
    booking.paymentExpiresAt = null;
    booking.cancelledAt = booking.cancelledAt || new Date();
    booking.refundCents = booking.totalCents;
    booking.refundId = refund.id;
    booking.refundStatus = refund.status === 'processed' ? 'processed' : 'pending';
    await booking.save();
    await BookingSlot.deleteMany({ bookingId: booking._id });
    throw new AppError('The reservation hold had expired or was cancelled. A refund has been initiated for this payment.', 409);
  }

  booking.status = 'confirmed';
  booking.paymentId = paymentId;
  booking.paymentExpiresAt = null;
  await booking.save();
  await BookingSlot.updateMany({ bookingId: booking._id }, { $unset: { expiresAt: 1 } });
  return booking;
}

export async function verifyBookingPayment(userId, bookingId, data) {
  const booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking) throw new AppError('Payment order not found.', 404);
  if (!booking.paymentOrderId || booking.paymentOrderId !== data.razorpay_order_id) {
    throw new AppError('Payment order does not match this booking.', 400);
  }
  const { keySecret } = getRazorpay();
  if (!verifyCheckoutSignature(booking.paymentOrderId, data.razorpay_payment_id, data.razorpay_signature, keySecret)) {
    throw new AppError('Payment signature verification failed.', 400);
  }
  if (booking.status === 'confirmed') return booking;
  return captureAndConfirm(booking, data.razorpay_payment_id, booking.paymentOrderId);
}

export async function checkBookingPayment(userId, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking) throw new AppError('Booking not found.', 404);
  if (booking.status !== 'pending') return booking;
  if (!booking.paymentOrderId) throw new AppError('This booking has no payment order to check.', 409);
  const { client } = getRazorpay();
  const payments = await client.orders.fetchPayments(booking.paymentOrderId);
  const payment = (payments.items || []).find((item) => ['captured', 'authorized'].includes(item.status));
  if (!payment) return booking;
  return captureAndConfirm(booking, payment.id, booking.paymentOrderId);
}

async function expireBooking(booking) {
  booking.status = 'cancelled';
  booking.cancelledAt = new Date();
  await booking.save();
  await BookingSlot.deleteMany({ bookingId: booking._id });
}

export async function cancelCustomerBooking(userId, bookingId) {
  let booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking) throw new AppError('Booking not found.', 404);
  if (booking.status === 'pending' && booking.paymentOrderId) {
    try { await checkBookingPayment(userId, bookingId); } catch (error) {
      if (![404, 409].includes(error.statusCode)) throw error;
    }
    booking = await Booking.findOne({ _id: bookingId, userId });
  }
  if (booking.status === 'cancelled') return booking;
  if (booking.status !== 'pending') {
    throw new AppError('Only unpaid bookings can be cancelled by customers. Please contact support for a paid booking.', 403);
  }
  await expireBooking(booking);
  return booking;
}

export async function adminCancelBooking(bookingId) {
  let booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError('Booking not found.', 404);
  if (booking.status === 'pending' && booking.paymentOrderId) {
    try { await checkBookingPayment(booking.userId, bookingId); } catch (error) {
      if (![404, 409].includes(error.statusCode)) throw error;
    }
    booking = await Booking.findById(bookingId);
  }
  if (booking.status === 'cancelled') return booking;
  if (booking.status === 'pending') {
    await expireBooking(booking);
    return booking;
  }
  if (booking.status !== 'confirmed' || !booking.paymentId) {
    throw new AppError('This booking cannot be refunded automatically.', 409);
  }
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const daysToCheckIn = Math.floor((booking.checkIn - today) / 86400000);
  if (daysToCheckIn <= 7) throw new AppError('Bookings cannot be cancelled within 7 days of check-in.', 409);
  const { client } = getRazorpay();
  const refund = await client.payments.refund(booking.paymentId, {
    amount: booking.totalCents,
    notes: { bookingId: String(booking._id), reason: 'Cancelled by administrator' }
  });
  booking.status = 'cancelled';
  booking.cancelledAt = new Date();
  booking.refundCents = booking.totalCents;
  booking.refundId = refund.id;
  booking.refundStatus = refund.status === 'processed' ? 'processed' : 'pending';
  await booking.save();
  await BookingSlot.deleteMany({ bookingId: booking._id });
  return booking;
}

export async function refreshPaymentFromWebhook(orderId, paymentId) {
  const booking = await Booking.findOne({ paymentOrderId: orderId });
  if (!booking) return null;
  try { return await captureAndConfirm(booking, paymentId, orderId); }
  catch (error) {
    if (error.statusCode !== 409 || !error.message.includes('refund')) {
      console.error('Webhook payment confirmation failed:', error.message);
    }
    return null;
  }
}

export { calculateDiscount, validateDates };
