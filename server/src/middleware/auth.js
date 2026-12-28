import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../db.js';
import { config } from '../config.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !config.jwtSecret) return res.status(401).json({ error: 'Please sign in to continue.' });
  try {
    req.user = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (!ObjectId.isValid(req.user.sub)) throw new Error('Invalid session');
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  try {
    const account = await getDatabase().collection('users').findOne({ _id: new ObjectId(req.user.sub) }, { projection: { role: 1 } });
    if (!account) return res.status(401).json({ error: 'Account not found.' });
    req.user.role = account.role;
    return next();
  } catch (error) { return next(error); }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.' });
  return next();
}
