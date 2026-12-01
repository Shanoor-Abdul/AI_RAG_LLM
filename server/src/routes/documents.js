import { Router } from 'express';
import multer from 'multer';
import { getDatabase } from '../db.js';
import { extractText } from '../extractText.js';
import { deleteDocument, indexDocument } from '../rag.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = /\.(pdf|docx|txt|md)$/i.test(file.originalname);
    callback(allowed ? null : new Error('Only PDF, DOCX, TXT and MD files are supported.'), allowed);
  },
});

router.get('/', requireAdmin, async (_req, res, next) => {
  try {
    const documents = await getDatabase().collection('knowledge_documents')
      .find({ tenantId: 'undercover' }, { projection: { filename: 1, chunks: 1, characters: 1, createdAt: 1, mimeType: 1, status: 1 } })
      .sort({ createdAt: -1 }).toArray();
    res.json({ documents });
  } catch (error) { next(error); }
});

router.post('/', requireAdmin, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });
    const text = await extractText(req.file);
    if (!text.trim()) return res.status(422).json({ error: 'No text could be extracted. Scanned PDFs need OCR, which is not enabled yet.' });
    const result = await indexDocument({ filename: req.file.originalname, text, mimeType: req.file.mimetype, uploadedBy: req.user.sub });
    res.status(201).json({ ...result, message: 'Document added to the shared knowledge base.' });
  } catch (error) { next(error); }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const deleted = await deleteDocument(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Document not found.' });
    res.json({ message: 'Document and its indexed chunks deleted.' });
  } catch (error) { next(error); }
});

export default router;
