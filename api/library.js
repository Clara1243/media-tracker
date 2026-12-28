import { checkAuth, queryAllPages, readProp, readCover, tidy } from './_notion.js';

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  try {
    const [moviePages, bookPages, creatorPages, goalPages] = await Promise.all([
      queryAllPages(process.env.MOVIES_DB_ID),
      queryAllPages(process.env.BOOKS_DB_ID),
      queryAllPages(process.env.CREATORS_DB_ID),
      queryAllPages(process.env.GOALS_DB_ID),
    ]);

    const normalizeId = (id) => String(id).replace(/-/g, '');
    const goalYearById = new Map(
      goalPages.map((p) => {
        const pr = p.properties || {};
        const titleKey = Object.keys(pr).find((k) => pr[k].type === 'title');
        return [normalizeId(p.id), titleKey ? readProp(pr[titleKey]) : ''];
      }),
    );
    // "Year" is a relation to the Goals database, so map the linked goal page IDs to their year titles.
    const resolveYear = (raw) => {
      if (!Array.isArray(raw)) return raw ?? null;
      const years = raw.map((id) => goalYearById.get(normalizeId(id))).filter(Boolean);
      return years.length ? years.join(', ') : null;
    };

    const movies = moviePages.map((p) => {
      const pr = tidy(p.properties);
      return {
        id: p.id,
        kind: 'movies',
        title: readProp(pr['Title']) || 'Untitled',
        pic: readCover(p, pr['Pic']),
        type: readProp(pr['Type']) || 'Movie',
        platform: readProp(pr['Platform']) || 'Other',
        genre: readProp(pr['Genre']) || [],
        language: readProp(pr['Language']) || null,
        imdb: readProp(pr['IMDB Scoring']),
        status: readProp(pr['Status']) || 'Watchlist',
        currentEp: readProp(pr['Current Ep']) ?? 0,
        totalEps: readProp(pr['Total Eps']) ?? 1,
        rating: readProp(pr['Rating']),
        dateFinished: readProp(pr['Date Finished']),
        lastFinished: readProp(pr['Last Finished']),
        revisitCount: readProp(pr['Revisit Count']) ?? 0,
        reviewSnippet: readProp(pr['Review Snippet']) || '',
        year: resolveYear(readProp(pr['Year'])),
        directorIds: readProp(pr['Director']) || [],
        castIds: readProp(pr['Top Cast']) || [],
        writerIds: Array.isArray(readProp(pr['Writer'])) ? readProp(pr['Writer']) : [],
        writerText: typeof readProp(pr['Writer']) === 'string' ? readProp(pr['Writer']) : '',
      };
    });

    const books = bookPages.map((p) => {
      const pr = tidy(p.properties);
      return {
        id: p.id,
        kind: 'books',
        title: readProp(pr['Title']) || 'Untitled',
        pic: readCover(p, pr['Pic']),
        format: readProp(pr['Format']) || 'Kindle',
        genre: readProp(pr['Genre']) || [],
        status: readProp(pr['Status']) || 'To Read',
        currentPage: readProp(pr['Current Page']) ?? 0,
        totalPages: readProp(pr['Total Pages']) ?? 0,
        rating: readProp(pr['Rating']),
        dateFinished: readProp(pr['Date Finished']),
        lastFinished: readProp(pr['Last Finished']),
        year: resolveYear(readProp(pr['Year'])),
        revisitCount: readProp(pr['Revisit Count']) ?? 0,
        reviewSnippet: readProp(pr['Review Snippet']) || '',
        authorIds: readProp(pr['Author']) || [],
      };
    });

    const creators = creatorPages.map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        name: readProp(pr['Name']) || 'Unknown',
        roles: readProp(pr['Role']) || [],
        photo: readCover(p, pr['Photo']),
        totalWorks: readProp(pr['Total Works']) ?? 0,
        affinityScore: readProp(pr['Affinity Score']) ?? 0,
      };
    });

    const goals = goalPages.map((p) => {
      const pr = p.properties || {};
      const titleKey = Object.keys(pr).find((k) => pr[k].type === 'title');
      return {
        id: p.id,
        year: titleKey ? readProp(pr[titleKey]) : '',
        booksTarget: readProp(pr['Book Target'] ?? pr['Books Target']) ?? 0,
        moviesTarget: readProp(pr['Movies Target']) ?? 0,
        dramasTarget: readProp(pr['Dramas Target']) ?? 0,
      };
    });

    res.status(200).json({ movies, books, creators, goals });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
