export const NOTION_HEADERS = () => ({
  Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
  'Notion-Version': '2022-06-28',
  'Content-Type': 'application/json',
});

export function checkAuth(req, res) {
  const required = process.env.APP_PASSCODE;
  if (!required) return true;
  const provided = req.headers['x-passcode'];
  if (provided !== required) {
    res.status(401).json({ error: 'Unauthorized', passcodeRequired: true });
    return false;
  }
  return true;
}

export async function notionFetch(path, options = {}) {
  const res = await fetch(`https://api.notion.com/v1${path}`, {
    ...options,
    headers: { ...NOTION_HEADERS(), ...(options.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Notion API ${res.status}: ${text}`);
  }
  return res.json();
}

export async function queryAllPages(dbId) {
  if (!dbId) return [];
  const pages = [];
  let cursor;
  do {
    const body = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;
    const data = await notionFetch(`/databases/${dbId}/query`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    pages.push(...(data.results || []));
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return pages;
}

export async function getDbSchema(dbId) {
  const data = await notionFetch(`/databases/${dbId}`);
  const schema = {};
  for (const [name, meta] of Object.entries(data.properties || {})) {
    schema[name] = meta.type;
  }
  return schema;
}

export function formatProp(schema, name, value) {
  if (value === undefined || value === null || !(name in schema)) return undefined;
  const ptype = schema[name];
  if (ptype === 'title') return { title: [{ text: { content: String(value) } }] };
  if (ptype === 'rich_text') {
    const text = Array.isArray(value) ? value.join(', ') : String(value);
    return { rich_text: [{ text: { content: text.slice(0, 2000) } }] };
  }
  if (ptype === 'number') return { number: Number(value) };
  if (ptype === 'select') return { select: { name: String(value) } };
  if (ptype === 'status') return { status: { name: String(value) } };
  if (ptype === 'multi_select') {
    const arr = Array.isArray(value) ? value : [value];
    return { multi_select: arr.filter(Boolean).map((x) => ({ name: String(x) })) };
  }
  if (ptype === 'url') return { url: String(value) };
  if (ptype === 'date') return { date: { start: String(value) } };
  if (ptype === 'files') {
    return { files: [{ name: 'image', type: 'external', external: { url: String(value) } }] };
  }
  if (ptype === 'relation') {
    const ids = Array.isArray(value) ? value : [value];
    return { relation: ids.filter(Boolean).map((id) => ({ id })) };
  }
  return undefined;
}

export function readProp(prop) {
  if (!prop) return null;
  switch (prop.type) {
    case 'title':
      return (prop.title || []).map((t) => t.plain_text).join('').trim();
    case 'rich_text':
      return (prop.rich_text || []).map((t) => t.plain_text).join('').trim();
    case 'number':
      return prop.number;
    case 'select':
      return prop.select?.name || null;
    case 'status':
      return prop.status?.name || null;
    case 'multi_select':
      return (prop.multi_select || []).map((o) => o.name);
    case 'url':
      return prop.url || null;
    case 'files':
      return prop.files?.[0]?.external?.url || prop.files?.[0]?.file?.url || null;
    case 'date':
      return prop.date?.start || null;
    case 'relation':
      return (prop.relation || []).map((r) => r.id);
    case 'formula':
      return prop.formula?.number ?? prop.formula?.string ?? null;
    default:
      return null;
  }
}

export function readCover(page, picProp) {
  return (
    readProp(picProp) ||
    page.cover?.external?.url ||
    page.cover?.file?.url ||
    null
  );
}

// Notion column names carry trailing spaces or differ between databases.
const ALIASES = { 'Re-read': 'Revisit Count', 'Rewatch Count': 'Revisit Count', 'Re-read / Re-watch Count': 'Revisit Count' };
const canonical = (name) => ALIASES[name.trim()] || name.trim();

export const tidy = (props = {}) =>
  Object.fromEntries(Object.entries(props).map(([k, v]) => [canonical(k), v]));

// Turn { canonicalName: value } into Notion properties under the real column names.
export function toProps(schema, values) {
  const out = {};
  for (const real of Object.keys(schema)) {
    const name = canonical(real);
    if (!(name in values)) continue;
    const value = values[name];
    const type = schema[real];
    if (value === null && (type === 'number' || type === 'date')) out[real] = { [type]: null };
    else if (value === '' && type === 'url') continue;
    else if (value === '' && type === 'rich_text') out[real] = { rich_text: [] };
    else {
      const formatted = formatProp(schema, real, value);
      if (formatted) out[real] = formatted;
    }
  }
  return out;
}

// Find this year's page in the Goals database, creating it if missing.
export async function ensureYearId() {
  const dbId = process.env.GOALS_DB_ID;
  if (!dbId) return null;
  const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const schema = await getDbSchema(dbId);
  const titleKey = Object.keys(schema).find((k) => schema[k] === 'title');
  const pages = await queryAllPages(dbId);
  const found = pages.find((p) => readProp(p.properties?.[titleKey]) === year);
  if (found) return found.id;
  const created = await notionFetch('/pages', {
    method: 'POST',
    body: JSON.stringify({ parent: { database_id: dbId }, properties: { [titleKey]: formatProp(schema, titleKey, year) } }),
  });
  return created.id;
}
