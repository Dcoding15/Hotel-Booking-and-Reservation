import Razorpay from 'razorpay';
import { AppError, signPayload } from '../utils.js';

let client;
export function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes('your_key_id')) {
    throw new AppError('Online payments are not configured. Add Razorpay test credentials to server/.env.', 503);
  }
  if (!client) client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return { client, keyId, keySecret };
}

export function verifyCheckoutSignature(orderId, paymentId, signature, secret) {
  const expected = signPayload(secret, `${orderId}|${paymentId}`);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature || '', 'hex');
  return a.length === b.length && a.length > 0 && (awaitlessTimingSafeEqual(a, b));
}

function awaitlessTimingSafeEqual(a, b) {
  // timingSafeEqual is imported lazily to keep this helper synchronous and explicit.
  return a.length === b.length && cryptoTimingSafeEqual(a, b);
}

import { timingSafeEqual as cryptoTimingSafeEqual } from 'node:crypto';

export function verifyWebhookSignature(rawBody, signature, secret) {
  const expected = signPayload(secret, rawBody.toString('utf8'));
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature || '', 'hex');
  return a.length === b.length && a.length > 0 && cryptoTimingSafeEqual(a, b);
}
