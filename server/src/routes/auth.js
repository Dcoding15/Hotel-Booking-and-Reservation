import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AppError, asyncHandler, safeUser } from '../utils.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

function createToken(user) {
  return jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
}

router.post('/register', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name) throw new AppError('Please provide your name.', 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Please enter a valid email address.', 400);
  if (password.length < 8) throw new AppError('Password must be at least 8 characters.', 400);
  if (await User.exists({ email })) throw new AppError('An account with this email already exists. Please sign in.', 409);
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name,
    email,
    passwordHash,
    picture: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=ece8df&color=26352c`,
    role: 'customer'
  });
  res.status(201).json({ token: createToken(user), user: safeUser(user) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) throw new AppError('Please provide email and password.', 400);
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError('Wrong email or password.', 401);
  }
  res.json({ token: createToken(user), user: safeUser(user) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: safeUser(req.user) });
}));

export default router;
