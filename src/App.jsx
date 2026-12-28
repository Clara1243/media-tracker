import { useEffect, useMemo, useState } from 'react';
import {
  Film, BookOpen, Users, Sparkles, Plus, X, Search,
  Check, RotateCcw, ChevronLeft, ChevronRight, Lock, Loader2
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [tab, setTab] = useState('home');
  const [data, setData] = useState({ movies: [], books: [], creators: [], goals: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passcode, setPasscode] = useState(() => localStorage.getItem('mt_passcode') || '');
  const [needPasscode, setNeedPasscode] = useState(false);

  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [movieFilter, setMovieFilter] = useState('All');
  const [bookFilter, setBookFilter] = useState('All');
  const [creatorRole, setCreatorRole] = useState('All');
  const [wrappedSlide, setWrappedSlide] = useState(0);

  const headers = useMemo(
    () => ({ 'Content-Type': 'application/json', 'x-passcode': passcode }),
    [passcode]
  );

  const wrappedUnlocked = useMemo(() => {
    const now = new Date();
    const forced = new URLSearchParams(window.location.search).get('wrapped') === '1';
    return forced || (now.getMonth() === 11 && now.getDate() >= 15);
  }, []);

  async function loadLibrary() {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/library', { headers });
      if (r.status === 401) {
        setNeedPasscode(true);
        setLoading(false);
        return;
      }
      if (!r.ok) throw new Error((await r.json()).error || 'Failed to load');
      const json = await r.json();
      setData(json);
      setNeedPasscode(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLibrary();
  }, [passcode]);

  async function updateItem(item, updates) {
    await fetch('/api/update', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ pageId: item.id, kind: item.kind, updates }),
    });
    await loadLibrary();
    setSelected((prev) => (prev && prev.id === item.id ? { ...prev, ...updates } : prev));
  }

  const creatorMap = useMemo(() => {
    const m = {};
    for (const c of data.creators) m[c.id] = c;
    return m;
  }, [data.creators]);

  const currentYear = String(new Date().getFullYear());
  const currentGoal = data.goals.find((g) => g.year.includes(currentYear));
  const finishedBooks = data.books.filter((b) => b.status === 'Finished');
  const finishedMovies = data.movies.filter((m) => m.status === 'Finished');

  const watching = data.movies.filter((m) => m.status === 'Watching');
  const reading = data.books.filter((b) => b.status === 'Reading');

  const filteredMovies = data.movies.filter(
    (m) => movieFilter === 'All' || m.type === movieFilter || m.platform === movieFilter
  );
  const filteredBooks = data.books.filter(
    (b) => bookFilter === 'All' || b.format === bookFilter || b.status === bookFilter
  );
  const filteredCreators = data.creators
    .filter((c) => creatorRole === 'All' || c.roles.includes(creatorRole))
    .sort((a, b) => (b.affinityScore || 0) - (a.affinityScore || 0));

  if (needPasscode) {
    return <PasscodeScreen onSave={(code) => { localStorage.setItem('mt_passcode', code); setPasscode(code); }} />;
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 pb-20">
      {/* Top Nav */}
      <header className="sticky top-0 z-30 bg-neutral-950/90 backdrop-blur border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 overflow-x-auto">
            <span className="font-bold tracking-tight text-lg whitespace-nowrap">MediaHub</span>
            <nav className="flex items-center gap-1 text-sm">
              {[
                ['home', 'Home', Film],
                ['movies', 'Movies & Series', Film],
                ['books', 'Bookshelf', BookOpen],
                ['creators', 'Creators', Users],
                ['wrapped', 'Wrapped', Sparkles],
              ].map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`px-3 py-1.5 rounded-full flex items-center gap-1.5 whitespace-nowrap transition ${
                    tab === id ? 'bg-white text-black font-medium' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="shrink-0 bg-red-600 hover:bg-red-500 text-white text-sm font-medium px-3.5 py-1.5 rounded-full flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Entry
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-8">
        {error && (
          <div className="bg-red-950/60 border border-red-800 text-red-200 px-4 py-3 rounded-xl text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24 text-neutral-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading library from Notion...
          </div>
        ) : (
          <>
            {tab === 'home' && (
              <div className="space-y-8">
                {currentGoal && (
                  <section className="grid sm:grid-cols-2 gap-4">
                    <GoalBar label={`${currentYear} Books`} value={finishedBooks.length} target={currentGoal.booksTarget} />
                    <GoalBar label={`${currentYear} Movies & Series`} value={finishedMovies.length} target={currentGoal.moviesTarget + currentGoal.dramasTarget} />
                  </section>
                )}

                <ShelfRow
                  title="Continue Watching"
                  items={watching.length ? watching : data.movies.slice(0, 8)}
                  onSelect={setSelected}
                  onQuickEp={(item) => updateItem(item, { currentEp: (item.currentEp || 0) + 1 })}
                />
                <ShelfRow
                  title="Currently Reading"
                  items={reading.length ? reading : data.books.slice(0, 8)}
                  onSelect={setSelected}
                />
              </div>
            )}

            {tab === 'movies' && (
              <section className="space-y-4">
                <FilterPills
                  options={['All', 'Movie', 'Drama', 'Sitcom', 'Show', 'Netflix', 'Iyifan', 'Cinema']}
                  active={movieFilter}
                  onChange={setMovieFilter}
                />
                <PosterGrid items={filteredMovies} onSelect={setSelected} />
              </section>
            )}

            {tab === 'books' && (
              <section className="space-y-4">
                <FilterPills
                  options={['All', 'Kindle', 'Physical', 'Reading', 'To Read', 'Finished', 'DNF']}
                  active={bookFilter}
                  onChange={setBookFilter}
                />
                <PosterGrid items={filteredBooks} onSelect={setSelected} />
              </section>
            )}

            {tab === 'creators' && (
              <section className="space-y-4">
                <FilterPills
                  options={['All', 'Actor', 'Director', 'Writer', 'Author']}
                  active={creatorRole}
                  onChange={setCreatorRole}
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
                  {filteredCreators.map((c) => (
                    <div key={c.id} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
                      <div className="aspect-[3/4] bg-neutral-800">
                        {c.photo ? (
                          <img src={c.photo} alt={c.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-600 text-2xl font-bold">
                            {c.name.slice(0, 1)}
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="font-medium text-sm truncate">{c.name}</div>
                        <div className="text-xs text-neutral-400 truncate">{c.roles.join(', ') || 'Creator'}</div>
                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="text-amber-400 font-semibold">★ {c.affinityScore || '—'}</span>
                          <span className="text-neutral-500">{c.totalWorks} works</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === 'wrapped' && (
              wrappedUnlocked ? (
                <WrappedDeck
                  year={currentYear}
                  books={finishedBooks}
                  movies={finishedMovies}
                  creators={filteredCreators}
                  slide={wrappedSlide}
                  setSlide={setWrappedSlide}
                />
              ) : (
                <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-12 text-center space-y-3">
                  <Lock className="w-10 h-10 mx-auto text-neutral-500" />
                  <h2 className="text-xl font-semibold">Annual Wrapped Unlocks Dec 15</h2>
                  <p className="text-sm text-neutral-400">
                    Come back in mid-December to view your {currentYear} year-in-review cards.
                  </p>
                </div>
              )
            )}
          </>
        )}
      </main>

      {selected && (
        <DetailModal
          item={selected}
          headers={headers}
          creatorMap={creatorMap}
          onClose={() => setSelected(null)}
          onUpdate={(u) => updateItem(selected, u)}
        />
      )}

      {showAdd && (
        <AddEntryModal
          headers={headers}
          onClose={() => setShowAdd(false)}
          onAdded={async () => {
            setShowAdd(false);
            await loadLibrary();
          }}
        />
      )}
    </div>
  );
}

function PasscodeScreen({ onSave }) {
  const [val, setVal] = useState('');
  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
      <form
        onSubmit={(e) => { e.preventDefault(); onSave(val); }}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 w-full max-w-sm space-y-4"
      >
        <h1 className="text-lg font-semibold">Enter Passcode</h1>
        <input
          type="password"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="APP_PASSCODE"
          className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none"
        />
        <button className="w-full bg-red-600 hover:bg-red-500 py-2 rounded-lg text-sm font-medium">
          Unlock
        </button>
      </form>
    </div>
  );
}

function GoalBar({ label, value, target }) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-neutral-300 font-medium">{label}</span>
        <span className="text-neutral-400">{value} / {target || '?'} ({pct}%)</span>
      </div>
      <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
        <div className="h-full bg-red-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function FilterPills({ options, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`px-3 py-1 rounded-full text-xs border transition ${
            active === o
              ? 'bg-white text-black border-white font-medium'
              : 'border-neutral-800 text-neutral-400 hover:text-white'
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function ShelfRow({ title, items, onSelect, onQuickEp }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {items.map((item) => (
          <div key={item.id} className="w-36 sm:w-40 shrink-0 space-y-1.5">
            <PosterCard item={item} onSelect={onSelect} />
            {onQuickEp && item.kind === 'movies' && item.status === 'Watching' && (
              <button
                onClick={(e) => { e.stopPropagation(); onQuickEp(item); }}
                className="w-full text-xs bg-neutral-800 hover:bg-neutral-700 py-1 rounded-md"
              >
                +1 Ep ({item.currentEp}/{item.totalEps})
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function PosterGrid({ items, onSelect }) {
  if (!items.length) {
    return <div className="text-sm text-neutral-500 py-12 text-center">No entries match this filter.</div>;
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
      {items.map((item) => (
        <PosterCard key={item.id} item={item} onSelect={onSelect} />
      ))}
    </div>
  );
}

function PosterCard({ item, onSelect }) {
  const pct = item.kind === 'books'
    ? (item.totalPages > 0 ? Math.min(100, Math.round((item.currentPage / item.totalPages) * 100)) : 0)
    : (item.totalEps > 0 ? Math.min(100, Math.round((item.currentEp / item.totalEps) * 100)) : 0);

  return (
    <button onClick={() => onSelect(item)} className="text-left group w-full space-y-1.5">
      <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-neutral-900 border border-neutral-800">
        {item.pic ? (
          <img src={item.pic} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-2 text-center text-xs text-neutral-500">
            {item.title}
          </div>
        )}
        {pct > 0 && pct < 100 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/60">
            <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <div className="text-sm font-medium truncate">{item.title}</div>
      <div className="text-xs text-neutral-400 truncate">
        {item.kind === 'books' ? item.format : `${item.type} · ${item.platform}`}
      </div>
    </button>
  );
}

function DetailModal({ item, headers, creatorMap, onClose, onUpdate }) {
  const [blocks, setBlocks] = useState([]);
  const [loadingBlocks, setLoadingBlocks] = useState(true);
  const [pageInput, setPageInput] = useState(item.currentPage ?? 0);
  const [ratingInput, setRatingInput] = useState(item.rating ?? '');

  useEffect(() => {
    setLoadingBlocks(true);
    fetch(`/api/page?id=${item.id}`, { headers })
      .then((r) => r.json())
      .then((d) => setBlocks(d.blocks || []))
      .finally(() => setLoadingBlocks(false));
  }, [item.id]);

  const peopleIds = item.kind === 'books'
    ? (item.authorIds || [])
    : [...(item.directorIds || []), ...(item.writerIds || []), ...(item.castIds || [])];
  const people = [...new Set(peopleIds)].map((id) => creatorMap[id]).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-4">
          {item.pic && (
            <img src={item.pic} alt={item.title} className="w-28 sm:w-36 aspect-[2/3] object-cover rounded-lg shrink-0" />
          )}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <h2 className="text-xl font-bold leading-tight">{item.title}</h2>
              <button onClick={onClose} className="text-neutral-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs text-neutral-400 flex flex-wrap gap-2">
              <span className="bg-neutral-800 px-2 py-0.5 rounded">{item.status}</span>
              {(item.genre || []).slice(0, 3).map((g) => (
                <span key={g} className="bg-neutral-800 px-2 py-0.5 rounded">{g}</span>
              ))}
              {item.imdb && <span className="text-amber-400">TMDB {item.imdb}</span>}
            </div>

            {/* Interactive Controls */}
            <div className="flex flex-wrap gap-2 pt-2">
              {item.kind === 'movies' ? (
                <button
                  onClick={() => onUpdate({ currentEp: (item.currentEp || 0) + 1, status: 'Watching' })}
                  className="bg-neutral-800 hover:bg-neutral-700 text-xs px-3 py-1.5 rounded-lg"
                >
                  +1 Ep ({item.currentEp}/{item.totalEps})
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    className="w-20 bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1 text-xs"
                  />
                  <button
                    onClick={() => onUpdate({ currentPage: Number(pageInput), status: 'Reading' })}
                    className="bg-neutral-800 hover:bg-neutral-700 text-xs px-2.5 py-1.5 rounded-lg"
                  >
                    Save p.
                  </button>
                </div>
              )}
              <button
                onClick={() => onUpdate({
                  status: 'Finished',
                  dateFinished: todayISO(),
                  lastFinished: todayISO(),
                  ...(item.kind === 'movies' ? { currentEp: item.totalEps } : { currentPage: item.totalPages }),
                })}
                className="bg-green-700 hover:bg-green-600 text-xs px-3 py-1.5 rounded-lg flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Done
              </button>
              <button
                onClick={() => onUpdate({ revisitCount: (item.revisitCount || 0) + 1, lastFinished: todayISO() })}
                className="bg-neutral-800 hover:bg-neutral-700 text-xs px-3 py-1.5 rounded-lg flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Revisit ({item.revisitCount || 0})
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs text-neutral-400">My Rating:</span>
              <input
                type="number"
                min="1"
                max="10"
                step="0.5"
                value={ratingInput}
                onChange={(e) => setRatingInput(e.target.value)}
                className="w-16 bg-neutral-800 border border-neutral-700 rounded px-2 py-0.5 text-xs"
              />
              <button
                onClick={() => onUpdate({ rating: Number(ratingInput) })}
                className="text-xs text-red-400 hover:text-red-300"
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {people.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs uppercase tracking-wider text-neutral-500">Creators</h3>
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => (
                <span key={p.id} className="text-xs bg-neutral-800 px-2.5 py-1 rounded-full">{p.name}</span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2 border-t border-neutral-800 pt-4">
          <h3 className="text-xs uppercase tracking-wider text-neutral-500">Review & Kindle Highlights</h3>
          {loadingBlocks ? (
            <div className="text-xs text-neutral-500 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading Notion page...
            </div>
          ) : blocks.length === 0 ? (
            <p className="text-sm text-neutral-500">{item.reviewSnippet || 'No notes or highlights yet.'}</p>
          ) : (
            <div className="space-y-2 text-sm text-neutral-200">
              {blocks.map((b) => (
                <BlockView key={b.id} block={b} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function BlockView({ block }) {
  if (!block.text && !block.children?.length) return null;
  if (block.type.startsWith('heading_')) return <h4 className="font-semibold text-white pt-2">{block.text}</h4>;
  if (block.type === 'quote') return <blockquote className="border-l-2 border-red-500 pl-3 text-neutral-300 italic">{block.text}</blockquote>;
  if (block.type === 'toggle') {
    return (
      <details className="bg-neutral-800/60 rounded-lg p-3" open>
        <summary className="cursor-pointer font-medium text-neutral-200">{block.text}</summary>
        <div className="mt-2 space-y-1.5 pl-2">
          {block.children.map((c) => <BlockView key={c.id} block={c} />)}
        </div>
      </details>
    );
  }
  return <p className="text-neutral-300 leading-relaxed">{block.text}</p>;
}

function AddEntryModal({ headers, onClose, onAdded }) {
  const [kind, setKind] = useState('movie');
  const [platform, setPlatform] = useState('Netflix');
  const [format, setFormat] = useState('Kindle');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [savingId, setSavingId] = useState(null);

  async function doSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const r = await fetch(`/api/search?type=${kind}&q=${encodeURIComponent(query)}`, { headers });
      const data = await r.json();
      setResults(data.results || []);
    } finally {
      setSearching(false);
    }
  }

  async function pick(item) {
    setSavingId(item.id);
    try {
      await fetch('/api/add', {
        method: 'POST',
        headers,
        body: JSON.stringify({ kind, item, platform, format }),
      });
      onAdded();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Add New Entry</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => { setKind('movie'); setResults([]); }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${kind === 'movie' ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-400'}`}
          >
            Movies & Series
          </button>
          <button
            onClick={() => { setKind('book'); setResults([]); }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${kind === 'book' ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-400'}`}
          >
            Books
          </button>
        </div>

        {kind === 'movie' ? (
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm">
            <option>Netflix</option>
            <option>Iyifan</option>
            <option>Cinema</option>
            <option>Other</option>
          </select>
        ) : (
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm">
            <option>Kindle</option>
            <option>Physical</option>
          </select>
        )}

        <form onSubmit={doSearch} className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={kind === 'book' ? 'Search book title...' : 'Search movie, drama, or show...'}
            className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none"
          />
          <button className="bg-red-600 hover:bg-red-500 px-4 rounded-lg text-sm font-medium flex items-center gap-1">
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </form>

        <div className="space-y-2">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => pick(item)}
              disabled={savingId === item.id}
              className="w-full flex items-center gap-3 p-2 rounded-xl bg-neutral-800/60 hover:bg-neutral-800 text-left transition"
            >
              {item.cover ? (
                <img src={item.cover} alt={item.title} className="w-12 h-16 object-cover rounded shrink-0" />
              ) : (
                <div className="w-12 h-16 bg-neutral-700 rounded shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate">{item.title}</div>
                <div className="text-xs text-neutral-400 truncate">
                  {item.subtitle} {item.year ? `· ${item.year}` : ''}
                </div>
              </div>
              {savingId === item.id && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function WrappedDeck({ year, books, movies, creators, slide, setSlide }) {
  const totalPages = books.reduce((s, b) => s + (b.totalPages || 0), 0);
  const totalEps = movies.reduce((s, m) => s + (m.totalEps || 1), 0);
  const topCreator = creators[0];
  const slides = [
    {
      title: `Your ${year} Volume`,
      big: `${books.length} Books · ${movies.length} Titles`,
      sub: `${totalPages.toLocaleString()} pages turned and ${totalEps} episodes/films watched.`,
    },
    {
      title: 'Top Creator by Affinity',
      big: topCreator ? topCreator.name : 'Keep Logging!',
      sub: topCreator ? `Affinity Score: ${topCreator.affinityScore} across ${topCreator.totalWorks} completed works.` : 'Rate more items to unlock.',
    },
    {
      title: 'Source Breakdown',
      big: `${books.filter((b) => b.format === 'Kindle').length} Kindle / ${books.filter((b) => b.format === 'Physical').length} Physical`,
      sub: `Netflix: ${movies.filter((m) => m.platform === 'Netflix').length} · Iyifan: ${movies.filter((m) => m.platform === 'Iyifan').length} · Cinema: ${movies.filter((m) => m.platform === 'Cinema').length}`,
    },
  ];
  const cur = slides[slide];
  return (
    <div className="max-w-lg mx-auto bg-gradient-to-br from-red-950 via-neutral-900 to-neutral-950 border border-neutral-800 rounded-3xl p-8 text-center space-y-6">
      <div className="text-xs uppercase tracking-widest text-red-400">{cur.title}</div>
      <div className="text-3xl font-bold">{cur.big}</div>
      <p className="text-sm text-neutral-300">{cur.sub}</p>
      <div className="flex justify-center items-center gap-4 pt-4">
        <button
          onClick={() => setSlide((s) => Math.max(0, s - 1))}
          className="p-2 rounded-full bg-neutral-800 hover:bg-neutral-700"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs text-neutral-400">{slide + 1} / {slides.length}</span>
        <button
          onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
          className="p-2 rounded-full bg-neutral-800 hover:bg-neutral-700"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
