import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function signToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
}

function validate(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter a valid email' };
  // bcrypt only uses the first 72 bytes, so longer passwords are rejected.
  if (password.length < 8 || password.length > 72) {
    return { error: 'Password must be 8 to 72 characters' };
  }
  return { email, password };
}

router.post('/signup', async (req, res) => {
  const v = validate(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  if (await User.exists({ email: v.email })) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const passwordHash = await bcrypt.hash(v.password, 10);
  const user = await User.create({ email: v.email, passwordHash });
  res.status(201).json({ token: signToken(user.id), user: { id: user.id, email: user.email } });
});

router.post('/login', async (req, res) => {
  const v = validate(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  const user = await User.findOne({ email: v.email });
  const ok = user && (await bcrypt.compare(v.password, user.passwordHash));
  // Same message for "no such user" and "wrong password" so emails can't be probed.
  if (!ok) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: signToken(user.id), user: { id: user.id, email: user.email } });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(401).json({ error: 'User no longer exists' });
  res.json({ user: { id: user.id, email: user.email } });
});

export default router;