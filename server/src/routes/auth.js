import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDatabase } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const safeUser = (user) => ({ id: user._id.toString(), name: user.name, email: user.email, role: user.role });

function issueToken(user) {
  return jwt.sign({ sub: user._id.toString(), email: user.email, role: user.role, name: user.name }, config.jwtSecret, { expiresIn: '7d' });
}

router.post('/signup', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 10) {
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password with at least 10 characters.' });
    }
    const users = getDatabase().collection('users');
    if (await users.findOne({ email })) return res.status(409).json({ error: 'An account with this email already exists.' });
    const user = { name, email, passwordHash: await bcrypt.hash(password, 12), role: 'user', createdAt: new Date() };
    const result = await users.insertOne(user);
    user._id = result.insertedId;
    res.status(201).json({ token: issueToken(user), user: safeUser(user) });
  } catch (error) { next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = await getDatabase().collection('users').findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    res.json({ token: issueToken(user), user: safeUser(user) });
  } catch (error) { next(error); }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { ObjectId } = await import('mongodb');
    const user = await getDatabase().collection('users').findOne({ _id: new ObjectId(req.user.sub) }, { projection: { name: 1, email: 1, role: 1 } });
    if (!user) return res.status(401).json({ error: 'Account not found.' });
    res.json({ user: safeUser(user) });
  } catch (error) { next(error); }
});

export default router;
