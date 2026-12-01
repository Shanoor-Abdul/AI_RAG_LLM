import { MongoClient } from 'mongodb';
import { config } from './config.js';

let client;
let database;

export async function connectDatabase() {
  if (!config.mongoUri) throw new Error('MONGODB_URI is missing. Add it to server/.env.');
  client = new MongoClient(config.mongoUri, { maxPoolSize: 20, minPoolSize: 1 });
  await client.connect();
  database = client.db(config.mongoDb);
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('conversations').createIndex({ userId: 1, updatedAt: -1 }),
    database.collection('messages').createIndex({ conversationId: 1, createdAt: 1 }),
    database.collection('chat_attachments').createIndex({ conversationId: 1, userId: 1, createdAt: -1 }),
    database.collection('documents').createIndex({ createdAt: -1 }),
    database.collection('chunks').createIndex({ documentId: 1 }),
    database.collection('chunks').createIndex({ source: 1 }),
    database.collection('knowledge_documents').createIndex({ tenantId: 1, createdAt: -1 }),
    database.collection('knowledge_documents').createIndex({ tenantId: 1, filename: 1 }),
    database.collection('knowledge_chunks').createIndex({ documentId: 1, tenantId: 1 }),
    database.collection('knowledge_chunks').createIndex({ tenantId: 1, visibility: 1 }),
  ]);
  console.log('Connected to MongoDB:', config.mongoDb);
  return database;
}

export function getDatabase() {
  if (!database) throw new Error('Database is not connected yet.');
  return database;
}

export async function closeDatabase() {
  if (client) await client.close();
}
