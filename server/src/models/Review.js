import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  hotelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userName: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, maxlength: 1000, trim: true, default: '' }
}, { timestamps: true });
reviewSchema.index({ hotelId: 1, userId: 1 }, { unique: true });
export default mongoose.model('Review', reviewSchema);
