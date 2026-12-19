/* HYPERMES feed worker: pure sorting and text search; never touches the DOM. */
'use strict';

function sortAndFilter(rows, query) {
  const fq = String(query || '').trim().toLowerCase();
  const cleanQ = fq.replace(/^[#@]+/, '');
  return rows.slice().sort((a, b) => {
    const pa = a.pinned ? 1 : 0;
    const pb = b.pinned ? 1 : 0;
    if (pa !== pb) return pb - pa;
    if (pa && pb && a.pinnedAt !== b.pinnedAt) return b.pinnedAt - a.pinnedAt;
    return b.timestamp - a.timestamp;
  }).filter(p => {
    if (!fq) return true;
    const pText = String(p.text || '').toLowerCase();
    const pTopic = String(p.topic || '').toLowerCase();
    const tags = [...(Array.isArray(p.hashtags) ? p.hashtags : []).map(t => String(t).toLowerCase()),
      ...(pText.match(/#[a-z0-9_а-яё]+/gi) || []).map(t => t.slice(1).toLowerCase())];
    const handle = String(p.username || '').toLowerCase();
    const name = String(p.displayName || '').toLowerCase();
    if (fq.startsWith('#')) return tags.some(t => t.includes(cleanQ)) || pText.includes(fq);
    if (fq.startsWith('@')) return handle.includes(fq) || name.includes(cleanQ);
    return pText.includes(fq) || pTopic.includes(fq) || tags.some(t => t.includes(cleanQ)) || handle.includes(fq) || name.includes(fq);
  }).map(p => String(p.id));
}

self.onmessage = event => {
  const data = event.data || {};
  if (data.type !== 'filter-sort') return;
  try {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    self.postMessage({ requestId: data.requestId, ids: sortAndFilter(rows, data.query) });
  } catch (error) {
    self.postMessage({ requestId: data.requestId, error: String(error && error.message || error) });
  }
};
