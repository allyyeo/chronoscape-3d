import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Flame,
  Plus,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { computeDayAudit } from '../../engine/timeAudit';
import type { TimeBlock } from '../../types/models';
import { addDays, formatDuration, formatMinutes, formatShortDay, toDateKey } from '../../utils/dateUtils';

interface DailyReviewViewProps {
  onOpenNewBlock: (defaults?: { date?: string; startMin?: number; endMin?: number }) => void;
}

const STAGE_OPTIONS = ['', 'Discovery', 'Follow-up', 'Demo Passed', 'Proposal Sent', 'Negotiation', 'Deal Closed', 'Distraction'];

export const DailyReviewView: React.FC<DailyReviewViewProps> = ({ onOpenNewBlock }) => {
  const { blocks, domains, projects, settings, saveBlock, setActiveTab, setView3DMode, showToast } = useApp();
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));
  const [filterMode, setFilterMode] = useState<'day' | 'pending'>('day');

  const pendingCount = useMemo(
    () => blocks.filter((b) => b.reviewStatus === 'pending').length,
    [blocks],
  );

  const visibleBlocks = useMemo(() => {
    const list =
      filterMode === 'pending'
        ? blocks.filter((b) => b.reviewStatus === 'pending')
        : blocks.filter((b) => b.date === selectedDate);
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.plannedStartMin - b.plannedStartMin;
    });
  }, [blocks, selectedDate, filterMode]);

  const dayAudit = useMemo(
    () => computeDayAudit(selectedDate, blocks, settings),
    [selectedDate, blocks, settings],
  );

  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const markStatus = async (block: TimeBlock, status: 'done' | 'overrun' | 'missed' | 'wasted') => {
    if (status === 'overrun') {
      await saveBlock({
        ...block,
        reviewStatus: 'overrun',
        actualStartMin: block.plannedStartMin,
        actualEndMin: Math.min(1440, block.plannedEndMin + 30),
      });
      showToast(`Marked "${block.title}" as Overrun (+30m)`);
    } else if (status === 'wasted') {
      await saveBlock({ ...block, kind: 'wasted', reviewStatus: 'wasted', outcome: 'Distraction' });
      showToast(`Tagged "${block.title}" as Distraction / Wasted`);
    } else {
      await saveBlock({
        ...block,
        kind: block.kind === 'wasted' ? 'productive' : block.kind,
        reviewStatus: status,
      });
      showToast(`Marked "${block.title}" as ${status}`);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-10">
      {/* Header & Mode / Date Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 glass-panel">
        <div>
          <h2 className="font-display text-xl font-bold">Human Review & Tracing Schedule Check</h2>
          <p className="text-xs opacity-75">
            Verify imported or scheduled events, tag wasted drift, and link meetings to a Case/Project Thread so they trace across weeks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl p-1 soft-surface">
            <button
              onClick={() => setFilterMode('day')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                filterMode === 'day' ? 'bg-blue-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
              }`}
            >
              By Day
            </button>
            <button
              onClick={() => setFilterMode('pending')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                filterMode === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
              }`}
            >
              Needs Review ({pendingCount})
            </button>
          </div>

          {filterMode === 'day' && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSelectedDate(addDays(selectedDate, -1))}
                className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[82px] text-center text-xs font-semibold">
                {formatShortDay(selectedDate).label}
              </span>
              <button
                onClick={() => setSelectedDate(addDays(selectedDate, 1))}
                className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            onClick={() => onOpenNewBlock({ date: selectedDate })}
            className="flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" /> Add Block
          </button>
        </div>
      </div>

      {/* Live Day Audit Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Focus Score</div>
          <div className="mt-1 font-display text-2xl font-bold text-blue-600 dark:text-blue-400">{dayAudit.focusScore}/100</div>
          <div className="mt-0.5 text-[11px] opacity-70">
            {Math.round(dayAudit.adherenceRatio * 100)}% plan adherence
          </div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Focused Time</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatDuration(dayAudit.productiveMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Verified productive</div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Distraction / Drift</div>
          <div className="mt-1 font-display text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatDuration(dayAudit.wastedMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Flagged leaks</div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Pending Human Check</div>
          <div className="mt-1 font-display text-2xl font-bold text-amber-600 dark:text-amber-400">
            {pendingCount}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Unverified / imported items</div>
        </div>
      </div>

      {/* Block-by-Block Human Review & Tracing Assignment List */}
      <div className="space-y-3">
        {visibleBlocks.length === 0 ? (
          <div className="rounded-2xl p-8 text-center glass-panel">
            <Sparkles className="mx-auto mb-2 h-7 w-7 text-amber-500 opacity-80" />
            <p className="text-sm font-semibold">
              {filterMode === 'pending'
                ? 'All scheduled & imported items have been reviewed!'
                : `No blocks logged for ${formatShortDay(selectedDate).label}`}
            </p>
            <button
              onClick={() => onOpenNewBlock({ date: selectedDate })}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" /> Add Time Block
            </button>
          </div>
        ) : (
          visibleBlocks.map((block) => {
            const domain = domainMap.get(block.domainId);
            const effStart = block.actualStartMin ?? block.plannedStartMin;
            const effEnd = block.actualEndMin ?? block.plannedEndMin;
            return (
              <div key={block.id} className="space-y-3 rounded-2xl p-4 glass-panel">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: block.kind === 'wasted' ? '#D95353' : domain?.color ?? '#3B6FD8',
                        }}
                      />
                      <span className="truncate font-semibold">{block.title}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide soft-surface">
                        {block.reviewStatus}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs opacity-75">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {formatShortDay(block.date).label} · {formatMinutes(effStart)} – {formatMinutes(effEnd)} (
                        {formatDuration(effEnd - effStart)})
                      </span>
                      <span>·</span>
                      <span>{domain?.name ?? 'General'}</span>
                    </div>
                  </div>

                  {/* 1-Tap Human Audit Status */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => markStatus(block, 'done')}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        block.reviewStatus === 'done'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-600/12 text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified Done
                    </button>
                    <button
                      onClick={() => markStatus(block, 'overrun')}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        block.reviewStatus === 'overrun'
                          ? 'bg-amber-600 text-white'
                          : 'bg-amber-600/12 text-amber-800 hover:bg-amber-600/20 dark:text-amber-300'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" /> +30m Overrun
                    </button>
                    <button
                      onClick={() => markStatus(block, 'missed')}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        block.reviewStatus === 'missed'
                          ? 'bg-slate-600 text-white'
                          : 'soft-surface hover:bg-black/10'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Missed
                    </button>
                    <button
                      onClick={() => markStatus(block, 'wasted')}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        block.reviewStatus === 'wasted'
                          ? 'bg-rose-600 text-white'
                          : 'bg-rose-600/12 text-rose-700 hover:bg-rose-600/20 dark:text-rose-300'
                      }`}
                    >
                      <Flame className="h-3.5 w-3.5" /> Wasted
                    </button>
                  </div>
                </div>

                {/* Inline Case / Project Tracing Assignment Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/6 pt-2.5 text-xs dark:border-white/8">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5">
                      <span className="font-semibold opacity-65">Case / Thread:</span>
                      <select
                        value={block.projectId ?? ''}
                        onChange={(e) => {
                          saveBlock({ ...block, projectId: e.target.value || undefined });
                          showToast('Updated tracing thread');
                        }}
                        className="rounded-lg border border-black/10 bg-white/85 px-2.5 py-1 text-[11px] font-semibold outline-none dark:border-white/10 dark:bg-slate-900"
                      >
                        <option value="">Not linked to a Case</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex items-center gap-1.5">
                      <span className="font-semibold opacity-65">Stage:</span>
                      <select
                        value={block.outcome ?? ''}
                        onChange={(e) => saveBlock({ ...block, outcome: e.target.value || undefined })}
                        className="rounded-lg border border-black/10 bg-white/85 px-2.5 py-1 text-[11px] font-semibold outline-none dark:border-white/10 dark:bg-slate-900"
                      >
                        {STAGE_OPTIONS.map((st) => (
                          <option key={st || 'none'} value={st}>
                            {st || 'No stage tag'}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {block.projectId && (
                    <button
                      onClick={() => {
                        setView3DMode('tracer');
                        setActiveTab('3d');
                      }}
                      className="flex items-center gap-1 rounded-lg bg-blue-600/12 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-600/20 dark:bg-amber-400/15 dark:text-amber-300"
                    >
                      <Flag className="h-3 w-3" /> Trace Case Evolution →
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
