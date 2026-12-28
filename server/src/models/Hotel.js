import mongoose from 'mongoose';

const hotelSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  city: { type: String, trim: true, default: '' },
  description: { type: String, trim: true, default: '' },
  image: { type: String, trim: true, default: '' },
  amenities: { type: [String], default: [] },
  isActive: { type: Boolean, default: true, index: true }
}, { timestamps: true });

hotelSchema.index({ name: 'text', city: 'text', description: 'text' });
export default mongoose.model('Hotel', hotelSchema);
