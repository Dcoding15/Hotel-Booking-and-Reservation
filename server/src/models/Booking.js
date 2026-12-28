import mongoose from 'mongoose';

const snapshotSchema = new mongoose.Schema({
  id: { type: mongoose.Schema.Types.ObjectId, default: null },
  name: { type: String, required: true },
  city: { type: String, default: '' },
  image: { type: String, default: '' },
  type: { type: String, default: '' }
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
  hotel: { type: snapshotSchema, required: true },
  room: { type: snapshotSchema, required: true },
  userEmail: { type: String, default: '' },
  userName: { type: String, default: '' },
  checkIn: { type: Date, required: true },
  checkOut: { type: Date, required: true },
  nights: { type: Number, required: true, min: 1 },
  totalCents: { type: Number, required: true, min: 0 },
  subtotalCents: { type: Number, required: true, min: 0 },
  discountCents: { type: Number, default: 0, min: 0 },
  couponCode: { type: String, default: null },
  status: { type: String, enum: ['pending', 'confirmed', 'cancelled'], default: 'pending', index: true },
  cancelledAt: { type: Date, default: null },
  refundCents: { type: Number, default: 0 },
  paymentOrderId: { type: String, default: null, index: true },
  paymentId: { type: String, default: null },
  paymentExpiresAt: { type: Date, default: null },
  refundId: { type: String, default: null },
  refundStatus: { type: String, enum: ['none', 'pending', 'processed', 'failed'], default: 'none' }
}, { timestamps: true });

bookingSchema.index({ roomId: 1, checkIn: 1, checkOut: 1, status: 1 });
export default mongoose.model('Booking', bookingSchema);
