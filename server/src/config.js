import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'atlas_ai',
  openRouterKey: process.env.OPENROUTER_API_KEY || '',
  model: process.env.OPENROUTER_MODEL || 'openrouter/free',
  jwtSecret: process.env.JWT_SECRET || '',
  vectorIndex: process.env.MONGODB_VECTOR_INDEX || 'vector_index',
  embeddingModel: process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2',
  embeddingDimensions: 384,
};
