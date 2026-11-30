import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Flag,
  GitCommitHorizontal,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getEffectiveInterval, isWastedBlock } from '../../engine/timeAudit';
import type { TimeBlock } from '../../types/models';
import { diffDays, formatDuration, formatMinutes, formatShortDay } from '../../utils/dateUtils';

interface JourneyTracerViewProps {
  onEditBlock: (block: TimeBlock) => void;
}

export const JourneyTracerView: React.FC<JourneyTracerViewProps> = ({ onEditBlock }) => {
  const { projects, blocks, domains } = useApp();
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  // Rank projects by number of linked meetings across ALL weeks/months (multi-week journeys first!)
  const projectSummaries = useMemo(() => {
    return projects
      .map((proj) => {
        const steps = blocks
          .filter((b) => b.projectId === proj.id && b.reviewStatus !== 'missed')
          .sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin);
          });
        return { project: proj, count: steps.length, steps };
      })
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [projects, blocks]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    () => projectSummaries[0]?.project.id ?? '',
  );

  // Keep valid selection when persona switches
  useEffect(() => {
    if (!projectSummaries.some((p) => p.project.id === selectedProjectId)) {
      setSelectedProjectId(projectSummaries[0]?.project.id ?? '');
    }
  }, [projectSummaries, selectedProjectId]);

  const activeJourney = useMemo(
    () => projectSummaries.find((p) => p.project.id === selectedProjectId) ?? projectSummaries[0] ?? null,
    [projectSummaries, selectedProjectId],
  );

  // Default to the LAST meeting (e.g., Meeting #7 Deal Closed) so you can trace backward immediately!
  const [stepIndex, setStepIndex] = useState<number>(0);

  useEffect(() => {
    if (activeJourney && activeJourney.steps.length > 0) {
      setStepIndex(activeJourney.steps.length - 1);
    } else {
      setStepIndex(0);
    }
  }, [activeJourney?.project.id, activeJourney?.steps.length]);

  const enrichedSteps = useMemo(() => {
    if (!activeJourney) return [];
    let cumMin = 0;
    const firstDate = activeJourney.steps[0]?.date;

    return activeJourney.steps.map((b, idx) => {
      const eff = getEffectiveInterval(b);
      const durMin = Math.max(15, eff.end - eff.start);
      cumMin += durMin;
      const prevBlock = idx > 0 ? activeJourney.steps[idx - 1] : null;
      const daysSincePrev = prevBlock ? Math.max(0, diffDays(prevBlock.date, b.date)) : 0;
      const daysFromStart = firstDate ? Math.max(0, diffDays(firstDate, b.date)) : 0;

      return {
        index: idx,
        block: b,
        durMin,
        cumHours: Number((cumMin / 60).toFixed(1)),
        daysSincePrev,
        daysFromStart,
      };
    });
  }, [activeJourney]);

  const currentStep = enrichedSteps[stepIndex] ?? enrichedSteps[0] ?? null;

  const sameDayOtherBlocks = useMemo(() => {
    if (!currentStep) return [];
    return blocks
      .filter(
        (b) =>
          b.date === currentStep.block.date &&
          b.id !== currentStep.block.id &&
          b.reviewStatus !== 'missed',
      )
      .sort((a, b) => (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin));
  }, [currentStep, blocks]);

  if (!activeJourney || !currentStep) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl p-8 text-center glass-panel">
        <div>
          <Sparkles className="mx-auto mb-2 h-7 w-7 text-amber-500" />
          <p className="font-display text-base font-bold">No multi-meeting case journeys yet</p>
          <p className="mt-1 text-xs opacity-70">
            Link time blocks to a Project (or select a sample profile above) to trace a case from Meeting #1 to Close.
          </p>
        </div>
      </div>
    );
  }

  const totalSteps = enrichedSteps.length;
  const totalSpanDays = enrichedSteps[totalSteps - 1]?.daysFromStart ?? 0;
  const totalHours = enrichedSteps[totalSteps - 1]?.cumHours ?? 0;
  const daysToClose = Math.max(0, totalSpanDays - currentStep.daysFromStart);
  const dom = domainMap.get(activeJourney.project.domainId);
  const accent = dom?.color ?? '#3B6FD8';

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto rounded-2xl bg-[#f8f9fc] p-4 dark:bg-[#181b22]">
      {/* Top Bar: Case / Deal Picker + Audit Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 glass-panel">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: accent }}
          >
            <Flag className="h-4 w-4" />
          </span>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">
              Multi-Week Case / Deal Journey Tracer
            </div>
            <select
              value={activeJourney.project.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="mt-0.5 rounded-lg bg-transparent font-display text-sm font-bold outline-none"
            >
              {projectSummaries.map((ps) => (
                <option key={ps.project.id} value={ps.project.id} className="text-slate-900">
                  {ps.project.title} ({ps.count} meetings)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-xl px-3 py-1.5 soft-surface">
            Meetings: <strong>{totalSteps}</strong>
          </span>
          <span className="rounded-xl px-3 py-1.5 soft-surface">
            Total Span: <strong>{totalSpanDays} days</strong>
          </span>
          <span className="rounded-xl px-3 py-1.5 soft-surface">
            Total Time: <strong style={{ color: accent }}>{totalHours}h</strong>
          </span>
        </div>
      </div>

      {/* Horizontal Evolution Chain: Meeting #1 -> #2 -> ... -> #7 (Deal Closed) */}
      <div className="rounded-2xl p-4 glass-panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold">
            <GitCommitHorizontal className="h-4 w-4 text-blue-600 dark:text-amber-400" />
            Evolution Timeline (Click any meeting to trace back & audit)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={stepIndex <= 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold soft-surface hover:bg-blue-500/15 disabled:opacity-35"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Trace Back
            </button>
            <button
              disabled={stepIndex >= totalSteps - 1}
              onClick={() => setStepIndex((i) => Math.min(totalSteps - 1, i + 1))}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold soft-surface hover:bg-blue-500/15 disabled:opacity-35"
            >
              Next Step <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-stretch gap-1 overflow-x-auto pb-2">
          {enrichedSteps.map((st, idx) => {
            const isSelected = idx === stepIndex;
            const isFinal = idx === totalSteps - 1;
            const isPastOfSelected = idx < stepIndex;
            return (
              <React.Fragment key={st.block.id}>
                {/* Elapsed Gap Connector */}
                {idx > 0 && (
                  <div className="flex shrink-0 flex-col items-center justify-center px-1">
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      {st.daysSincePrev === 0 ? 'Same day' : `+${st.daysSincePrev}d`}
                    </span>
                    <div className="mt-1 flex items-center">
                      <div
                        className="h-0.5 w-8 rounded-full"
                        style={{
                          backgroundColor: isPastOfSelected || isSelected ? accent : 'rgba(148,163,184,0.35)',
                        }}
                      />
                      <ArrowRight
                        className="h-3 w-3 -ml-1"
                        style={{
                          color: isPastOfSelected || isSelected ? accent : 'rgba(148,163,184,0.5)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Meeting Card */}
                <button
                  onClick={() => setStepIndex(idx)}
                  className={`flex w-44 shrink-0 flex-col justify-between rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-blue-600 bg-blue-600 text-white shadow-md ring-2 ring-blue-500/30'
                      : 'border-black/8 bg-white/80 hover:border-blue-500/40 dark:border-white/10 dark:bg-white/5'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : isFinal
                              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                              : 'soft-surface'
                        }`}
                      >
                        #{idx + 1} {st.block.outcome ?? (isFinal ? 'Closed' : 'Follow-up')}
                      </span>
                      <span className={`text-[10px] font-semibold ${isSelected ? 'text-white/85' : 'opacity-65'}`}>
                        {formatDuration(st.durMin)}
                      </span>
                    </div>
                    <div className="mt-2 line-clamp-2 font-display text-xs font-bold leading-snug">
                      {st.block.title}
                    </div>
                  </div>

                  <div className={`mt-2.5 flex items-center justify-between text-[10px] ${isSelected ? 'text-white/85' : 'opacity-65'}`}>
                    <span>{formatShortDay(st.block.date).label}</span>
                    <span className="font-semibold">Σ {st.cumHours}h</span>
                  </div>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Proportional Calendar Mini-Map Scrubber */}
        <div className="mt-3 rounded-xl px-3.5 py-2.5 soft-surface">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 font-bold">
              <Compass className="h-3.5 w-3.5 text-blue-600 dark:text-amber-400" />
              Journey Mini-Map (Proportional Calendar Distance)
            </span>
            <span className="font-semibold opacity-75">
              Meeting #{stepIndex + 1} of {totalSteps} ·{' '}
              {currentStep.daysFromStart === 0
                ? 'Start of Case'
                : `${currentStep.daysFromStart}d after Meeting #1`}
              {daysToClose > 0 ? ` · ${daysToClose}d before Final` : ' · Final Step'}
            </span>
          </div>

          <div className="relative my-3 h-2 w-full rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${totalSpanDays > 0 ? (currentStep.daysFromStart / totalSpanDays) * 100 : 100}%`,
                backgroundColor: accent,
              }}
            />
            {enrichedSteps.map((st, idx) => {
              const leftPct = totalSpanDays > 0 ? (st.daysFromStart / totalSpanDays) * 100 : (idx / Math.max(1, totalSteps - 1)) * 100;
              const isSel = idx === stepIndex;
              return (
                <button
                  key={`mm_${st.block.id}`}
                  onClick={() => setStepIndex(idx)}
                  title={`#${idx + 1}: ${st.block.title} (${st.block.date})`}
                  style={{ left: `${leftPct}%`, backgroundColor: isSel ? accent : undefined }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white transition ${
                    isSel
                      ? 'h-4 w-4 shadow-md ring-2 ring-blue-500/40'
                      : 'h-3 w-3 bg-slate-400 hover:scale-125'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] opacity-60">
            <span>Start: {enrichedSteps[0].block.date}</span>
            <span>Latest / Close: {enrichedSteps[totalSteps - 1].block.date}</span>
          </div>
        </div>
      </div>

      {/* Bottom Split: Selected Meeting Audit Card + Same-Day Context */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="rounded-2xl p-4 glass-panel lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  Meeting #{stepIndex + 1} of {totalSteps}
                </span>
                {currentStep.block.outcome && (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-600/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> {currentStep.block.outcome}
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 font-display text-lg font-bold">{currentStep.block.title}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs opacity-75">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {currentStep.block.date} ({formatShortDay(currentStep.block.date).label})
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatMinutes(currentStep.block.actualStartMin ?? currentStep.block.plannedStartMin)} –{' '}
                  {formatMinutes(currentStep.block.actualEndMin ?? currentStep.block.plannedEndMin)} (
                  {formatDuration(currentStep.durMin)})
                </span>
              </div>
            </div>

            <button
              onClick={() => onEditBlock(currentStep.block)}
              className="rounded-xl px-3 py-1.5 text-xs font-semibold soft-surface hover:bg-blue-500/15"
            >
              Edit Notes / Time
            </button>
          </div>

          <div className="mt-3 rounded-xl p-3.5 soft-surface">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-65">
              <FileText className="h-3.5 w-3.5" /> What Was Discussed & How It Evolved
            </div>
            <p className="text-xs leading-relaxed">
              {currentStep.block.notes ||
                'No meeting notes recorded yet. Click "Edit Notes / Time" to log key decisions, blockers, and next steps.'}
            </p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl p-2.5 soft-surface">
              <div className="text-[10px] opacity-65">This Meeting</div>
              <div className="mt-0.5 font-display font-bold">{formatDuration(currentStep.durMin)}</div>
            </div>
            <div className="rounded-xl p-2.5 soft-surface">
              <div className="text-[10px] opacity-65">Cumulative Time</div>
              <div className="mt-0.5 font-display font-bold" style={{ color: accent }}>
                {currentStep.cumHours}h / {totalHours}h
              </div>
            </div>
            <div className="rounded-xl p-2.5 soft-surface">
              <div className="text-[10px] opacity-65">Gap Since Previous</div>
              <div className="mt-0.5 font-display font-bold">
                {stepIndex === 0 ? 'Kickoff' : `+${currentStep.daysSincePrev} days`}
              </div>
            </div>
          </div>
        </div>

        {/* Same-Day Co-Occurring Context */}
        <div className="rounded-2xl p-4 glass-panel">
          <h4 className="font-display text-sm font-bold">
            Also on {formatShortDay(currentStep.block.date).label}
          </h4>
          <p className="mt-0.5 text-[11px] opacity-70">
            Other events & distractions that occurred the same day as Meeting #{stepIndex + 1}.
          </p>

          <div className="mt-3 space-y-2">
            {sameDayOtherBlocks.length === 0 ? (
              <p className="rounded-xl p-3 text-xs opacity-65 soft-surface">
                No other blocks logged on {currentStep.block.date} (earlier week outside current weekly grid).
              </p>
            ) : (
              sameDayOtherBlocks.map((sb) => {
                const eff = getEffectiveInterval(sb);
                const wasted = isWastedBlock(sb);
                const sDom = domainMap.get(sb.domainId);
                return (
                  <div
                    key={sb.id}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs soft-surface"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: wasted ? '#D95353' : sDom?.color ?? '#3B6FD8' }}
                      />
                      <span className="truncate font-medium">{sb.title}</span>
                    </div>
                    <span className="shrink-0 text-[10.5px] opacity-70">
                      {formatDuration(eff.end - eff.start)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
