import { Router } from 'express';
import ChatMessage from '../models/ChatMessage.js';
import User from '../models/User.js';
import { authenticate, requireAdmin, requireCustomer } from '../middleware/auth.js';
import { AppError, asyncHandler, requireObjectId } from '../utils.js';

const router = Router();
router.use(authenticate);

router.get('/me', requireCustomer, asyncHandler(async (req, res) => {
  const messages = await ChatMessage.find({ customerId: req.user._id }).sort({ createdAt: 1 }).limit(100);
  res.json(messages);
}));

router.get('/threads', requireAdmin, asyncHandler(async (_req, res) => {
  const grouped = await ChatMessage.aggregate([
    { $sort: { createdAt: -1 } },
    { $group: {
      _id: '$customerId',
      lastMessage: { $first: '$text' },
      lastAt: { $first: '$createdAt' },
      unreadForAdmin: { $sum: { $cond: [{ $and: [{ $eq: ['$senderRole', 'customer'] }, { $eq: ['$readByAdmin', false] }] }, 1, 0] } }
    } },
    { $sort: { lastAt: -1 } }, { $limit: 100 }
  ]);
  const customerIds = grouped.map((item) => item._id);
  const users = await User.find({ _id: { $in: customerIds } }).select('name email picture');
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  res.json(grouped.map((item) => ({
    customerId: item._id,
    customerName: userMap.get(String(item._id))?.name || 'Customer',
    customerEmail: userMap.get(String(item._id))?.email || '',
    customerPicture: userMap.get(String(item._id))?.picture || null,
    lastMessage: item.lastMessage,
    lastAt: item.lastAt,
    unreadForAdmin: item.unreadForAdmin
  })));
}));

router.get('/threads/:customerId', requireAdmin, asyncHandler(async (req, res) => {
  const customerId = requireObjectId(req.params.customerId, 'customer ID');
  const messages = await ChatMessage.find({ customerId }).sort({ createdAt: 1 }).limit(200);
  await ChatMessage.updateMany({ customerId, senderRole: 'customer' }, { $set: { readByAdmin: true } });
  res.json(messages);
}));

router.post('/threads/:customerId/read', requireAdmin, asyncHandler(async (req, res) => {
  const customerId = requireObjectId(req.params.customerId, 'customer ID');
  await ChatMessage.updateMany({ customerId, senderRole: 'customer' }, { $set: { readByAdmin: true } });
  res.json({ ok: true });
}));

export default router;
