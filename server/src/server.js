import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { Server as SocketServer } from 'socket.io';
import { connectDatabase } from './config/db.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import customerRoutes from './routes/customer.js';
import adminRoutes from './routes/admin.js';
import chatRoutes from './routes/chat.js';
import webhookRoutes from './routes/webhooks.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { configureChatSocket } from './sockets/chatSocket.js';
import Booking from './models/Booking.js';
import BookingSlot from './models/BookingSlot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';
const io = new SocketServer(server, {
  cors: { origin: allowedOrigin, credentials: true },
  transports: ['websocket', 'polling']
});

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '1mb' }), webhookRoutes);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: 'draft-7', legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'roomkey-api', timestamp: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api/me', customerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/chat', chatRoutes);
app.use(notFound);
app.use(errorHandler);

configureChatSocket(io);

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  }
  await connectDatabase();
  await BookingSlot.init();
  const port = Number(process.env.PORT || 4000);
  server.listen(port, '0.0.0.0', () => console.log(`Roomkey API listening on http://localhost:${port}`));

  // Periodically release reservations whose payment window elapsed.
  setInterval(async () => {
    try {
      const expired = await Booking.find({ status: 'pending', paymentExpiresAt: { $lte: new Date() } }).select('_id');
      if (expired.length) {
        const ids = expired.map((item) => item._id);
        await Booking.updateMany({ _id: { $in: ids }, status: 'pending' }, { $set: { status: 'cancelled', cancelledAt: new Date() } });
        await BookingSlot.deleteMany({ bookingId: { $in: ids } });
      }
      await BookingSlot.deleteMany({ expiresAt: { $lte: new Date() } });
    } catch (error) {
      console.error('Expired booking cleanup failed:', error.message);
    }
  }, 60_000).unref();
}

start().catch((error) => {
  console.error('Unable to start Roomkey API:', error);
  process.exit(1);
});

process.on('SIGTERM', () => {
  io.close();
  server.close(() => process.exit(0));
});
