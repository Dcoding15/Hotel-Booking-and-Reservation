import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import ChatMessage from '../models/ChatMessage.js';

export function configureChatSocket(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub);
      if (!user) return next(new Error('Account not found'));
      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid or expired session'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    if (user.role === 'admin') socket.join('admins');
    else socket.join(`customer:${user._id}`);

    socket.on('chat:send', async (payload = {}, callback = () => {}) => {
      try {
        const text = String(payload.text || '').trim().slice(0, 2000);
        if (!text) return callback({ ok: false, message: 'Message cannot be empty.' });
        const customerId = user.role === 'admin' ? payload.customerId : user._id;
        if (!customerId) return callback({ ok: false, message: 'Select a customer conversation.' });
        if (user.role === 'admin') {
          const customer = await User.findOne({ _id: customerId, role: 'customer' }).select('_id');
          if (!customer) return callback({ ok: false, message: 'Customer not found.' });
        }
        const message = await ChatMessage.create({
          customerId,
          senderId: user._id,
          senderRole: user.role,
          text,
          readByAdmin: user.role === 'admin'
        });
        const room = `customer:${customerId}`;
        io.to(room).emit('chat:message', message);
        io.to('admins').emit('chat:message', message);
        callback({ ok: true, message });
      } catch (error) {
        console.error('Chat message error:', error);
        callback({ ok: false, message: 'Unable to send message.' });
      }
    });

    socket.on('chat:read', async (payload = {}) => {
      if (user.role !== 'admin' || !payload.customerId) return;
      await ChatMessage.updateMany(
        { customerId: payload.customerId, senderRole: 'customer' },
        { $set: { readByAdmin: true } }
      );
    });
  });
}
