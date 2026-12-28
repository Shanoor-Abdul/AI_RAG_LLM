import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../db.js';
import { normalizeConversationTitle } from '../services/conversationTitle.js';

const router = Router();
const ownerQuery = (id, userId) => ({ _id: new ObjectId(id), userId: new ObjectId(userId) });

router.get('/', async (req, res, next) => {
  try {
    const conversations = await getDatabase().collection('conversations')
      .find({ userId: new ObjectId(req.user.sub) }, { projection: { title: 1, createdAt: 1, updatedAt: 1 } })
      .sort({ updatedAt: -1 }).limit(100).toArray();
    res.json({ conversations });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const now = new Date();
    const conversation = { userId: new ObjectId(req.user.sub), title: 'New conversation', createdAt: now, updatedAt: now };
    const result = await getDatabase().collection('conversations').insertOne(conversation);
    res.status(201).json({ conversation: { ...conversation, _id: result.insertedId } });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid conversation ID.' });
    const db = getDatabase();
    const conversation = await db.collection('conversations').findOne(ownerQuery(req.params.id, req.user.sub));
    if (!conversation) return res.status(404).json({ error: 'Conversation not found.' });
    const messages = await db.collection('messages').find({ conversationId: conversation._id }).sort({ createdAt: 1 }).toArray();
    res.json({ conversation, messages: messages.map(({ _id, role, text, attachments, createdAt }) => ({ id: _id.toString(), role, parts: [{ type: 'text', text }], attachments: attachments || [], createdAt })) });
  } catch (error) { next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid conversation ID.' });
    const title = normalizeConversationTitle(req.body?.title);
    if (!title) return res.status(400).json({ error: 'Enter a title between 1 and 100 characters.' });
    const conversation = await getDatabase().collection('conversations').findOneAndUpdate(
      ownerQuery(req.params.id, req.user.sub),
      { $set: { title, updatedAt: new Date() } },
      { returnDocument: 'after', projection: { title: 1, createdAt: 1, updatedAt: 1 } }
    );
    if (!conversation) return res.status(404).json({ error: 'Conversation not found.' });
    res.json({ conversation });
  } catch (error) { next(error); }
});

export default router;
