import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { connectDatabase, closeDatabase } from './db.js';
import documentsRouter from './routes/documents.js';
import chatRouter from './routes/chat.js';
import authRouter from './routes/auth.js';
import conversationsRouter from './routes/conversations.js';
import { requireAuth } from './middleware/auth.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientOrigin.split(',').map((item) => item.trim()), methods: ['GET', 'POST', 'PATCH', 'DELETE'] }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'atlas-ai-api' }));
app.use('/api/auth', authRouter);
app.use('/api/conversations', requireAuth, conversationsRouter);
app.use('/api/documents', requireAuth, documentsRouter);
app.use('/api/chat', requireAuth, chatRouter);
app.use((error, _req, res, _next) => {
  console.error(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
  res.status(status).json({ error: status >= 500 ? 'Internal server error. Please try again.' : error.message || 'Invalid request.' });
});

if (!config.jwtSecret) throw new Error('JWT_SECRET is missing. Add a strong random secret to server/.env.');
await connectDatabase();
const server = app.listen(config.port, () => console.log('API listening on http://localhost:' + config.port));

async function shutdown() {
  server.close(async () => {
    await closeDatabase();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
