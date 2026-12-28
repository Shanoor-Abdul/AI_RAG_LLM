export function normalizeConversationTitle(value) {
  if (typeof value !== 'string') return null;
  const title = value.trim().replace(/\s+/g, ' ');
  return title.length > 0 && title.length <= 100 ? title : null;
}
