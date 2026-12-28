import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema({
  hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  type: { type: String, default: '' },
  description: { type: String, default: '' },
  image: { type: String, default: '' },
  capacity: { type: Number, min: 1, default: 2 },
  pricePerNightCents: { type: Number, min: 0, required: true },
  isActive: { type: Boolean, default: true, index: true }
}, { timestamps: true });

export default mongoose.model('Room', roomSchema);
