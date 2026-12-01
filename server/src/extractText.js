import { createRequire } from 'node:module';
import mammoth from 'mammoth';

const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

export async function extractText(file) {
  const extension = file.originalname.toLowerCase().split('.').pop();
  if (extension === 'txt' || extension === 'md') return file.buffer.toString('utf8');
  if (extension === 'pdf') {
    const result = await pdf(file.buffer);
    return result.text || '';
  }
  if (extension === 'docx') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value || '';
  }
  throw new Error('Unsupported file type. Upload PDF, DOCX, TXT or MD.');
}
