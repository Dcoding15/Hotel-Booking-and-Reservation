import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderRole: { type: String, enum: ['admin', 'customer'], required: true },
  text: { type: String, required: true, maxlength: 2000, trim: true },
  readByAdmin: { type: Boolean, default: false }
}, { timestamps: true });
chatMessageSchema.index({ customerId: 1, createdAt: 1 });
export default mongoose.model('ChatMessage', chatMessageSchema);
