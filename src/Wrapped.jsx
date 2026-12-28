import { ArrowLeft, Lock, Sparkles, Star } from 'lucide-react';

const topRated = (items) =>
  items.filter((i) => i.rating != null).sort((a, b) => b.rating - a.rating).slice(0, 5);

const topGenres = (items) => {
  const n = {};
  items.forEach((i) => (i.genre || []).forEach((g) => (n[g] = (n[g] || 0) + 1)));
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
};

export function WrappedCard({ year, unlocked, onOpen }) {
  return (
    <button onClick={onOpen} disabled={!unlocked} className="w-full sm:max-w-sm flex items-center gap-3 text-left rounded-2xl p-4 bg-gradient-to-br from-rose-600 to-indigo-700 disabled:opacity-50 cursor-pointer disabled:cursor-default">
      {unlocked ? <Sparkles className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
      <span>
        <span className="display block text-lg font-bold">Your {year} Wrapped</span>
        <span className="text-sm text-white/80">{unlocked ? 'See your year in books and films' : 'Opens 15 December'}</span>
      </span>
    </button>
  );
}

function Section({ count, noun, items, onSelect }) {
  const best = topRated(items);
  const genres = topGenres(items);
  return (
    <section className="space-y-4">
      <p className="display text-2xl"><span className="block text-7xl font-extrabold text-rose-400">{count}</span>{noun}</p>
      {genres.length > 0 && <p className="text-zinc-300">You prefer <strong className="text-white">{genres.join(', ')}</strong>.</p>}
      <h3 className="display text-lg font-bold">Your top 5</h3>
      {best.length === 0 && <p className="text-sm text-zinc-400">Rate the ones you finished to fill this list.</p>}
      <ol className="space-y-2">
        {best.map((i, n) => (
          <li key={i.id}>
            <button onClick={() => onSelect(i)} className="w-full flex items-center gap-3 text-left p-2 rounded-xl bg-white/5 hover:bg-white/10 cursor-pointer">
              <span className="display w-6 text-center text-xl font-bold text-zinc-500">{n + 1}</span>
              {i.pic && <img src={i.pic} alt="" className="w-10 h-14 object-cover rounded-md" />}
              <span className="flex-1 min-w-0 truncate font-medium">{i.title}</span>
              <span className="flex items-center gap-1 text-amber-300 text-sm"><Star className="w-3.5 h-3.5 fill-amber-300" />{i.rating}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function WrappedPage({ year, books, movies, onBack, onSelect }) {
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white cursor-pointer"><ArrowLeft className="w-4 h-4" />Back to home</button>
      <h1 className="display text-4xl sm:text-6xl font-extrabold">Your {year} Wrapped</h1>
      <div className="grid md:grid-cols-2 gap-10">
        <Section count={books.length} noun={books.length === 1 ? 'book read this year' : 'books read this year'} items={books} onSelect={onSelect} />
        <Section count={movies.length} noun={movies.length === 1 ? 'film or series watched' : 'films and series watched'} items={movies} onSelect={onSelect} />
      </div>
    </div>
  );
}
