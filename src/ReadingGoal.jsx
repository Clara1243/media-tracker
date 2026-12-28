import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Loader2, Pencil, PartyPopper, Target, Trophy, X } from 'lucide-react';

const CONFETTI_COLORS = ['#f43f5e', '#fbbf24', '#818cf8', '#fafafa'];

export function ReadingGoalCard({ year, value, target, headers, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(target || 12));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [celebrating, setCelebrating] = useState(false);

  const hasGoal = target > 0;
  const achieved = hasGoal && value >= target;
  const pct = hasGoal ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const celebratedKey = `mt_goal_celebrated_${year}_${target}`;

  useEffect(() => {
    if (achieved && !localStorage.getItem(celebratedKey)) {
      localStorage.setItem(celebratedKey, '1');
      setCelebrating(true);
    }
  }, [achieved, celebratedKey]);

  function startEditing() {
    setDraft(String(target || 12));
    setError('');
    setEditing(true);
  }

  async function save(e) {
    e.preventDefault();
    const next = Number(draft);
    if (!Number.isInteger(next) || next < 1 || next > 1000) {
      setError('Enter a whole number between 1 and 1000');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const r = await fetch('/api/goal', {
        method: 'POST',
        headers,
        body: JSON.stringify({ booksTarget: next }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Failed to save goal');
      setEditing(false);
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div
        className={`bg-zinc-900/70 backdrop-blur border rounded-2xl p-4 sm:p-5 flex flex-col gap-3 transition-colors duration-500 ${
          achieved ? 'border-amber-400/40' : 'border-white/10'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {achieved ? (
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Target className="w-4 h-4 text-indigo-400 shrink-0" />
            )}
            <h2 className="text-sm font-semibold text-zinc-200 truncate">{year} Reading Goal</h2>
          </div>
          {!editing && (
            <button
              onClick={startEditing}
              className="shrink-0 flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white px-2.5 py-1.5 rounded-full hover:bg-white/10 transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{hasGoal ? 'Edit' : 'Set goal'}</span>
            </button>
          )}
        </div>

        {editing ? (
          <form onSubmit={save} className="flex flex-col gap-2">
            <label htmlFor="books-target" className="text-xs text-zinc-400">
              How many books do you want to read in {year}?
            </label>
            <div className="flex items-center gap-2">
              <input
                id="books-target"
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                step={1}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-24 bg-zinc-800 border border-white/10 focus:border-indigo-400 focus:outline-none rounded-xl px-3 py-2 text-sm"
              />
              <span className="text-sm text-zinc-400">books</span>
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                  className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="sr-only">Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white text-sm font-semibold px-3.5 py-2 rounded-full transition cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Save</span>
                </button>
              </div>
            </div>
            {error && <p className="text-xs text-rose-400">{error}</p>}
          </form>
        ) : hasGoal ? (
          <>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-zinc-400">
                <span className="text-white font-semibold">{value}</span> of {target} books
              </span>
              <span className="text-white font-medium">{pct}%</span>
            </div>
            <div className="h-2.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 bg-gradient-to-r ${
                  achieved ? 'from-amber-400 to-rose-500' : 'from-indigo-500 to-violet-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {achieved ? (
              <button
                onClick={() => setCelebrating(true)}
                className="self-start flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 transition cursor-pointer"
              >
                <PartyPopper className="w-3.5 h-3.5" />
                <span>Goal achieved! Celebrate again</span>
              </button>
            ) : (
              <p className="text-xs text-zinc-500">
                {target - value} more to go
              </p>
            )}
          </>
        ) : (
          <button
            onClick={startEditing}
            className="flex items-center gap-3 text-left rounded-xl border border-dashed border-white/15 hover:border-indigo-400/60 hover:bg-white/[0.03] p-3 transition cursor-pointer"
          >
            <BookOpen className="w-5 h-5 text-indigo-400 shrink-0" />
            <span className="text-sm text-zinc-300 leading-relaxed">
              You&apos;ve finished {value} book{value === 1 ? '' : 's'}. Set a goal to track your {year} progress.
            </span>
          </button>
        )}
      </div>

      {celebrating && (
        <GoalCelebration year={year} count={value} onClose={() => setCelebrating(false)} />
      )}
    </>
  );
}

function GoalCelebration({ year, count, onClose }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => {
        const angle = (i / 48) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 140 + Math.random() * 180;
        return {
          id: i,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 60,
          rotate: Math.round(Math.random() * 720 - 360),
          delay: Math.random() * 120,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          round: i % 3 === 0,
        };
      }),
    []
  );

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-celebration-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-sm goal-fade-in"
      onClick={onClose}
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
        {pieces.map((p) => (
          <span
            key={p.id}
            className={`confetti-piece ${p.round ? 'rounded-full' : 'rounded-sm'}`}
            style={{
              '--x': `${p.x}px`,
              '--y': `${p.y}px`,
              '--r': `${p.rotate}deg`,
              backgroundColor: p.color,
              animationDelay: `${p.delay}ms`,
            }}
          />
        ))}
      </div>

      <div
        className="goal-pop relative bg-zinc-900 border border-amber-400/40 rounded-3xl px-8 py-9 max-w-sm w-full text-center flex flex-col items-center gap-3 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="goal-trophy w-16 h-16 rounded-full bg-amber-400/15 flex items-center justify-center">
          <Trophy className="w-8 h-8 text-amber-400" />
        </span>
        <h2 id="goal-celebration-title" className="text-2xl font-bold tracking-tight text-balance">
          Goal achieved!
        </h2>
        <p className="text-sm text-zinc-400 leading-relaxed text-pretty">
          You&apos;ve read {count} book{count === 1 ? '' : 's'} in {year}. That&apos;s your reading goal
          crushed. Congratulations!
        </p>
        <button
          onClick={onClose}
          autoFocus
          className="mt-2 bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-semibold px-5 py-2.5 rounded-full transition cursor-pointer"
        >
          Keep reading
        </button>
      </div>
    </div>
  );
}
