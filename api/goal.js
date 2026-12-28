import { checkAuth, notionFetch, queryAllPages, readProp } from './_notion.js';

const MAX_TARGET = 1000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!checkAuth(req, res)) return;

  const dbId = process.env.GOALS_DB_ID;
  if (!dbId) return res.status(500).json({ error: 'GOALS_DB_ID is not configured' });

  const target = Number(req.body?.booksTarget);
  if (!Number.isInteger(target) || target < 1 || target > MAX_TARGET) {
    return res.status(400).json({ error: `Goal must be a whole number between 1 and ${MAX_TARGET}` });
  }

  try {
    const year = String(new Date().getFullYear());
    const db = await notionFetch(`/databases/${dbId}`);
    const props = db.properties || {};
    const titleKey = Object.keys(props).find((k) => props[k].type === 'title');
    if (!titleKey) throw new Error('Goals database has no title property');
    const targetKey = ['Book Target', 'Books Target'].find((k) => props[k]?.type === 'number');
    if (!targetKey) {
      throw new Error('Goals database needs a "Book Target" number property');
    }

    const pages = await queryAllPages(dbId);
    const existing = pages.find((p) => (readProp(p.properties?.[titleKey]) || '').includes(year));

    if (existing) {
      await notionFetch(`/pages/${existing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ properties: { [targetKey]: { number: target } } }),
      });
      return res.status(200).json({ ok: true, id: existing.id, booksTarget: target });
    }

    const created = await notionFetch('/pages', {
      method: 'POST',
      body: JSON.stringify({
        parent: { database_id: dbId },
        properties: {
          [titleKey]: { title: [{ text: { content: year } }] },
          [targetKey]: { number: target },
        },
      }),
    });
    return res.status(200).json({ ok: true, id: created.id, booksTarget: target });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
