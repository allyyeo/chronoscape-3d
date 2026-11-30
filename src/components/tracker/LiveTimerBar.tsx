import React, { useEffect, useState } from 'react';
import { Flame, Pause, Play, Square, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveTimerBar: React.FC = () => {
  const { activeTimer, domains, startTimer, togglePauseTimer, stopAndSaveTimer, discardTimer } = useApp();
  const [now, setNow] = useState(Date.now());
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDomainId, setQuickDomainId] = useState(domains[0]?.id ?? 'dom_work');
  const [showQuickForm, setShowQuickForm] = useState(false);

  useEffect(() => {
    if (!activeTimer || activeTimer.isPaused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  if (!activeTimer) {
    return (
      <div className="relative">
        {showQuickForm ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickTitle.trim()) return;
              startTimer({ title: quickTitle.trim(), domainId: quickDomainId });
              setQuickTitle('');
              setShowQuickForm(false);
            }}
            className="flex flex-wrap items-center gap-2 rounded-2xl p-2 shadow-xl glass-panel-strong"
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="What are you focusing on?"
              className="w-44 rounded-xl bg-white/10 px-3 py-1.5 text-xs outline-none placeholder:text-slate-400 focus:ring-1 focus:ring-blue-400 sm:w-56"
              autoFocus
            />
            <select
              value={quickDomainId}
              onChange={(e) => setQuickDomainId(e.target.value)}
              className="rounded-xl bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-100 outline-none"
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Play className="h-3.5 w-3.5" /> Start
            </button>
            <button
              type="button"
              onClick={() => setShowQuickForm(false)}
              className="rounded-lg p-1 opacity-70 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <button
            onClick={() => setShowQuickForm(true)}
            className="flex items-center gap-2 rounded-full border border-emerald-600/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-500/25 dark:border-emerald-400/30 dark:text-emerald-300"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start Live Focus</span>
          </button>
        )}
      </div>
    );
  }

  const elapsedMs =
    activeTimer.accumulatedMs + (activeTimer.isPaused ? 0 : Math.max(0, now - activeTimer.startedAtMs));
  const domain = domains.find((d) => d.id === activeTimer.domainId);

  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-full border border-emerald-400/40 px-3.5 py-1.5 shadow-lg shadow-emerald-500/10 glass-panel-strong">
      <span
        className={`h-2.5 w-2.5 rounded-full ${activeTimer.isPaused ? 'bg-amber-400' : 'animate-pulse bg-emerald-400'}`}
      />
      <div className="flex items-center gap-2">
        <span className="max-w-[130px] truncate text-xs font-semibold sm:max-w-[200px]">
          {activeTimer.title}
        </span>
        {domain && (
          <span
            className="hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block"
            style={{ backgroundColor: `${domain.color}25`, color: domain.color }}
          >
            {domain.name}
          </span>
        )}
        <span className="font-display text-sm font-bold tabular-nums text-emerald-400">
          {formatElapsed(elapsedMs)}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={togglePauseTimer}
          className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
          title={activeTimer.isPaused ? 'Resume' : 'Pause'}
        >
          {activeTimer.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => stopAndSaveTimer('productive')}
          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
          title="Finish & Log as Productive"
        >
          <Square className="h-3 w-3 fill-current" /> Save
        </button>
        <button
          onClick={() => stopAndSaveTimer('wasted')}
          className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30"
          title="Finish & Tag as Wasted Time"
        >
          <Flame className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={discardTimer}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          title="Discard Timer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
