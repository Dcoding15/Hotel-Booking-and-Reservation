import mongoose from 'mongoose';

const bookingSlotSchema = new mongoose.Schema({
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  stayDate: { type: Date, required: true },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
  expiresAt: { type: Date, default: null }
}, { timestamps: true });

// One reservation can own a room on a given night. Expiring pending holds are also
// removed explicitly by booking logic; TTL is a second line of cleanup.
bookingSlotSchema.index({ roomId: 1, stayDate: 1 }, { unique: true });
bookingSlotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true });
export default mongoose.model('BookingSlot', bookingSlotSchema);
