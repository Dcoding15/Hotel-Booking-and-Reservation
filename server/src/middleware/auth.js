import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AppError, asyncHandler } from '../utils.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError('Please sign in to continue.', 401);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError('Your session has expired. Please sign in again.', 401);
  }
  const user = await User.findById(payload.sub).select('+passwordHash');
  if (!user) throw new AppError('Account not found. Please sign in again.', 401);
  req.user = user;
  next();
});

export const requireCustomer = (req, _res, next) => {
  if (req.user?.role !== 'customer') return next(new AppError('Customer access required.', 403));
  next();
};

export const requireAdmin = (req, _res, next) => {
  if (req.user?.role !== 'admin') return next(new AppError('Administrator access required.', 403));
  next();
};
