import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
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

export const DailyReviewView: React.FC<DailyReviewViewProps> = ({ onOpenNewBlock }) => {
  const { blocks, domains, settings, saveBlock, showToast } = useApp();
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));

  const dayBlocks = useMemo(
    () =>
      blocks
        .filter((b) => b.date === selectedDate)
        .sort((a, b) => a.plannedStartMin - b.plannedStartMin),
    [blocks, selectedDate],
  );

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
      await saveBlock({ ...block, kind: 'wasted', reviewStatus: 'wasted' });
      showToast(`Tagged "${block.title}" as Wasted Time`);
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
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      {/* Header & Date Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 glass-panel">
        <div>
          <h2 className="font-display text-xl font-bold">End-of-Day Plan vs. Actual Review</h2>
          <p className="text-xs opacity-75">
            Audit each scheduled block in 1 tap to sharpen your Focus Score and expose hidden drift.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            className="rounded-lg p-1.5 hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[90px] text-center text-xs font-semibold">
            {formatShortDay(selectedDate).label}
          </span>
          <button
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            className="rounded-lg p-1.5 hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => onOpenNewBlock({ date: selectedDate })}
            className="ml-2 flex items-center gap-1 rounded-xl bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-400"
          >
            <Plus className="h-3.5 w-3.5" /> Quick-Log
          </button>
        </div>
      </div>

      {/* Live Day Audit Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Focus Score</div>
          <div className="mt-1 font-display text-2xl font-bold text-blue-400">{dayAudit.focusScore}/100</div>
          <div className="mt-0.5 text-[11px] opacity-70">
            {Math.round(dayAudit.adherenceRatio * 100)}% plan adherence
          </div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Productive</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-400">
            {formatDuration(dayAudit.productiveMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Focused execution</div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Wasted / Drift</div>
          <div className="mt-1 font-display text-2xl font-bold text-rose-400">
            {formatDuration(dayAudit.wastedMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Distractions & leaks</div>
        </div>
        <div className="rounded-2xl p-4 glass-panel">
          <div className="text-[11px] uppercase tracking-wider opacity-65">Reclaimable</div>
          <div className="mt-1 font-display text-2xl font-bold text-cyan-400">
            {formatDuration(dayAudit.opportunityMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] opacity-70">Open opportunity windows</div>
        </div>
      </div>

      {/* Block-by-Block Review List */}
      <div className="space-y-2.5">
        {dayBlocks.length === 0 ? (
          <div className="rounded-2xl p-8 text-center glass-panel">
            <Sparkles className="mx-auto mb-2 h-7 w-7 text-cyan-400 opacity-80" />
            <p className="text-sm font-semibold">No blocks logged for {formatShortDay(selectedDate).label}</p>
            <p className="mt-1 text-xs opacity-70">
              Quick-log how you actually spent your hours—including any unplanned distractions—to build an accurate audit.
            </p>
            <button
              onClick={() => onOpenNewBlock({ date: selectedDate })}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-400"
            >
              <Plus className="h-3.5 w-3.5" /> Log Time Block
            </button>
          </div>
        ) : (
          dayBlocks.map((block) => {
            const domain = domainMap.get(block.domainId);
            const effStart = block.actualStartMin ?? block.plannedStartMin;
            const effEnd = block.actualEndMin ?? block.plannedEndMin;
            return (
              <div
                key={block.id}
                className="flex flex-col justify-between gap-3 rounded-2xl p-4 glass-panel sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: block.kind === 'wasted' ? '#F43F5E' : domain?.color ?? '#3B82F6',
                      }}
                    />
                    <span className="truncate font-semibold">{block.title}</span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide opacity-80">
                      {block.reviewStatus}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs opacity-75">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {formatMinutes(effStart)} – {formatMinutes(effEnd)} ({formatDuration(effEnd - effStart)})
                    </span>
                    <span>·</span>
                    <span>{domain?.name ?? 'General'}</span>
                  </div>
                </div>

                {/* 1-Tap Review Actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => markStatus(block, 'done')}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                      block.reviewStatus === 'done'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Done
                  </button>
                  <button
                    onClick={() => markStatus(block, 'overrun')}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                      block.reviewStatus === 'overrun'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> +30m Overrun
                  </button>
                  <button
                    onClick={() => markStatus(block, 'missed')}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                      block.reviewStatus === 'missed'
                        ? 'bg-slate-400 text-slate-950'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Missed
                  </button>
                  <button
                    onClick={() => markStatus(block, 'wasted')}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                      block.reviewStatus === 'wasted'
                        ? 'bg-rose-500 text-white'
                        : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" /> Wasted
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
