import { checkAuth, getDbSchema, queryAllPages, formatProp, notionFetch, readProp } from './_notion.js';

const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';
const LANG_MAP = {
  en: 'English', zh: 'Chinese', cn: 'Chinese', ko: 'Korean',
  ja: 'Japanese', ms: 'Malay', th: 'Thai', fr: 'French', es: 'Spanish',
};

async function findGoalId() {
  if (!process.env.GOALS_DB_ID) return null;
  const year = String(new Date().getFullYear());
  const pages = await queryAllPages(process.env.GOALS_DB_ID);
  for (const p of pages) {
    for (const prop of Object.values(p.properties || {})) {
      if (prop.type === 'title' && (readProp(prop) || '').includes(year)) {
        return p.id;
      }
    }
  }
  return null;
}

async function upsertCreators(people, role) {
  if (!people?.length || !process.env.CREATORS_DB_ID) return [];
  const schema = await getDbSchema(process.env.CREATORS_DB_ID);
  const existing = await queryAllPages(process.env.CREATORS_DB_ID);
  const byName = new Map();
  for (const p of existing) {
    const n = (readProp(p.properties?.['Name']) || '').toLowerCase();
    if (n) byName.set(n, p);
  }
  const ids = [];
  for (const person of people) {
    const key = person.name.trim().toLowerCase();
    if (byName.has(key)) {
      ids.push(byName.get(key).id);
      continue;
    }
    const props = {
      Name: formatProp(schema, 'Name', person.name.trim()),
      Role: formatProp(schema, 'Role', [role]),
    };
    if (person.photo) {
      const pProp = formatProp(schema, 'Photo', person.photo);
      if (pProp) props.Photo = pProp;
    }
    const payload = {
      parent: { database_id: process.env.CREATORS_DB_ID },
      properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)),
    };
    if (person.photo) payload.cover = { type: 'external', external: { url: person.photo } };
    const created = await notionFetch('/pages', { method: 'POST', body: JSON.stringify(payload) });
    ids.push(created.id);
    byName.set(key, created);
  }
  return ids;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!checkAuth(req, res)) return;

  const { kind, item, platform = 'Netflix', format = 'Kindle', showType } = req.body || {};
  if (!kind || !item) return res.status(400).json({ error: 'Missing kind or item' });

  try {
    const goalId = await findGoalId();

    if (kind === 'book') {
      const schema = await getDbSchema(process.env.BOOKS_DB_ID);
      const authorIds = await upsertCreators((item.authors || []).map((name) => ({ name })), 'Author');
      const props = {
        Title: formatProp(schema, 'Title', item.title),
        Pic: formatProp(schema, 'Pic', item.cover),
        Author: formatProp(schema, 'Author', authorIds),
        Format: formatProp(schema, 'Format', format),
        Genre: formatProp(schema, 'Genre', item.genres || []),
        'Total Pages': formatProp(schema, 'Total Pages', item.pages || 0),
        'Current Page': formatProp(schema, 'Current Page', 0),
        Status: formatProp(schema, 'Status', 'To Read'),
        ...(goalId ? { Year: formatProp(schema, 'Year', [goalId]) } : {}),
      };
      const payload = {
        parent: { database_id: process.env.BOOKS_DB_ID },
        properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)),
      };
      if (item.cover) payload.cover = { type: 'external', external: { url: item.cover } };
      const created = await notionFetch('/pages', { method: 'POST', body: JSON.stringify(payload) });
      return res.status(200).json({ ok: true, id: created.id });
    }

    // Movie / Series via TMDB details
    const mediaType = item.mediaType === 'tv' ? 'tv' : 'movie';
    const dRes = await fetch(
      `https://api.themoviedb.org/3/${mediaType}/${item.id}?append_to_response=credits`,
      { headers: { Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}`, Accept: 'application/json' } }
    );
    if (!dRes.ok) throw new Error(`TMDB details ${dRes.status}`);
    const d = await dRes.json();
    const crew = d.credits?.crew || [];
    const cast = d.credits?.cast || [];

    const directors = mediaType === 'movie'
      ? crew.filter((c) => c.job === 'Director').slice(0, 2).map((c) => ({
          name: c.name, photo: c.profile_path ? `${TMDB_IMG}${c.profile_path}` : null,
        }))
      : (d.created_by || []).slice(0, 2).map((c) => ({
          name: c.name, photo: c.profile_path ? `${TMDB_IMG}${c.profile_path}` : null,
        }));

    const writers = [];
    const seenW = new Set();
    for (const c of crew) {
      if (c.department === 'Writing' && !seenW.has(c.name)) {
        seenW.add(c.name);
        writers.push({ name: c.name, photo: c.profile_path ? `${TMDB_IMG}${c.profile_path}` : null });
      }
      if (writers.length >= 2) break;
    }

    const topCast = cast.slice(0, 4).map((c) => ({
      name: c.name, photo: c.profile_path ? `${TMDB_IMG}${c.profile_path}` : null,
    }));

    const schema = await getDbSchema(process.env.MOVIES_DB_ID);
    const dirIds = await upsertCreators(directors, 'Director');
    const castIds = await upsertCreators(topCast, 'Actor');
    const writerVal = schema['Writer'] === 'relation'
      ? await upsertCreators(writers, 'Writer')
      : writers.map((w) => w.name);

    const poster = d.poster_path ? `${TMDB_IMG}${d.poster_path}` : item.cover;
    const rawLang = d.original_language || '';
    const lang = LANG_MAP[rawLang] || (rawLang ? rawLang.toUpperCase() : null);

    const props = {
      Title: formatProp(schema, 'Title', d.title || d.name || item.title),
      Pic: formatProp(schema, 'Pic', poster),
      Type: formatProp(schema, 'Type', showType || (mediaType === 'movie' ? 'Movie' : 'Drama')),
      Platform: formatProp(schema, 'Platform', platform),
      Genre: formatProp(schema, 'Genre', (d.genres || []).map((g) => g.name)),
      Language: formatProp(schema, 'Language', lang),
      'IMDB Scoring': formatProp(schema, 'IMDB Scoring', d.vote_average ? Number(d.vote_average.toFixed(1)) : null),
      'Total Eps': formatProp(schema, 'Total Eps', mediaType === 'movie' ? 1 : (d.number_of_episodes || 1)),
      'Current Ep': formatProp(schema, 'Current Ep', 0),
      Status: formatProp(schema, 'Status', 'Watchlist'),
      Director: formatProp(schema, 'Director', dirIds),
      Writer: formatProp(schema, 'Writer', writerVal),
      'Top Cast': formatProp(schema, 'Top Cast', castIds),
      ...(goalId ? { Year: formatProp(schema, 'Year', [goalId]) } : {}),
    };
    const payload = {
      parent: { database_id: process.env.MOVIES_DB_ID },
      properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)),
    };
    if (poster) payload.cover = { type: 'external', external: { url: poster } };
    const created = await notionFetch('/pages', { method: 'POST', body: JSON.stringify(payload) });
    res.status(200).json({ ok: true, id: created.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
