import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  GitBranch,
  MapPin,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCorrelatedBlocksForBlock } from '../../engine/projectCorrelation';
import { getEffectiveInterval, isWastedBlock } from '../../engine/timeAudit';
import type { TimeBlock } from '../../types/models';
import {
  diffDays,
  formatDuration,
  formatMinutes,
  formatShortDay,
  getWeekDates,
} from '../../utils/dateUtils';

interface NodeGraphViewProps {
  weekBlocks: TimeBlock[];
  initialBlockId?: string | null;
  onEditBlock: (block: TimeBlock) => void;
}

interface PositionedBubble {
  block: TimeBlock;
  x: number;
  y: number;
  ring: 'center' | 'same_day' | 'past' | 'future';
  relationTag: string;
}

export const NodeGraphView: React.FC<NodeGraphViewProps> = ({
  weekBlocks,
  initialBlockId,
  onEditBlock,
}) => {
  const { domains, projects, weekStart } = useApp();
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);
  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);

  const sortedBlocks = useMemo(
    () =>
      [...weekBlocks]
        .filter((b) => b.reviewStatus !== 'missed')
        .sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin);
        }),
    [weekBlocks],
  );

  // Traversal chain of clicked block IDs: [originId, ..., currentId]
  const [trail, setTrail] = useState<string[]>(() => {
    if (initialBlockId && sortedBlocks.some((b) => b.id === initialBlockId)) {
      return [initialBlockId];
    }
    return sortedBlocks.length > 0 ? [sortedBlocks[Math.floor(sortedBlocks.length / 2)].id] : [];
  });

  const [zoom, setZoom] = useState(1);

  // Sync if persona/week changes or initialBlockId changes
  useEffect(() => {
    if (initialBlockId && sortedBlocks.some((b) => b.id === initialBlockId)) {
      setTrail((prev) => (prev[prev.length - 1] === initialBlockId ? prev : [initialBlockId]));
      return;
    }
    setTrail((prev) => {
      const valid = prev.filter((id) => sortedBlocks.some((b) => b.id === id));
      if (valid.length > 0) return valid;
      return sortedBlocks.length > 0 ? [sortedBlocks[Math.floor(sortedBlocks.length / 2)].id] : [];
    });
  }, [initialBlockId, sortedBlocks]);

  const currentBlock = useMemo(() => {
    const id = trail[trail.length - 1];
    return sortedBlocks.find((b) => b.id === id) ?? sortedBlocks[0] ?? null;
  }, [trail, sortedBlocks]);

  const originBlock = useMemo(() => {
    const id = trail[0];
    return sortedBlocks.find((b) => b.id === id) ?? currentBlock;
  }, [trail, sortedBlocks, currentBlock]);

  const correlation = useMemo(() => {
    if (!currentBlock) return null;
    return getCorrelatedBlocksForBlock(currentBlock, sortedBlocks, projects, domains);
  }, [currentBlock, sortedBlocks, projects, domains]);

  // Compute orbital bubble positions around center (480, 300)
  const { bubbles, centerX, centerY } = useMemo(() => {
    const cx = 480;
    const cy = 300;
    if (!currentBlock || !correlation) {
      return { bubbles: [] as PositionedBubble[], centerX: cx, centerY: cy };
    }

    const result: PositionedBubble[] = [
      { block: currentBlock, x: cx, y: cy, ring: 'center', relationTag: 'Focused Event' },
    ];

    const usedIds = new Set<string>([currentBlock.id]);

    // Inner ring: Same-day co-occurring bubbles
    const sameDay = correlation.sameDayBlocks.filter((b) => !usedIds.has(b.id));
    const innerRadius = 152;
    sameDay.forEach((b, idx) => {
      usedIds.add(b.id);
      const angle = (idx / Math.max(1, sameDay.length)) * Math.PI * 2 - Math.PI / 2;
      const currStart = currentBlock.actualStartMin ?? currentBlock.plannedStartMin;
      const bStart = b.actualStartMin ?? b.plannedStartMin;
      const relationTag = bStart < currStart ? 'Earlier same day' : 'Later same day';
      result.push({
        block: b,
        x: cx + Math.cos(angle) * innerRadius,
        y: cy + Math.sin(angle) * innerRadius,
        ring: 'same_day',
        relationTag,
      });
    });

    // Outer ring: Past events on LEFT arc, Future events on RIGHT arc
    const relatedOther = correlation.relatedBlocks.filter((b) => !usedIds.has(b.id));
    const pastEvents = relatedOther.filter(
      (b) =>
        b.date < currentBlock.date ||
        (b.date === currentBlock.date &&
          (b.actualStartMin ?? b.plannedStartMin) <
            (currentBlock.actualStartMin ?? currentBlock.plannedStartMin)),
    );
    const futureEvents = relatedOther.filter((b) => !pastEvents.includes(b));

    const outerRadiusX = 335;
    const outerRadiusY = 215;

    pastEvents.forEach((b, idx) => {
      usedIds.add(b.id);
      const spread = Math.PI * 0.72;
      const startAngle = Math.PI - spread / 2;
      const ratio = pastEvents.length === 1 ? 0.5 : idx / (pastEvents.length - 1);
      const angle = startAngle + ratio * spread;
      const dDelta = diffDays(b.date, currentBlock.date);
      result.push({
        block: b,
        x: cx + Math.cos(angle) * outerRadiusX,
        y: cy + Math.sin(angle) * outerRadiusY,
        ring: 'past',
        relationTag: dDelta > 0 ? `${dDelta}d earlier` : 'Past linked',
      });
    });

    futureEvents.forEach((b, idx) => {
      usedIds.add(b.id);
      const spread = Math.PI * 0.72;
      const startAngle = -spread / 2;
      const ratio = futureEvents.length === 1 ? 0.5 : idx / (futureEvents.length - 1);
      const angle = startAngle + ratio * spread;
      const dDelta = diffDays(currentBlock.date, b.date);
      result.push({
        block: b,
        x: cx + Math.cos(angle) * outerRadiusX,
        y: cy + Math.sin(angle) * outerRadiusY,
        ring: 'future',
        relationTag: dDelta > 0 ? `${dDelta}d later` : 'Next linked',
      });
    });

    return { bubbles: result, centerX: cx, centerY: cy };
  }, [currentBlock, correlation]);

  const handleSelectBubble = (blockId: string) => {
    setTrail((prev) => {
      if (prev[prev.length - 1] === blockId) return prev;
      return [...prev, blockId];
    });
  };

  const handleJumpTrailIndex = (index: number) => {
    setTrail((prev) => prev.slice(0, index + 1));
  };

  // Distance & direction readout from Origin to Current bubble on the Mini-Map
  const distanceInfo = useMemo(() => {
    if (!originBlock || !currentBlock) return null;
    const hops = Math.max(0, trail.length - 1);
    const dayDiff = diffDays(originBlock.date, currentBlock.date);
    const originMin = originBlock.actualStartMin ?? originBlock.plannedStartMin;
    const currMin = currentBlock.actualStartMin ?? currentBlock.plannedStartMin;
    const totalMinDiff = dayDiff * 1440 + (currMin - originMin);

    let directionLabel = 'At Starting Point';
    let dir: 'back' | 'forward' | 'same' = 'same';
    if (dayDiff < 0) {
      directionLabel = `${Math.abs(dayDiff)} day${Math.abs(dayDiff) > 1 ? 's' : ''} earlier`;
      dir = 'back';
    } else if (dayDiff > 0) {
      directionLabel = `${dayDiff} day${dayDiff > 1 ? 's' : ''} later`;
      dir = 'forward';
    } else if (totalMinDiff < 0) {
      directionLabel = `${formatDuration(Math.abs(totalMinDiff))} earlier same day`;
      dir = 'back';
    } else if (totalMinDiff > 0) {
      directionLabel = `${formatDuration(totalMinDiff)} later same day`;
      dir = 'forward';
    }

    return { hops, dayDiff, directionLabel, dir };
  }, [originBlock, currentBlock, trail]);

  // Mini-map coordinate projector (X = day 0..6, Y = hour 6..22)
  const projectMiniMap = (b: TimeBlock) => {
    const dayIdx = Math.max(0, weekDates.indexOf(b.date));
    const x = 18 + (dayIdx / 6) * 204;
    const startMin = b.actualStartMin ?? b.plannedStartMin;
    const clamped = Math.max(360, Math.min(1320, startMin));
    const y = 18 + ((clamped - 360) / (1320 - 360)) * 96;
    return { x, y };
  };

  if (!currentBlock) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl p-8 text-center glass-panel">
        <div>
          <Sparkles className="mx-auto mb-2 h-7 w-7 text-amber-500" />
          <p className="font-display text-base font-bold">No events in this week to map</p>
          <p className="mt-1 text-xs opacity-70">
            Select a sample profile above or add time blocks to explore the interactive Node Graph.
          </p>
        </div>
      </div>
    );
  }

  const trailBlocks = trail
    .map((id) => sortedBlocks.find((b) => b.id === id))
    .filter((b): b is TimeBlock => Boolean(b));

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-black/8 bg-[#f8f9fc] dark:border-white/10 dark:bg-[#181b22]">
      {/* Top Breadcrumb Trail Bar ("Link from one end to the other") */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-black/6 px-3.5 py-2 glass-panel dark:border-white/10">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-amber-300">
            <GitBranch className="h-3.5 w-3.5" />
            Path ({trailBlocks.length}):
          </span>
          {trailBlocks.map((tb, idx) => {
            const isLast = idx === trailBlocks.length - 1;
            const dom = domainMap.get(tb.domainId);
            return (
              <React.Fragment key={`${tb.id}_${idx}`}>
                {idx > 0 && <ArrowRight className="h-3 w-3 shrink-0 opacity-45" />}
                <button
                  onClick={() => handleJumpTrailIndex(idx)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                    isLast
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'soft-surface hover:bg-blue-500/15'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: isLast
                        ? '#ffffff'
                        : isWastedBlock(tb)
                          ? '#D95353'
                          : dom?.color ?? '#3B6FD8',
                    }}
                  />
                  <span className="max-w-[130px] truncate">{tb.title}</span>
                  <span className="opacity-75">({formatShortDay(tb.date).weekday})</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.12).toFixed(2))))}
            className="rounded-lg p-1.5 soft-surface hover:bg-black/10"
            title="Zoom Out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.12).toFixed(2))))}
            className="rounded-lg p-1.5 soft-surface hover:bg-black/10"
            title="Zoom In"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          {trail.length > 1 && (
            <button
              onClick={() => setTrail([currentBlock.id])}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold soft-surface hover:bg-black/10"
              title="Reset Trail to Current Bubble"
            >
              <RotateCcw className="h-3 w-3" /> Reset Trail
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive SVG Orbital Node Canvas */}
      <div className="relative flex-1 overflow-hidden">
        <svg
          viewBox="0 0 960 600"
          className="h-full w-full select-none"
          style={{ transform: `scale(${zoom})`, transition: 'transform 0.25s ease' }}
        >
          <defs>
            <marker id="arrow-past" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#3B6FD8" opacity="0.7" />
            </marker>
            <marker id="arrow-future" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#2D9B78" opacity="0.7" />
            </marker>
          </defs>

          {/* Subtle Orbital Guide Rings */}
          <circle
            cx={centerX}
            cy={centerY}
            r={152}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.1"
            strokeDasharray="5 5"
          />
          <ellipse
            cx={centerX}
            cy={centerY}
            rx={335}
            ry={215}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeDasharray="6 6"
          />

          {/* Orbital Ring Labels */}
          <text
            x={centerX}
            y={centerY - 162}
            textAnchor="middle"
            className="fill-current text-[10px] font-semibold uppercase tracking-widest opacity-45"
          >
            Same Day ({formatShortDay(currentBlock.date).label})
          </text>
          <text
            x={130}
            y={74}
            textAnchor="middle"
            className="fill-blue-600 text-[10px] font-bold uppercase tracking-widest opacity-70 dark:fill-blue-400"
          >
            ← Past Linked Events
          </text>
          <text
            x={830}
            y={74}
            textAnchor="middle"
            className="fill-emerald-600 text-[10px] font-bold uppercase tracking-widest opacity-70 dark:fill-emerald-400"
          >
            Next Linked Events →
          </text>

          {/* Connection Curves from Orbital Bubbles to Center */}
          {bubbles
            .filter((b) => b.ring !== 'center')
            .map((b) => {
              const isPast = b.ring === 'past';
              const isFuture = b.ring === 'future';
              const isInTrail = trail.includes(b.block.id);
              const mx = (b.x + centerX) / 2;
              const my = (b.y + centerY) / 2 - (b.ring === 'same_day' ? 14 : 26);

              const strokeColor = isInTrail
                ? '#D98A2B'
                : isPast
                  ? '#3B6FD8'
                  : isFuture
                    ? '#2D9B78'
                    : '#94a3b8';

              const dPath = isPast
                ? `M ${b.x} ${b.y} Q ${mx} ${my} ${centerX} ${centerY}`
                : `M ${centerX} ${centerY} Q ${mx} ${my} ${b.x} ${b.y}`;

              return (
                <path
                  key={`link_${b.block.id}`}
                  d={dPath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isInTrail ? 3 : b.ring === 'same_day' ? 1.6 : 2}
                  strokeOpacity={isInTrail ? 0.9 : b.ring === 'same_day' ? 0.45 : 0.6}
                  strokeDasharray={b.ring === 'same_day' ? '4 4' : undefined}
                  markerEnd={isPast ? 'url(#arrow-past)' : isFuture ? 'url(#arrow-future)' : undefined}
                />
              );
            })}

          {/* Interactive Event Bubbles */}
          {bubbles.map((b) => {
            const isCenter = b.ring === 'center';
            const dom = domainMap.get(b.block.domainId);
            const wasted = isWastedBlock(b.block);
            const accent = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
            const eff = getEffectiveInterval(b.block);
            const dur = Math.max(15, eff.end - eff.start);
            const r = isCenter ? 54 : b.ring === 'same_day' ? 36 : 42;
            const visited = trail.includes(b.block.id) && !isCenter;

            return (
              <g
                key={b.block.id}
                transform={`translate(${b.x}, ${b.y})`}
                onClick={() => (isCenter ? onEditBlock(b.block) : handleSelectBubble(b.block.id))}
                className="cursor-pointer transition-transform duration-200 hover:scale-105"
              >
                {/* Outer halo for center or visited bubbles */}
                {(isCenter || visited) && (
                  <circle
                    r={r + 8}
                    fill={isCenter ? accent : '#D98A2B'}
                    fillOpacity={isCenter ? 0.14 : 0.12}
                  />
                )}

                {/* Main Bubble */}
                <circle
                  r={r}
                  fill={isCenter ? accent : 'var(--bg-surface-strong)'}
                  stroke={visited ? '#D98A2B' : accent}
                  strokeWidth={isCenter ? 3 : visited ? 3 : 2.2}
                />

                {/* Relation tag pill above bubble */}
                {!isCenter && (
                  <text
                    y={-r - 7}
                    textAnchor="middle"
                    className="fill-current text-[9.5px] font-semibold opacity-70"
                  >
                    {b.relationTag}
                  </text>
                )}

                {/* Bubble Title (wrapped into 2 concise lines) */}
                <text
                  y={isCenter ? -6 : -3}
                  textAnchor="middle"
                  fill={isCenter ? '#ffffff' : 'currentColor'}
                  className={isCenter ? 'text-[11px] font-bold' : 'text-[10px] font-semibold'}
                >
                  {b.block.title.length > 16 ? `${b.block.title.slice(0, 15)}…` : b.block.title}
                </text>

                {/* Date & Duration sub-label */}
                <text
                  y={isCenter ? 12 : 11}
                  textAnchor="middle"
                  fill={isCenter ? '#ffffff' : 'currentColor'}
                  fillOpacity={isCenter ? 0.9 : 0.65}
                  className="text-[9px] font-medium"
                >
                  {formatShortDay(b.block.date).label} · {formatDuration(dur)}
                </text>

                {isCenter && (
                  <text
                    y={26}
                    textAnchor="middle"
                    fill="#ffffff"
                    fillOpacity={0.85}
                    className="text-[8.5px]"
                  >
                    {formatMinutes(eff.start)} – {formatMinutes(eff.end)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Bottom-Left Context Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 hidden max-w-xs rounded-xl px-3 py-2 text-[11px] glass-panel-strong sm:block">
          <div className="font-semibold text-blue-700 dark:text-amber-300">
            {correlation?.relationLabel}
          </div>
          <p className="mt-0.5 text-[10.5px] opacity-75">
            Click any circling bubble to jump to that event and extend your relationship chain. Click the center bubble to edit.
          </p>
        </div>

        {/* Bottom-Right Interactive Mini-Map with Direction & Distance */}
        <div className="absolute bottom-3 right-3 z-10 w-64 rounded-2xl p-3 shadow-xl glass-panel-strong">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold">
              <Compass className="h-3.5 w-3.5 text-blue-600 dark:text-amber-400" />
              Mini-Map & Direction
            </span>
            <span className="rounded-full bg-blue-600/12 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
              {distanceInfo?.hops ?? 0} hops
            </span>
          </div>

          {/* Direction & Distance Readout */}
          {distanceInfo && (
            <div className="mt-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold soft-surface">
              {distanceInfo.dir === 'back' && <ArrowLeft className="h-3.5 w-3.5 text-blue-600" />}
              {distanceInfo.dir === 'forward' && <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />}
              {distanceInfo.dir === 'same' && <MapPin className="h-3.5 w-3.5 text-amber-600" />}
              <span className="truncate">{distanceInfo.directionLabel}</span>
            </div>
          )}

          {/* Mini-Map SVG showing entire week + traversal path */}
          <svg viewBox="0 0 240 130" className="mt-2 h-28 w-full rounded-xl soft-surface">
            {/* Day column labels */}
            {weekDates.map((dk, idx) => (
              <g key={dk}>
                <line
                  x1={18 + (idx / 6) * 204}
                  y1={14}
                  x2={18 + (idx / 6) * 204}
                  y2={114}
                  stroke="currentColor"
                  strokeOpacity="0.09"
                />
                <text
                  x={18 + (idx / 6) * 204}
                  y={125}
                  textAnchor="middle"
                  className="fill-current text-[8px] opacity-55"
                >
                  {formatShortDay(dk).weekday.slice(0, 2)}
                </text>
              </g>
            ))}

            {/* All week events as map dots */}
            {sortedBlocks.map((b) => {
              const pt = projectMiniMap(b);
              const dom = domainMap.get(b.domainId);
              const isCurr = b.id === currentBlock.id;
              const isOrig = b.id === originBlock?.id;
              return (
                <circle
                  key={`mm_${b.id}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={isCurr ? 5 : isOrig ? 4.2 : 2.6}
                  fill={isWastedBlock(b) ? '#D95353' : dom?.color ?? '#3B6FD8'}
                  fillOpacity={isCurr || isOrig ? 1 : 0.4}
                  onClick={() => handleSelectBubble(b.id)}
                  className="cursor-pointer"
                />
              );
            })}

            {/* Highlighted Traversal Path Line across the Mini-Map */}
            {trailBlocks.length > 1 && (
              <polyline
                fill="none"
                stroke="#D98A2B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={trailBlocks
                  .map((b) => {
                    const pt = projectMiniMap(b);
                    return `${pt.x},${pt.y}`;
                  })
                  .join(' ')}
              />
            )}

            {/* Pulsing beacon on Current Position */}
            {(() => {
              const currPt = projectMiniMap(currentBlock);
              return (
                <circle
                  cx={currPt.x}
                  cy={currPt.y}
                  r="8"
                  fill="none"
                  stroke="#3B6FD8"
                  strokeWidth="1.5"
                  strokeOpacity="0.85"
                />
              );
            })()}
          </svg>
        </div>
      </div>
    </div>
  );
};
