import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConversationTitle } from '../src/services/conversationTitle.js';
test('normalizes whitespace in conversation titles', () => {
  assert.equal(normalizeConversationTitle('  Travel   cover\nquestions  '), 'Travel cover questions');
});
test('rejects invalid and overlong titles', () => {
  for (const value of ['', '  ', null, {}, 123, 'a'.repeat(101)]) assert.equal(normalizeConversationTitle(value), null);
  assert.equal(normalizeConversationTitle('a'.repeat(100)), 'a'.repeat(100));
});
