import { checkAuth, notionFetch } from './_notion.js';

function plainText(richText = []) {
  return richText.map((t) => t.plain_text).join('');
}

async function fetchBlockTree(blockId) {
  const data = await notionFetch(`/blocks/${blockId}/children?page_size=100`);
  const items = [];
  for (const b of data.results || []) {
    const type = b.type;
    const text = plainText(b[type]?.rich_text || []);
    const node = { id: b.id, type, text, children: [] };
    if (b.has_children && type === 'toggle') {
      node.children = await fetchBlockTree(b.id);
    }
    items.push(node);
  }
  return items;
}

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Missing id' });
  try {
    const blocks = await fetchBlockTree(id);
    res.status(200).json({ blocks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
