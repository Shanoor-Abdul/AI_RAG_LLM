import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { connectDatabase, closeDatabase } from './db.js';
import documentsRouter from './routes/documents.js';
import chatRouter from './routes/chat.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientOrigin.split(',').map((item) => item.trim()), methods: ['GET', 'POST', 'DELETE'] }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'atlas-ai-api' }));
app.use('/api/documents', documentsRouter);
app.use('/api/chat', chatRouter);
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: error.message || 'Internal server error' });
});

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
