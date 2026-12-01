import { ObjectId } from 'mongodb';
import { getDatabase } from './db.js';
import { embedText } from './embeddings.js';
import { config } from './config.js';

const CHUNK_SIZE = 1100;
const CHUNK_OVERLAP = 160;

// This demo currently serves one seeded insurer. Never take this tenant ID
// from the browser; replace it with a verified tenant from authentication
// before enabling multiple tenants.
const INSURANCE_TENANT_ID = 'undercover';
const CUSTOMER_VISIBLE_DOCUMENTS = ['customer_and_staff'];

export function splitIntoChunks(text) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_SIZE, clean.length);
    if (end < clean.length) {
      const boundary = clean.lastIndexOf(' ', end);
      if (boundary > start + CHUNK_SIZE * 0.65) end = boundary;
    }
    const content = clean.slice(start, end).trim();
    if (content.length > 40) chunks.push(content);
    if (end >= clean.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

export async function indexDocument({ filename, text, mimeType, uploadedBy }) {
  const db = getDatabase();
  const chunks = splitIntoChunks(text);
  if (!chunks.length) throw new Error('No readable text was found in this file.');

  const documentId = new ObjectId();
  const metadata = {
    _id: documentId, filename, source: filename, mimeType, chunks: chunks.length,
    characters: text.length, tenantId: INSURANCE_TENANT_ID, visibility: 'customer_and_staff',
    status: 'active', uploadedBy, createdAt: new Date(),
  };
  const indexedChunks = [];
  try {
    for (let index = 0; index < chunks.length; index += 1) {
      indexedChunks.push({
        documentId, tenantId: INSURANCE_TENANT_ID, visibility: 'customer_and_staff',
        source: filename, chunkIndex: index, content: chunks[index],
        embedding: await embedText(chunks[index]), mimeType, createdAt: new Date(),
      });
    }
    await db.collection('knowledge_chunks').insertMany(indexedChunks);
    await db.collection('knowledge_documents').insertOne(metadata);
    // A same-name upload is treated as a replacement. Keep the old version
    // until the new chunks and metadata have been stored successfully.
    const previous = await db.collection('knowledge_documents')
      .find({ _id: { $ne: documentId }, tenantId: INSURANCE_TENANT_ID, filename })
      .project({ _id: 1 }).toArray();
    if (previous.length) {
      const previousIds = previous.map((item) => item._id);
      await db.collection('knowledge_chunks').deleteMany({ documentId: { $in: previousIds }, tenantId: INSURANCE_TENANT_ID });
      await db.collection('knowledge_documents').deleteMany({ _id: { $in: previousIds }, tenantId: INSURANCE_TENANT_ID });
    }
    return { documentId: documentId.toString(), chunks: indexedChunks.length };
  } catch (error) {
    await db.collection('knowledge_chunks').deleteMany({ documentId });
    await db.collection('knowledge_documents').deleteOne({ _id: documentId });
    throw error;
  }
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
}

// Retrieve only approved customer-visible insurance knowledge. Staff-only
// manuals and internal knowledge facts are deliberately excluded from chat.
export async function retrieveInsuranceContext(question, limit = 5) {
  const db = getDatabase();
  const collection = db.collection('knowledge_chunks');
  console.log('Insurance RAG: generating query embedding...');
  const queryVector = await embedText(question);
  console.log('Insurance RAG: query embedding ready; searching knowledge_chunks...');
  const accessFilter = {
    tenantId: INSURANCE_TENANT_ID,
    visibility: { $in: CUSTOMER_VISIBLE_DOCUMENTS },
  };

  try {
    const matches = await collection.aggregate([
      {
        $vectorSearch: {
          index: config.vectorIndex,
          path: 'embedding',
          queryVector,
          numCandidates: Math.max(100, limit * 20),
          limit,
          filter: accessFilter,
        },
      },
      {
        $project: {
          _id: 0,
          content: 1,
          source: 1,
          chunkIndex: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]).toArray();

    console.log('Insurance RAG: Atlas Vector Search returned', matches.length, 'matches.');
    return matches.map((item) => ({ ...item, score: item.score ?? 0 }));
  } catch (error) {
    if (!/index|vectorSearch|PlanExecutor|Search index/i.test(error.message || '')) throw error;

    console.warn('Insurance Vector Search unavailable; using filtered local cosine-search fallback:', error.message);
    const candidates = await collection
      .find(accessFilter, { projection: { _id: 0, content: 1, source: 1, chunkIndex: 1, embedding: 1 } })
      .limit(2000)
      .toArray();
    console.log('Insurance RAG fallback: loaded', candidates.length, 'filtered chunks.');

    return candidates
      .filter((item) => Array.isArray(item.embedding) && item.embedding.length === queryVector.length)
      .map((item) => ({ ...item, score: cosineSimilarity(queryVector, item.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ content, source, chunkIndex, score }) => ({ content, source, chunkIndex, score }));
  }
}

// Legacy retrieval for documents uploaded through the original generic RAG flow.
export async function retrieveContext(question, limit = 5) {
  const db = getDatabase();
  const queryVector = await embedText(question);
  try {
    const matches = await db.collection('chunks').aggregate([
      { $vectorSearch: {
        index: config.vectorIndex,
        path: 'embedding',
        queryVector,
        numCandidates: 100,
        limit,
      } },
      { $project: { content: 1, source: 1, chunkIndex: 1, score: { $meta: 'vectorSearchScore' } } },
    ]).toArray();
    return matches.map((item) => ({ ...item, score: item.score ?? 0 }));
  } catch (error) {
    if (!/index|vectorSearch|PlanExecutor|Search index/i.test(error.message || '')) throw error;
    console.warn('Generic document Vector Search unavailable; using a small local cosine-search fallback.');
    const candidates = await db.collection('chunks')
      .find({}, { projection: { content: 1, source: 1, chunkIndex: 1, embedding: 1 } })
      .limit(2000).toArray();
    return candidates
      .filter((item) => Array.isArray(item.embedding) && item.embedding.length === queryVector.length)
      .map((item) => ({ ...item, score: cosineSimilarity(queryVector, item.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ content, source, chunkIndex, score }) => ({ content, source, chunkIndex, score }));
  }
}

export async function deleteDocument(id) {
  if (!ObjectId.isValid(id)) return false;
  const db = getDatabase();
  const _id = new ObjectId(id);
  const result = await db.collection('knowledge_documents').deleteOne({ _id, tenantId: INSURANCE_TENANT_ID });
  if (result.deletedCount) await db.collection('knowledge_chunks').deleteMany({ documentId: _id, tenantId: INSURANCE_TENANT_ID });
  return result.deletedCount > 0;
}
