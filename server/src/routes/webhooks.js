import { Router } from 'express';
import Booking from '../models/Booking.js';
import { AppError, asyncHandler } from '../utils.js';
import { verifyWebhookSignature } from '../services/razorpay.js';
import { refreshPaymentFromWebhook } from '../services/bookingService.js';

const router = Router();

router.post('/razorpay', asyncHandler(async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
  if (!secret) throw new AppError('Webhook secret is not configured.', 503);
  const signature = req.headers['x-razorpay-signature'] || '';
  if (!verifyWebhookSignature(req.body, signature, secret)) throw new AppError('Invalid Razorpay webhook signature.', 401);
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); }
  catch { throw new AppError('Invalid webhook payload.', 400); }

  if (event.event === 'payment.captured') {
    const payment = event.payload?.payment?.entity;
    if (payment?.order_id && payment?.id) await refreshPaymentFromWebhook(payment.order_id, payment.id);
  }
  if (['refund.processed', 'refund.failed'].includes(event.event)) {
    const refund = event.payload?.refund?.entity;
    if (refund?.id) {
      await Booking.updateOne({ refundId: refund.id }, {
        $set: { refundStatus: refund.status === 'processed' ? 'processed' : 'failed' }
      });
    }
  }
  res.json({ ok: true });
}));

export default router;
