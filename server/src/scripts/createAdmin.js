import bcrypt from 'bcryptjs';
import { connectDatabase, closeDatabase, getDatabase } from '../db.js';

const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = String(process.env.ADMIN_PASSWORD || '');
const name = String(process.env.ADMIN_NAME || 'Atlas Administrator').trim();
if (!email || !/^\S+@\S+\.\S+$/.test(email) || password.length < 14) {
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 14 characters) in server/.env before running npm run create:admin.');
}
await connectDatabase();
try {
  const users = getDatabase().collection('users');
  const existing = await users.findOne({ email });
  if (existing) {
    await users.updateOne({ _id: existing._id }, { $set: { role: 'admin', passwordHash: await bcrypt.hash(password, 12), name } });
    console.log('Existing account promoted to admin and password reset:', email);
  } else {
    await users.insertOne({ name, email, passwordHash: await bcrypt.hash(password, 12), role: 'admin', createdAt: new Date() });
    console.log('Admin account created:', email);
  }
} finally { await closeDatabase(); }
