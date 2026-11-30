import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  Pause,
  Play,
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

  useEffect(() => {
    if (!projectSummaries.some((p) => p.project.id === selectedProjectId)) {
      setSelectedProjectId(projectSummaries[0]?.project.id ?? '');
    }
  }, [projectSummaries, selectedProjectId]);

  const activeJourney = useMemo(
    () => projectSummaries.find((p) => p.project.id === selectedProjectId) ?? projectSummaries[0] ?? null,
    [projectSummaries, selectedProjectId],
  );

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);

  useEffect(() => {
    setIsReplaying(false);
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

  // Step-by-step visual trace replay animation
  useEffect(() => {
    if (!isReplaying || enrichedSteps.length <= 1) return;
    const timer = setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= enrichedSteps.length - 1) {
          setIsReplaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1150);
    return () => clearInterval(timer);
  }, [isReplaying, enrichedSteps.length]);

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

  // Visual SVG path node coordinates (ascending momentum curve across X, Y rises with cumulative hours)
  const W = 1040;
  const H = 360;
  const visualNodes = useMemo(() => {
    const n = enrichedSteps.length;
    if (n === 0) return [];
    const maxCum = Math.max(1, enrichedSteps[n - 1].cumHours);
    const padX = 90;
    const usableW = W - padX * 2;

    return enrichedSteps.map((st, idx) => {
      const ratioX = n === 1 ? 0.5 : idx / (n - 1);
      const x = padX + ratioX * usableW;
      // Ascending curve from y=255 (start) up to y=105 (summit) with subtle organic wave
      const progressY = st.cumHours / maxCum;
      const wave = Math.sin(idx * 1.45) * 26;
      const y = 258 - progressY * 140 + wave;
      const r = Math.min(30, Math.max(19, 15 + (st.durMin / 60) * 9));
      return { ...st, x, y, r };
    });
  }, [enrichedSteps]);

  if (!activeJourney || !currentStep) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl p-8 text-center glass-panel">
        <div>
          <Sparkles className="mx-auto mb-2 h-7 w-7 text-amber-500" />
          <p className="font-display text-base font-bold">No multi-meeting case journeys yet</p>
          <p className="mt-1 text-xs opacity-70">
            Link time blocks to a Project (or pick a sample profile above) to visually trace a case from Meeting #1 to Close.
          </p>
        </div>
      </div>
    );
  }

  const totalSteps = enrichedSteps.length;
  const totalSpanDays = enrichedSteps[totalSteps - 1]?.daysFromStart ?? 0;
  const totalHours = enrichedSteps[totalSteps - 1]?.cumHours ?? 0;
  const dom = domainMap.get(activeJourney.project.domainId);
  const accent = dom?.color ?? '#3B6FD8';
  const activeVisualNode = visualNodes[stepIndex] ?? visualNodes[0];

  const handleToggleReplay = () => {
    if (isReplaying) {
      setIsReplaying(false);
    } else {
      setStepIndex(0);
      setIsReplaying(true);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto rounded-2xl bg-[#f8f9fc] p-4 dark:bg-[#181b22]">
      {/* Header Bar: Case Selector + Replay Trace + Metrics */}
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
              Visual Case & Deal Evolution Map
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
          <button
            onClick={handleToggleReplay}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
          >
            {isReplaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{isReplaying ? 'Pause Trace' : 'Replay Evolution'}</span>
          </button>
          <button
            disabled={stepIndex <= 0}
            onClick={() => {
              setIsReplaying(false);
              setStepIndex((i) => Math.max(0, i - 1));
            }}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-semibold soft-surface hover:bg-blue-500/15 disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <button
            disabled={stepIndex >= totalSteps - 1}
            onClick={() => {
              setIsReplaying(false);
              setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
            }}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-semibold soft-surface hover:bg-blue-500/15 disabled:opacity-35"
          >
            Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <span className="hidden rounded-xl px-2.5 py-1.5 soft-surface sm:inline-block">
            Span: <strong>{totalSpanDays}d</strong> · Total: <strong style={{ color: accent }}>{totalHours}h</strong>
          </span>
        </div>
      </div>

      {/* VISUAL WINDING EVOLUTION JOURNEY MAP (SVG) */}
      <div className="rounded-2xl p-3 glass-panel">
        <div className="overflow-x-auto rounded-xl bg-gradient-to-b from-slate-50/90 to-white/70 dark:from-slate-900/60 dark:to-slate-900/20">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[340px] min-w-[760px] w-full select-none">
            <defs>
              <filter id="traceShadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#0f172a" floodOpacity="0.14" />
              </filter>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity="0.18" />
                <stop offset="100%" stopColor={accent} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal elevation grid (cumulative hours) */}
            {[0.25, 0.5, 0.75].map((r) => (
              <line
                key={r}
                x1={40}
                y1={H - 40 - r * 230}
                x2={W - 40}
                y2={H - 40 - r * 230}
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeDasharray="4 4"
              />
            ))}

            {/* Soft cumulative-hours area under the lit traced portion */}
            {visualNodes.length >= 2 && stepIndex > 0 && (
              <path
                d={`M ${visualNodes[0].x} ${H - 36} L ${visualNodes[0].x} ${visualNodes[0].y} ${visualNodes
                  .slice(1, stepIndex + 1)
                  .map((n, i) => {
                    const prev = visualNodes[i];
                    const mx = (prev.x + n.x) / 2;
                    return `C ${mx} ${prev.y}, ${mx} ${n.y}, ${n.x} ${n.y}`;
                  })
                  .join(' ')} L ${visualNodes[stepIndex].x} ${H - 36} Z`}
                fill="url(#areaGrad)"
              />
            )}

            {/* Curved Trace Segments between Meetings with Elapsed Day Badges */}
            {visualNodes.slice(0, -1).map((from, idx) => {
              const to = visualNodes[idx + 1];
              const isLit = idx < stepIndex;
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2;
              const pathD = `M ${from.x} ${from.y} C ${mx} ${from.y}, ${mx} ${to.y}, ${to.x} ${to.y}`;

              return (
                <g key={`seg_${from.block.id}`}>
                  {/* Soft glow behind lit segments */}
                  {isLit && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={accent}
                      strokeWidth={10}
                      strokeOpacity={0.14}
                      strokeLinecap="round"
                    />
                  )}
                  {/* Main curved connecting line */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isLit ? accent : '#94a3b8'}
                    strokeWidth={isLit ? 4 : 2.2}
                    strokeOpacity={isLit ? 0.92 : 0.4}
                    strokeDasharray={isLit ? undefined : '6 6'}
                    strokeLinecap="round"
                  />

                  {/* Elapsed Gap Badge (+6d, +10d, ...) floating right on the curve */}
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-22}
                      y={-11}
                      width={44}
                      height={22}
                      rx={11}
                      fill="var(--bg-surface-strong)"
                      stroke={isLit ? accent : 'rgba(148,163,184,0.45)'}
                      strokeWidth={1.4}
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      fill={isLit ? accent : 'currentColor'}
                      className="text-[10px] font-extrabold"
                    >
                      {to.daysSincePrev === 0 ? '0d' : `+${to.daysSincePrev}d`}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Same-Day Co-Occurring Satellite Bubbles orbiting the Currently Selected Meeting */}
            {activeVisualNode &&
              sameDayOtherBlocks.slice(0, 4).map((sb, sIdx) => {
                const angle = -Math.PI / 2 + (sIdx - (Math.min(4, sameDayOtherBlocks.length) - 1) / 2) * 0.65;
                const sx = Math.max(46, Math.min(W - 46, activeVisualNode.x + Math.cos(angle) * 74));
                const sy = Math.max(30, Math.min(H - 42, activeVisualNode.y + Math.sin(angle) * 68));
                const sColor = isWastedBlock(sb)
                  ? '#D95353'
                  : domainMap.get(sb.domainId)?.color ?? '#64748b';
                return (
                  <g key={`sat_${sb.id}`}>
                    <line
                      x1={activeVisualNode.x}
                      y1={activeVisualNode.y}
                      x2={sx}
                      y2={sy}
                      stroke={sColor}
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                      strokeOpacity={0.65}
                    />
                    <circle cx={sx} cy={sy} r={9} fill={sColor} stroke="#ffffff" strokeWidth={2} />
                    <text
                      x={sx}
                      y={sy - 13}
                      textAnchor="middle"
                      className="fill-current text-[8.5px] font-semibold opacity-75"
                    >
                      {sb.title.length > 14 ? `${sb.title.slice(0, 13)}…` : sb.title}
                    </text>
                  </g>
                );
              })}

            {/* Visual Milestone Nodes (#1 through #7) */}
            {visualNodes.map((node, idx) => {
              const isSelected = idx === stepIndex;
              const isReached = idx <= stepIndex;
              const isFinal = idx === totalSteps - 1;
              const nodeColor = isFinal && isReached ? '#10B981' : isReached ? accent : '#94a3b8';

              return (
                <g
                  key={node.block.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => {
                    setIsReplaying(false);
                    setStepIndex(idx);
                  }}
                  className="cursor-pointer"
                  filter="url(#traceShadow)"
                >
                  {/* Active selection halo */}
                  {isSelected && (
                    <circle r={node.r + 12} fill={nodeColor} fillOpacity={0.18} />
                  )}

                  {/* Outer crisp medallion */}
                  <circle
                    r={isSelected ? node.r + 3 : node.r}
                    fill={isSelected ? nodeColor : 'var(--bg-surface-strong)'}
                    stroke={nodeColor}
                    strokeWidth={isSelected ? 3.5 : 2.8}
                  />

                  {/* Meeting Number */}
                  <text
                    y={4}
                    textAnchor="middle"
                    fill={isSelected ? '#ffffff' : nodeColor}
                    className="text-[12px] font-extrabold"
                  >
                    #{idx + 1}
                  </text>

                  {/* Stage Outcome Pill below node */}
                  <g transform={`translate(0, ${node.r + 18})`}>
                    <rect
                      x={-48}
                      y={-10}
                      width={96}
                      height={20}
                      rx={10}
                      fill={isSelected ? nodeColor : 'var(--bg-surface-strong)'}
                      stroke={nodeColor}
                      strokeOpacity={isSelected ? 1 : 0.35}
                      strokeWidth={1.2}
                    />
                    <text
                      y={3.5}
                      textAnchor="middle"
                      fill={isSelected ? '#ffffff' : 'currentColor'}
                      className="text-[9.5px] font-bold"
                    >
                      {(node.block.outcome ?? (isFinal ? 'Closed' : 'Follow-up')).slice(0, 14)}
                    </text>
                  </g>

                  {/* Date & Cumulative Hours label below stage pill */}
                  <text
                    y={node.r + 41}
                    textAnchor="middle"
                    className="fill-current text-[9.5px] font-semibold opacity-70"
                  >
                    {formatShortDay(node.block.date).label} · Σ {node.cumHours}h
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected Meeting Detail & Evolution Audit Card */}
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
                'No meeting notes recorded yet. Click "Edit Notes / Time" to log key decisions and next steps.'}
            </p>
          </div>
        </div>

        {/* Time Audit & Same-Day Context */}
        <div className="space-y-2.5 rounded-2xl p-4 glass-panel">
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-xl p-2.5 soft-surface">
              <div className="text-[10px] opacity-65">Cumulative Time</div>
              <div className="mt-0.5 font-display text-sm font-bold" style={{ color: accent }}>
                {currentStep.cumHours}h / {totalHours}h
              </div>
            </div>
            <div className="rounded-xl p-2.5 soft-surface">
              <div className="text-[10px] opacity-65">Since Meeting #1</div>
              <div className="mt-0.5 font-display text-sm font-bold">
                {currentStep.daysFromStart === 0 ? 'Day 1' : `+${currentStep.daysFromStart} days`}
              </div>
            </div>
          </div>

          <div className="pt-1">
            <div className="text-xs font-bold">Also on {formatShortDay(currentStep.block.date).label}</div>
            <div className="mt-2 space-y-1.5">
              {sameDayOtherBlocks.length === 0 ? (
                <p className="rounded-xl p-2.5 text-[11px] opacity-65 soft-surface">
                  No other events logged on {currentStep.block.date}.
                </p>
              ) : (
                sameDayOtherBlocks.map((sb) => {
                  const eff = getEffectiveInterval(sb);
                  const wasted = isWastedBlock(sb);
                  const sDom = domainMap.get(sb.domainId);
                  return (
                    <div
                      key={sb.id}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs soft-surface"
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
    </div>
  );
};
