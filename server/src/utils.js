import crypto from 'node:crypto';
import mongoose from 'mongoose';

export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export const isValidObjectId = (id) => mongoose.isValidObjectId(id);

export function requireObjectId(id, label = 'ID') {
  if (!isValidObjectId(id)) throw new AppError(`Invalid ${label}`, 400);
  return id;
}

export function parseDateOnly(value, fieldName = 'date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(`A valid ${fieldName} is required (YYYY-MM-DD)`, 400);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AppError(`Invalid ${fieldName}`, 400);
  }
  return date;
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function dateKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function nightsBetween(checkIn, checkOut) {
  return Math.round((checkOut.getTime() - checkIn.getTime()) / 86400000);
}

export function signPayload(secret, value) {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

export function safeUser(user) {
  return {
    id: user._id,
    role: user.role,
    email: user.email,
    name: user.name,
    picture: user.picture || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export function formatMoney(cents) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format((cents || 0) / 100);
}
