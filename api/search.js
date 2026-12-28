import { checkAuth } from './_notion.js';

const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  const { type = 'movie', q = '' } = req.query;
  const query = String(q).trim();
  if (type === 'details') {
    const { id, mediaType } = req.query;
    if (!/^\d+$/.test(id || '') || !['movie', 'tv'].includes(mediaType)) return res.status(400).json({ error: 'Bad id' });
    const r = await fetch(`https://api.themoviedb.org/3/${mediaType}/${id}`, {
      headers: { Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}`, Accept: 'application/json' },
    });
    if (!r.ok) return res.status(502).json({ error: `TMDB ${r.status}` });
    const d = await r.json();
    return res.status(200).json({ genres: (d.genres || []).map((g) => g.name), totalEps: mediaType === 'movie' ? 1 : d.number_of_episodes || 1 });
  }
  if (!query) return res.status(200).json({ results: [] });

  try {
    if (type === 'book') {
      const params = new URLSearchParams({ q: query, maxResults: '6' });
      if (process.env.GOOGLE_BOOKS_API_KEY) {
        params.set('key', process.env.GOOGLE_BOOKS_API_KEY);
      }
      const r = await fetch(`https://www.googleapis.com/books/v1/volumes?${params}`);
      if (r.ok) {
        const data = await r.json();
        const items = (data.items || []).map((it) => {
          const info = it.volumeInfo || {};
          const cover = info.imageLinks?.thumbnail?.replace('http://', 'https://') || null;
          return {
            source: 'google_books',
            id: it.id,
            title: info.title || query,
            subtitle: (info.authors || []).join(', ') || 'Unknown author',
            year: (info.publishedDate || '').slice(0, 4),
            pages: info.pageCount || 0,
            genres: (info.categories || []).slice(0, 3),
            authors: info.authors || [],
            cover,
          };
        });
        if (items.length) return res.status(200).json({ results: items });
      }
      const ol = await fetch(
        `https://openlibrary.org/search.json?title=${encodeURIComponent(query)}&limit=6`,
        { headers: { 'User-Agent': 'NotionMediaTracker/1.0' } }
      );
      const olData = await ol.json();
      const results = (olData.docs || []).map((d) => ({
        source: 'open_library',
        id: d.key,
        title: d.title || query,
        subtitle: (d.author_name || []).join(', ') || 'Unknown author',
        year: d.first_publish_year ? String(d.first_publish_year) : '',
        pages: d.number_of_pages_median || 0,
        genres: (d.subject || []).slice(0, 3),
        authors: d.author_name || [],
        cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
      }));
      return res.status(200).json({ results });
    }

    const r = await fetch(
      `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(query)}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}`,
          Accept: 'application/json',
        },
      }
    );
    if (!r.ok) throw new Error(`TMDB ${r.status}`);
    const data = await r.json();
    const results = (data.results || [])
      .filter((x) => x.media_type === 'movie' || x.media_type === 'tv')
      .slice(0, 6)
      .map((x) => ({
        source: 'tmdb',
        id: x.id,
        mediaType: x.media_type,
        title: x.title || x.name || query,
        subtitle: x.media_type === 'movie' ? 'Movie' : 'Series / Show',
        year: (x.release_date || x.first_air_date || '').slice(0, 4),
        score: x.vote_average ? Number(x.vote_average.toFixed(1)) : null,
        cover: x.poster_path ? `${TMDB_IMG}${x.poster_path}` : null,
      }));
    res.status(200).json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
