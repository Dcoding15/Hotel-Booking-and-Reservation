import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  picture: { type: String, default: null },
  role: { type: String, enum: ['admin', 'customer'], default: 'customer', index: true }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
