import { useState } from 'react';
import { Loader2 } from 'lucide-react';

const STATUSES = {
  movies: ['Watchlist', 'Watching', 'Finished', 'Dropped'],
  books: ['To Read', 'Reading', 'Finished', 'DNF'],
};
const field = 'w-full min-h-[42px] bg-zinc-800 border border-white/10 rounded-xl px-3 text-sm outline-none focus:border-rose-500/60';

// One form for both "add" (progress starts empty) and "edit" (filled in).
export default function EntryForm({ kind, initial, submitLabel, onSubmit, onCancel }) {
  const books = kind === 'books';
  const [v, setV] = useState(() => ({
    ...initial,
    genre: (initial.genre || []).join(', '),
    status: initial.status || '',
    current: initial.current ?? '',
    total: initial.total || '',
    rating: initial.rating ?? '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const input = (key, label, props = {}) => (
    <label className="block space-y-1 text-xs text-zinc-400">
      {label}
      <input className={`${field} text-zinc-100`} value={v[key] ?? ''} onChange={(e) => setV({ ...v, [key]: e.target.value })} {...props} />
    </label>
  );
  const select = (key, label, options, props = {}) => (
    <label className="block space-y-1 text-xs text-zinc-400">
      {label}
      <select className={`${field} text-zinc-100`} value={v[key] || ''} onChange={(e) => setV({ ...v, [key]: e.target.value })} {...props}>
        <option value="" disabled>Choose…</option>
        {[...new Set([...options, v[key]].filter(Boolean))].map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit({ ...v, genre: v.genre.split(',').map((g) => g.trim()).filter(Boolean) });
    } catch (err) {
      setError(`Couldn’t save: ${err.message}`);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {input('title', 'Title', { required: true })}
      {input('genre', 'Genres, separated by commas')}
      <div className="grid grid-cols-2 gap-3">
        {books
          ? select('format', 'Format', ['Kindle', 'Physical'])
          : select('platform', 'Platform', ['Netflix', 'Iyifan', 'Cinema', 'Other'])}
        {!books && select('type', 'Type', ['Movie', 'Drama', 'Show', 'Musical'])}
        {input('total', books ? 'Total pages' : 'Total episodes', { type: 'number', min: 0 })}
      </div>
      <fieldset className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
        <legend className="text-sm font-semibold pr-2">Your progress</legend>
        {select('status', 'Status', STATUSES[kind], { required: true })}
        {input('current', books ? 'Current page' : 'Current episode', { type: 'number', min: 0 })}
        {input('rating', 'Your rating (1–10)', { type: 'number', min: 1, max: 10, step: 1 })}
      </fieldset>
      {!initial.isNew && input('reviewSnippet', 'Short review')}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-sm cursor-pointer">Cancel</button>
        <button disabled={saving} className="flex-[2] min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{submitLabel}
        </button>
      </div>
    </form>
  );
}
