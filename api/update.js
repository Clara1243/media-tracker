import { checkAuth, getDbSchema, formatProp, notionFetch } from './_notion.js';

export default async function handler(req, res) {
  if (req.method !== 'PATCH') return res.status(405).json({ error: 'Method not allowed' });
  if (!checkAuth(req, res)) return;

  const { pageId, kind, updates } = req.body || {};
  if (!pageId || !kind || !updates) {
    return res.status(400).json({ error: 'Missing pageId, kind, or updates' });
  }

  try {
    const dbId = kind === 'books' ? process.env.BOOKS_DB_ID : process.env.MOVIES_DB_ID;
    const schema = await getDbSchema(dbId);
    const props = {};

    const mapping = {
      status: 'Status',
      currentEp: 'Current Ep',
      currentPage: 'Current Page',
      rating: 'Rating',
      dateFinished: 'Date Finished',
      lastFinished: 'Last Finished',
      revisitCount: 'Re-read / Re-watch Count',
      reviewSnippet: 'Review Snippet',
    };

    for (const [key, val] of Object.entries(updates)) {
      const colName = mapping[key];
      if (!colName) continue;
      const formatted = formatProp(schema, colName, val);
      if (formatted) props[colName] = formatted;
    }

    await notionFetch(`/pages/${pageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ properties: props }),
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
