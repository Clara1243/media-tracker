import { useEffect, useMemo, useState } from 'react';
import {
  Home, Film, BookOpen, Users, Sparkles, Plus, X, Search,
  Check, RotateCcw, ChevronLeft, ChevronRight, Lock, Loader2,
  MoreHorizontal, SlidersHorizontal, Star
} from 'lucide-react';

const todayISO = () => new Date().toISOString().slice(0, 10);
const FEATURED_GENRES = ['Horror', 'Adventure', 'Romance', 'Fantasy'];

const NAV_ITEMS = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'movies', label: 'Movies', Icon: Film },
  { id: 'books', label: 'Books', Icon: BookOpen },
  { id: 'creators', label: 'Creators', Icon: Users },
  { id: 'wrapped', label: 'Wrapped', Icon: Sparkles },
];

export default function App() {
  const [tab, setTab] = useState('home');
  const [data, setData] = useState({ movies: [], books: [], creators: [], goals: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passcode, setPasscode] = useState(() => localStorage.getItem('mt_passcode') || '');
  const [needPasscode, setNeedPasscode] = useState(false);

  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [genreFilter, setGenreFilter] = useState('All');
  const [showGenreModal, setShowGenreModal] = useState(false);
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

  // All genres currently present in Movies & Series (with counts)
  const allGenresWithCounts = useMemo(() => {
    const counts = new Map();
    for (const m of data.movies) {
      for (const g of m.genre || []) {
        const clean = String(g).trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.movies]);

  const currentYear = String(new Date().getFullYear());
  const currentGoal = data.goals.find((g) => g.year.includes(currentYear));
  const finishedBooks = data.books.filter((b) => b.status === 'Finished');
  const finishedMovies = data.movies.filter((m) => m.status === 'Finished');

  const watching = data.movies.filter((m) => m.status === 'Watching');
  const reading = data.books.filter((b) => b.status === 'Reading');

  const filteredMovies = useMemo(() => {
    if (genreFilter === 'All') return data.movies;
    const target = genreFilter.toLowerCase();
    return data.movies.filter((m) =>
      (m.genre || []).some((g) => String(g).toLowerCase() === target)
    );
  }, [data.movies, genreFilter]);

  const filteredBooks = data.books.filter(
    (b) => bookFilter === 'All' || b.format === bookFilter || b.status === bookFilter
  );

  const filteredCreators = data.creators
    .filter((c) => creatorRole === 'All' || c.roles.includes(creatorRole))
    .sort((a, b) => (b.affinityScore || 0) - (a.affinityScore || 0));

  const isCustomGenreActive =
    genreFilter !== 'All' &&
    !FEATURED_GENRES.some((g) => g.toLowerCase() === genreFilter.toLowerCase());

  if (needPasscode) {
    return (
      <PasscodeScreen
        onSave={(code) => {
          localStorage.setItem('mt_passcode', code);
          setPasscode(code);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 relative overflow-x-hidden">
      {/* Subtle Ambient Background Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-40 -left-32 w-[28rem] h-[28rem] rounded-full bg-rose-600/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-40 w-[26rem] h-[26rem] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      {/* Responsive Top Navbar (Desktop full nav with hover effects, Mobile compact bar) */}
      <header className="sticky top-0 z-30 pt-safe bg-zinc-950/75 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <button
            onClick={() => setTab('home')}
            className="flex items-center gap-2.5 group focus:outline-none"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-rose-700 flex items-center justify-center shadow-lg shadow-rose-900/40 group-hover:scale-105 transition-transform duration-200">
              <Film className="w-4 h-4 text-white" />
            </span>
            <span className="font-bold tracking-tight text-lg bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
              MediaHub
            </span>
          </button>

          {/* Desktop Center Navigation with Modern Hover Effects */}
          <nav className="hidden md:flex items-center gap-1 bg-white/[0.04] border border-white/10 p-1 rounded-full">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`nav-pill group px-4 py-2 rounded-full flex items-center gap-2 text-sm transition-all duration-200 cursor-pointer ${
                    active
                      ? 'nav-pill-active bg-white text-zinc-950 font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.08] hover:-translate-y-[1px]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 transition-transform duration-200 ${
                      active ? 'scale-105' : 'group-hover:scale-110 group-hover:text-rose-400'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* + Entry CTA */}
          <button
            onClick={() => setShowAdd(true)}
            className="shrink-0 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-pink-500 active:scale-95 text-white text-sm font-semibold px-4 py-2 rounded-full flex items-center gap-1.5 shadow-lg shadow-rose-950/50 transition-all duration-200 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Entry</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-28 md:pb-14 space-y-8">
        {error && (
          <div className="bg-rose-950/60 border border-rose-800/80 text-rose-200 px-4 py-3 rounded-2xl text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-28 text-zinc-400 gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
            <span className="text-sm">Syncing your library from Notion...</span>
          </div>
        ) : (
          <>
            {tab === 'home' && (
              <div className="space-y-9">
                {currentGoal && (
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <GoalBar
                      label={`${currentYear} Reading Goal`}
                      value={finishedBooks.length}
                      target={currentGoal.booksTarget}
                      accent="from-indigo-500 to-violet-500"
                    />
                    <GoalBar
                      label={`${currentYear} Watching Goal`}
                      value={finishedMovies.length}
                      target={currentGoal.moviesTarget + currentGoal.dramasTarget}
                      accent="from-rose-500 to-orange-400"
                    />
                  </section>
                )}

                <ShelfRow
                  title="Continue Watching"
                  items={watching.length ? watching : data.movies.slice(0, 10)}
                  onSelect={setSelected}
                  onQuickEp={(item) =>
                    updateItem(item, { currentEp: (item.currentEp || 0) + 1 })
                  }
                />
                <ShelfRow
                  title="Currently Reading"
                  items={reading.length ? reading : data.books.slice(0, 10)}
                  onSelect={setSelected}
                />
              </div>
            )}

            {tab === 'movies' && (
              <section className="space-y-5">
                {/* Clean Genre-Only Filter Bar */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 max-w-full">
                    <GenrePill
                      label="All"
                      active={genreFilter === 'All'}
                      onClick={() => setGenreFilter('All')}
                    />
                    {FEATURED_GENRES.map((g) => (
                      <GenrePill
                        key={g}
                        label={g}
                        active={genreFilter.toLowerCase() === g.toLowerCase()}
                        onClick={() => setGenreFilter(g)}
                      />
                    ))}
                    {isCustomGenreActive && (
                      <button
                        onClick={() => setGenreFilter('All')}
                        className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium bg-white text-zinc-950 flex items-center gap-1.5 shadow-sm transition hover:bg-zinc-200 cursor-pointer"
                        title="Clear genre filter"
                      >
                        <span>{genreFilter}</span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => setShowGenreModal(true)}
                      className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border border-white/15 bg-white/[0.04] hover:bg-white/[0.12] hover:border-white/30 text-zinc-200 flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4 text-rose-400" />
                      <span>More</span>
                    </button>
                  </div>
                  <span className="text-xs text-zinc-500 hidden sm:inline">
                    {filteredMovies.length} title{filteredMovies.length === 1 ? '' : 's'}
                  </span>
                </div>

                <PosterGrid items={filteredMovies} onSelect={setSelected} />
              </section>
            )}

            {tab === 'books' && (
              <section className="space-y-5">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {['All', 'Kindle', 'Physical', 'Reading', 'To Read', 'Finished', 'DNF'].map((o) => (
                    <GenrePill
                      key={o}
                      label={o}
                      active={bookFilter === o}
                      onClick={() => setBookFilter(o)}
                    />
                  ))}
                </div>
                <PosterGrid items={filteredBooks} onSelect={setSelected} />
              </section>
            )}

            {tab === 'creators' && (
              <section className="space-y-5">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {['All', 'Actor', 'Director', 'Writer', 'Author'].map((o) => (
                    <GenrePill
                      key={o}
                      label={o}
                      active={creatorRole === o}
                      onClick={() => setCreatorRole(o)}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {filteredCreators.map((c) => (
                    <div
                      key={c.id}
                      className="group bg-zinc-900/70 backdrop-blur border border-white/10 hover:border-white/25 rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-1"
                    >
                      <div className="aspect-[3/4] bg-zinc-800 overflow-hidden">
                        {c.photo ? (
                          <img
                            src={c.photo}
                            alt={c.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-600 text-3xl font-bold">
                            {c.name.slice(0, 1)}
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="font-semibold text-sm truncate">{c.name}</div>
                        <div className="text-xs text-zinc-400 truncate mt-0.5">
                          {c.roles.join(', ') || 'Creator'}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-amber-400 font-semibold flex items-center gap-1">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {c.affinityScore || '—'}
                          </span>
                          <span className="text-zinc-500">{c.totalWorks} works</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === 'wrapped' &&
              (wrappedUnlocked ? (
                <WrappedDeck
                  year={currentYear}
                  books={finishedBooks}
                  movies={finishedMovies}
                  creators={filteredCreators}
                  slide={wrappedSlide}
                  setSlide={setWrappedSlide}
                />
              ) : (
                <div className="bg-zinc-900/70 border border-white/10 rounded-3xl p-12 text-center space-y-3 max-w-lg mx-auto">
                  <Lock className="w-10 h-10 mx-auto text-zinc-500" />
                  <h2 className="text-xl font-semibold">Annual Wrapped Unlocks Dec 15</h2>
                  <p className="text-sm text-zinc-400">
                    Come back in mid-December to view your {currentYear} year-in-review cards.
                  </p>
                </div>
              ))}
          </>
        )}
      </main>

      {/* Flutter-Style Floating Bottom Navigation Bar (Mobile / Android only) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe px-3 pt-2 bg-zinc-950/85 backdrop-blur-xl border-t border-white/10">
        <div className="flex items-center justify-around max-w-md mx-auto">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex flex-col items-center justify-center gap-1 min-w-[56px] py-1.5 px-2 rounded-2xl transition-all duration-200 ${
                  active ? 'text-white' : 'text-zinc-500 active:scale-95'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full transition-all duration-200 ${
                    active ? 'bg-rose-500/20 text-rose-400' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* All Genres Modal / Mobile Bottom Sheet */}
      {showGenreModal && (
        <GenrePickerModal
          genres={allGenresWithCounts}
          selected={genreFilter}
          onClose={() => setShowGenreModal(false)}
          onApply={(g) => {
            setGenreFilter(g);
            setShowGenreModal(false);
          }}
        />
      )}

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

function GenrePill({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm border transition-all duration-200 cursor-pointer ${
        active
          ? 'bg-white text-zinc-950 border-white font-semibold shadow-sm scale-[1.02]'
          : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white hover:bg-white/[0.1] hover:border-white/25'
      }`}
    >
      {label}
    </button>
  );
}

function GenrePickerModal({ genres, selected, onClose, onApply }) {
  const [draft, setDraft] = useState(selected);
  const [search, setSearch] = useState('');

  const visible = genres.filter((g) =>
    g.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-white/10 rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle for mobile */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-rose-400" />
            <h2 className="text-base font-semibold">Filter by Genre</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a genre..."
              className="w-full bg-zinc-800/80 border border-white/10 focus:border-rose-500/60 rounded-xl pl-9 pr-3 py-2.5 text-sm outline-none transition"
            />
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setDraft('All')}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-sm border transition cursor-pointer ${
                draft === 'All'
                  ? 'bg-white text-zinc-950 border-white font-semibold'
                  : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
              }`}
            >
              All Genres
            </button>
            {visible.map(({ name, count }) => {
              const active = draft.toLowerCase() === name.toLowerCase();
              return (
                <button
                  key={name}
                  onClick={() => setDraft(name)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-sm border flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-rose-600 text-white border-rose-500 font-semibold shadow-sm'
                      : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <span>{name}</span>
                  <span className={`text-xs ${active ? 'text-rose-100' : 'text-zinc-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
            {visible.length === 0 && (
              <p className="text-sm text-zinc-500 py-4 w-full text-center">
                No matching genres found.
              </p>
            )}
          </div>
        </div>

        <div className="p-4 pb-safe border-t border-white/10 bg-zinc-950/60 flex gap-3">
          <button
            onClick={() => onApply('All')}
            className="flex-1 min-h-[44px] rounded-xl text-sm font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 transition cursor-pointer"
          >
            Reset
          </button>
          <button
            onClick={() => onApply(draft)}
            className="flex-[2] min-h-[44px] rounded-xl text-sm font-semibold bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-pink-500 text-white shadow-lg shadow-rose-950/50 transition cursor-pointer"
          >
            Apply Filter
          </button>
        </div>
      </div>
    </div>
  );
}

function PasscodeScreen({ onSave }) {
  const [val, setVal] = useState('');
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(val);
        }}
        className="bg-zinc-900/90 backdrop-blur border border-white/10 rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl"
      >
        <h1 className="text-lg font-semibold">Enter Passcode</h1>
        <input
          type="password"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="APP_PASSCODE"
          className="w-full bg-zinc-800 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-rose-500/60"
        />
        <button className="w-full min-h-[44px] bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-pink-500 py-2 rounded-xl text-sm font-semibold transition cursor-pointer">
          Unlock
        </button>
      </form>
    </div>
  );
}

function GoalBar({ label, value, target, accent = 'from-rose-500 to-orange-400' }) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div className="bg-zinc-900/70 backdrop-blur border border-white/10 rounded-2xl p-4 sm:p-5 space-y-2.5">
      <div className="flex justify-between items-baseline text-sm">
        <span className="text-zinc-200 font-semibold">{label}</span>
        <span className="text-zinc-400 text-xs sm:text-sm">
          {value} / {target || '?'} <span className="text-white font-medium">({pct}%)</span>
        </span>
      </div>
      <div className="h-2.5 bg-zinc-800 rounded-full overflow-hidden">
        <div
          className={`h-full bg-gradient-to-r ${accent} rounded-full transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function ShelfRow({ title, items, onSelect, onQuickEp }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3.5">
      <h2 className="text-lg sm:text-xl font-semibold tracking-tight">{title}</h2>
      <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2 snap-x">
        {items.map((item) => (
          <div key={item.id} className="w-36 sm:w-44 shrink-0 snap-start space-y-2">
            <PosterCard item={item} onSelect={onSelect} />
            {onQuickEp && item.kind === 'movies' && item.status === 'Watching' && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickEp(item);
                }}
                className="w-full min-h-[34px] text-xs font-medium bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 rounded-xl transition cursor-pointer"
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
    return (
      <div className="text-sm text-zinc-500 py-16 text-center bg-zinc-900/40 border border-white/5 rounded-2xl">
        No entries match this filter.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5">
      {items.map((item) => (
        <PosterCard key={item.id} item={item} onSelect={onSelect} />
      ))}
    </div>
  );
}

function PosterCard({ item, onSelect }) {
  const pct =
    item.kind === 'books'
      ? item.totalPages > 0
        ? Math.min(100, Math.round((item.currentPage / item.totalPages) * 100))
        : 0
      : item.totalEps > 0
      ? Math.min(100, Math.round((item.currentEp / item.totalEps) * 100))
      : 0;

  return (
    <button
      onClick={() => onSelect(item)}
      className="text-left group w-full space-y-2 focus:outline-none cursor-pointer"
    >
      <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 group-hover:border-white/30 shadow-lg shadow-black/40 transition-all duration-300 group-hover:-translate-y-1">
        {item.pic ? (
          <img
            src={item.pic}
            alt={item.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-3 text-center text-xs text-zinc-500">
            {item.title}
          </div>
        )}
        {item.imdb && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-black/70 backdrop-blur text-amber-300 flex items-center gap-0.5">
            <Star className="w-2.5 h-2.5 fill-amber-300" />
            {item.imdb}
          </span>
        )}
        {pct > 0 && pct < 100 && (
          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-black/65">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-pink-400"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>
      <div className="px-0.5">
        <div className="text-sm font-semibold truncate group-hover:text-rose-300 transition">
          {item.title}
        </div>
        <div className="text-xs text-zinc-400 truncate">
          {item.kind === 'books'
            ? item.format
            : (item.genre || []).slice(0, 2).join(' · ') || item.type}
        </div>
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

  const peopleIds =
    item.kind === 'books'
      ? item.authorIds || []
      : [...(item.directorIds || []), ...(item.writerIds || []), ...(item.castIds || [])];
  const people = [...new Set(peopleIds)].map((id) => creatorMap[id]).filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-white/10 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 pb-safe space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-1">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        <div className="flex gap-4">
          {item.pic && (
            <img
              src={item.pic}
              alt={item.title}
              className="w-24 sm:w-36 aspect-[2/3] object-cover rounded-2xl shrink-0 border border-white/10"
            />
          )}
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex justify-between items-start gap-2">
              <h2 className="text-lg sm:text-xl font-bold leading-tight">{item.title}</h2>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-zinc-300 flex flex-wrap gap-1.5">
              <span className="bg-white/10 px-2.5 py-0.5 rounded-full">{item.status}</span>
              {(item.genre || []).slice(0, 3).map((g) => (
                <span key={g} className="bg-white/[0.06] border border-white/10 px-2.5 py-0.5 rounded-full">
                  {g}
                </span>
              ))}
              {item.imdb && (
                <span className="text-amber-400 px-1 py-0.5 font-medium">TMDB {item.imdb}</span>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {item.kind === 'movies' ? (
                <button
                  onClick={() =>
                    onUpdate({ currentEp: (item.currentEp || 0) + 1, status: 'Watching' })
                  }
                  className="min-h-[36px] bg-white/10 hover:bg-white/20 text-xs font-medium px-3 py-1.5 rounded-xl transition cursor-pointer"
                >
                  +1 Ep ({item.currentEp}/{item.totalEps})
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    className="w-20 min-h-[36px] bg-zinc-800 border border-white/10 rounded-xl px-2.5 py-1 text-xs"
                  />
                  <button
                    onClick={() =>
                      onUpdate({ currentPage: Number(pageInput), status: 'Reading' })
                    }
                    className="min-h-[36px] bg-white/10 hover:bg-white/20 text-xs font-medium px-3 py-1.5 rounded-xl transition cursor-pointer"
                  >
                    Save p.
                  </button>
                </div>
              )}
              <button
                onClick={() =>
                  onUpdate({
                    status: 'Finished',
                    dateFinished: todayISO(),
                    lastFinished: todayISO(),
                    ...(item.kind === 'movies'
                      ? { currentEp: item.totalEps }
                      : { currentPage: item.totalPages }),
                  })
                }
                className="min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Done
              </button>
              <button
                onClick={() =>
                  onUpdate({
                    revisitCount: (item.revisitCount || 0) + 1,
                    lastFinished: todayISO(),
                  })
                }
                className="min-h-[36px] bg-white/10 hover:bg-white/20 text-xs font-medium px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Revisit ({item.revisitCount || 0})
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs text-zinc-400">My Rating:</span>
              <input
                type="number"
                min="1"
                max="10"
                step="0.5"
                value={ratingInput}
                onChange={(e) => setRatingInput(e.target.value)}
                className="w-16 bg-zinc-800 border border-white/10 rounded-lg px-2 py-1 text-xs"
              />
              <button
                onClick={() => onUpdate({ rating: Number(ratingInput) })}
                className="text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {people.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
              Creators
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => (
                <span
                  key={p.id}
                  className="text-xs bg-white/[0.06] border border-white/10 px-2.5 py-1 rounded-full"
                >
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 border-t border-white/10 pt-4">
          <h3 className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
            Review & Kindle Highlights
          </h3>
          {loadingBlocks ? (
            <div className="text-xs text-zinc-500 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading Notion page...
            </div>
          ) : blocks.length === 0 ? (
            <p className="text-sm text-zinc-400">
              {item.reviewSnippet || 'No notes or highlights yet.'}
            </p>
          ) : (
            <div className="space-y-2 text-sm text-zinc-200">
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
  if (block.type.startsWith('heading_'))
    return <h4 className="font-semibold text-white pt-2">{block.text}</h4>;
  if (block.type === 'quote')
    return (
      <blockquote className="border-l-2 border-rose-500 pl-3 text-zinc-300 italic">
        {block.text}
      </blockquote>
    );
  if (block.type === 'toggle') {
    return (
      <details className="bg-white/[0.04] border border-white/10 rounded-xl p-3" open>
        <summary className="cursor-pointer font-medium text-zinc-200">{block.text}</summary>
        <div className="mt-2 space-y-1.5 pl-2">
          {block.children.map((c) => (
            <BlockView key={c.id} block={c} />
          ))}
        </div>
      </details>
    );
  }
  return <p className="text-zinc-300 leading-relaxed">{block.text}</p>;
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
      const r = await fetch(`/api/search?type=${kind}&q=${encodeURIComponent(query)}`, {
        headers,
      });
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
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-white/10 rounded-t-3xl sm:rounded-3xl max-w-xl w-full max-h-[88vh] overflow-y-auto p-5 pb-safe space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-1">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        <div className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Add New Entry</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-white/[0.04] p-1 rounded-2xl border border-white/10">
          <button
            onClick={() => {
              setKind('movie');
              setResults([]);
            }}
            className={`min-h-[40px] rounded-xl text-sm font-medium transition cursor-pointer ${
              kind === 'movie' ? 'bg-white text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Movies & Series
          </button>
          <button
            onClick={() => {
              setKind('book');
              setResults([]);
            }}
            className={`min-h-[40px] rounded-xl text-sm font-medium transition cursor-pointer ${
              kind === 'book' ? 'bg-white text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Books
          </button>
        </div>

        {kind === 'movie' ? (
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="w-full min-h-[42px] bg-zinc-800 border border-white/10 rounded-xl px-3 py-2 text-sm outline-none"
          >
            <option>Netflix</option>
            <option>Iyifan</option>
            <option>Cinema</option>
            <option>Other</option>
          </select>
        ) : (
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full min-h-[42px] bg-zinc-800 border border-white/10 rounded-xl px-3 py-2 text-sm outline-none"
          >
            <option>Kindle</option>
            <option>Physical</option>
          </select>
        )}

        <form onSubmit={doSearch} className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              kind === 'book' ? 'Search book title...' : 'Search movie, drama, or show...'
            }
            className="flex-1 min-h-[44px] bg-zinc-800 border border-white/10 focus:border-rose-500/60 rounded-xl px-3.5 py-2 text-sm outline-none transition"
          />
          <button className="min-w-[48px] min-h-[44px] bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-pink-500 px-4 rounded-xl text-sm font-medium flex items-center justify-center transition cursor-pointer">
            {searching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
          </button>
        </form>

        <div className="space-y-2">
          {results.map((item) => (
            <button
              key={item.id}
              onClick={() => pick(item)}
              disabled={savingId === item.id}
              className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/5 hover:border-white/15 text-left transition cursor-pointer"
            >
              {item.cover ? (
                <img
                  src={item.cover}
                  alt={item.title}
                  className="w-12 h-16 object-cover rounded-lg shrink-0"
                />
              ) : (
                <div className="w-12 h-16 bg-zinc-800 rounded-lg shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{item.title}</div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {item.subtitle} {item.year ? `· ${item.year}` : ''}
                </div>
              </div>
              {savingId === item.id && <Loader2 className="w-4 h-4 animate-spin mr-2 text-rose-400" />}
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
      sub: topCreator
        ? `Affinity Score: ${topCreator.affinityScore} across ${topCreator.totalWorks} completed works.`
        : 'Rate more items to unlock.',
    },
    {
      title: 'Source Breakdown',
      big: `${books.filter((b) => b.format === 'Kindle').length} Kindle / ${books.filter((b) => b.format === 'Physical').length} Physical`,
      sub: `Netflix: ${movies.filter((m) => m.platform === 'Netflix').length} · Iyifan: ${movies.filter((m) => m.platform === 'Iyifan').length} · Cinema: ${movies.filter((m) => m.platform === 'Cinema').length}`,
    },
  ];
  const cur = slides[slide];
  return (
    <div className="max-w-lg mx-auto bg-gradient-to-br from-rose-950/90 via-zinc-900 to-zinc-950 border border-white/15 rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-2xl">
      <div className="text-xs uppercase tracking-[0.2em] text-rose-400 font-semibold">
        {cur.title}
      </div>
      <div className="text-2xl sm:text-3xl font-bold leading-tight">{cur.big}</div>
      <p className="text-sm text-zinc-300 leading-relaxed">{cur.sub}</p>
      <div className="flex justify-center items-center gap-4 pt-4">
        <button
          onClick={() => setSlide((s) => Math.max(0, s - 1))}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs text-zinc-400">
          {slide + 1} / {slides.length}
        </span>
        <button
          onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
