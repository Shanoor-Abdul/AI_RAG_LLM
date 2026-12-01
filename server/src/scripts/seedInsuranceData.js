import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { connectDatabase, closeDatabase } from '../db.js';
import { embedText } from '../embeddings.js';
import { splitIntoChunks } from '../rag.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(scriptDir, '../../../data');

async function readJson(filename) {
  return JSON.parse(await readFile(resolve(dataDir, filename), 'utf8'));
}

async function upsertById(collection, records, idField) {
  if (!records.length) return;
  const operations = records.map((record) => ({
    replaceOne: {
      filter: { [idField]: record[idField] },
      replacement: { ...record, tenantId: 'undercover', updatedAt: new Date() },
      upsert: true,
    },
  }));
  const result = await collection.bulkWrite(operations, { ordered: false });
  console.log(collection.collectionName + ':', {
    received: records.length,
    upserted: result.upsertedCount,
    modified: result.modifiedCount,
  });
}

async function replaceKnowledgeDocument(db, { sourceKey, filename, text, visibility }) {
  const documents = db.collection('knowledge_documents');
  const chunksCollection = db.collection('knowledge_chunks');

  const previous = await documents.findOne({ sourceKey });
  if (previous) {
    await chunksCollection.deleteMany({ documentId: previous._id });
    await documents.deleteOne({ _id: previous._id });
  }

  const chunks = splitIntoChunks(text);
  if (!chunks.length) throw new Error('No readable content for ' + filename);

  const documentId = sourceKey;
  const now = new Date();
  const chunkRecords = [];

  for (let index = 0; index < chunks.length; index += 1) {
    const content = chunks[index];
    chunkRecords.push({
      documentId,
      tenantId: 'undercover',
      source: filename,
      sourceKey,
      chunkIndex: index,
      content,
      embedding: await embedText(content),
      visibility,
      createdAt: now,
    });
  }

  await chunksCollection.insertMany(chunkRecords);
  await documents.insertOne({
    _id: documentId,
    tenantId: 'undercover',
    sourceKey,
    filename,
    visibility,
    chunks: chunkRecords.length,
    characters: text.length,
    createdAt: now,
    updatedAt: now,
  });

  console.log('Indexed knowledge document:', filename, '-', chunkRecords.length, 'chunks');
}

async function main() {
  const db = await connectDatabase();

  try {
    // Business data: these collections are the live application's source of truth.
    const company = await readJson('company.json');
    await db.collection('company_settings').replaceOne(
      { _id: 'undercover' },
      { ...company, _id: 'undercover', updatedAt: new Date() },
      { upsert: true },
    );

    const plansFile = await readJson('plans.json');
    await upsertById(db.collection('plans'), plansFile.plans, 'plan');
    await db.collection('plan_configuration').replaceOne(
      { _id: 'undercover' },
      { ...plansFile, _id: 'undercover', updatedAt: new Date() },
      { upsert: true },
    );

    const [customers, policies, claims, handlers, knowledge] = await Promise.all([
      readJson('customers.json'),
      readJson('policies.json'),
      readJson('claims.json'),
      readJson('handlers.json'),
      readJson('knowledge.json'),
    ]);

    await upsertById(db.collection('customers'), customers, 'customer_id');
    await upsertById(db.collection('policies'), policies, 'policy_id');
    await upsertById(db.collection('claims'), claims, 'claim_id');
    await upsertById(db.collection('handlers'), handlers, 'handler_id');
    const knowledgeRecords = knowledge.map((item, index) => ({\n      ...item,\n      fact_id: item.fact_id || item.topic + '-' + (index + 1),\n    }));\n    await upsertById(db.collection('knowledge_facts'), knowledgeRecords, 'fact_id');

    // RAG data: only approved operational knowledge documents are indexed.
    // Evaluation decisions, held-out data, and security attack fixtures are deliberately excluded.
    const policyWording = await readFile(resolve(dataDir, 'policy_wording.md'), 'utf8');
    const claimsManual = await readFile(resolve(dataDir, 'claims_manual.md'), 'utf8');
    const knowledgeText = knowledge
      .map((item, index) => 'Knowledge item ' + (index + 1) + '\nTopic: ' + item.topic + '\n' + item.fact)
      .join('\n\n');

    await replaceKnowledgeDocument(db, {
      sourceKey: 'policy-wording-2026.1',
      filename: 'policy_wording.md',
      text: policyWording,
      visibility: 'customer_and_staff',
    });
    await replaceKnowledgeDocument(db, {
      sourceKey: 'claims-manual-2026.2',
      filename: 'claims_manual.md',
      text: claimsManual,
      visibility: 'staff_only',
    });
    await replaceKnowledgeDocument(db, {
      sourceKey: 'knowledge-facts-seed',
      filename: 'knowledge.json',
      text: knowledgeText,
      visibility: 'staff_only',
    });

    console.log('\nInsurance sample data loaded successfully.');
    console.log('Collections: company_settings, plan_configuration, plans, customers, policies, claims, handlers, knowledge_facts, knowledge_documents, knowledge_chunks.');
  } finally {
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
