import React, { useMemo, useState } from 'react';
import { Crosshair, Flame, Grid3X3, LayoutGrid, Network, Share2, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_PERSONAS } from '../../db/defaults';
import { getEffectiveInterval, isWastedBlock } from '../../engine/timeAudit';
import type { TimeBlock } from '../../types/models';
import { formatDuration, formatMinutes, formatShortDay, getWeekDates } from '../../utils/dateUtils';

type VisualMode = 'sankey' | 'hub_spoke' | 'heatmap' | 'treemap' | 'quadrant';

/* -------------------------------------------------------------------------- */
/* 1. SANKEY DIAGRAM: Waking Hours -> Category -> Life Domains -> Projects     */
/* -------------------------------------------------------------------------- */
const SankeyDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects, weekAudit } = useApp();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const data = useMemo(() => {
    const prodHrs = Math.max(0.1, Number((weekAudit.totalProductiveMinutes / 60).toFixed(1)));
    const wasteHrs = Number((weekAudit.totalWastedMinutes / 60).toFixed(1));
    const oppHrs = Number((weekAudit.totalOpportunityMinutes / 60).toFixed(1));
    const totalHrs = Math.max(1, Number((prodHrs + wasteHrs + oppHrs).toFixed(1)));

    const domainNodes = domains
      .map((d) => ({
        id: d.id,
        label: d.name,
        color: d.color,
        hours: Number(((weekAudit.domainMinutes[d.id] ?? 0) / 60).toFixed(1)),
      }))
      .filter((d) => d.hours > 0);

    const projectTotals = new Map<string, { id: string; label: string; domainId: string; color: string; hours: number }>();
    const domMap = new Map(domains.map((d) => [d.id, d]));

    for (const b of weekBlocks) {
      if (b.reviewStatus === 'missed' || isWastedBlock(b)) continue;
      const eff = getEffectiveInterval(b);
      const hrs = Math.max(0.1, (eff.end - eff.start) / 60);
      const proj = b.projectId ? projects.find((p) => p.id === b.projectId) : undefined;
      const key = proj ? proj.id : `unlinked_${b.domainId}`;
      const dom = domMap.get(b.domainId);
      const existing = projectTotals.get(key);
      if (existing) {
        existing.hours = Number((existing.hours + hrs).toFixed(1));
      } else {
        projectTotals.set(key, {
          id: key,
          label: proj ? proj.title : `${dom?.name ?? 'General'} (Ad-hoc)`,
          domainId: b.domainId,
          color: dom?.color ?? '#3B6FD8',
          hours: Number(hrs.toFixed(1)),
        });
      }
    }

    const projectNodes = Array.from(projectTotals.values()).sort((a, b) => b.hours - a.hours);

    return { totalHrs, prodHrs, wasteHrs, oppHrs, domainNodes, projectNodes };
  }, [domains, projects, weekAudit, weekBlocks]);

  // Layout constants
  const W = 960;
  const H = 430;
  const topPad = 36;
  const usableH = H - 64;
  const colX = [36, 260, 520, 760];
  const nodeW = 18;

  const scaleH = (hrs: number, total: number) => Math.max(14, (hrs / Math.max(1, total)) * (usableH - 36));

  // Column 1: Total Waking Time
  const c1 = { x: colX[0], y: topPad, h: usableH - 12, label: 'Weekly Waking Time', hours: data.totalHrs, color: '#334155' };

  // Column 2: Focused / Drift / Opportunity
  const c2Raw = [
    { id: 'c2_prod', label: 'Focused Time', hours: data.prodHrs, color: '#3B6FD8' },
    ...(data.wasteHrs > 0 ? [{ id: 'c2_waste', label: 'Distraction / Drift', hours: data.wasteHrs, color: '#D95353' }] : []),
    ...(data.oppHrs > 0 ? [{ id: 'c2_opp', label: 'Open Opportunity', hours: data.oppHrs, color: '#2A9DB0' }] : []),
  ];
  let cursorY = topPad;
  const c2 = c2Raw.map((n) => {
    const h = scaleH(n.hours, data.totalHrs);
    const item = { ...n, x: colX[1], y: cursorY, h };
    cursorY += h + 14;
    return item;
  });

  // Column 3: Life Domains (fed from Focused Time)
  const totalDomHrs = Math.max(1, data.domainNodes.reduce((s, d) => s + d.hours, 0));
  let domY = topPad;
  const c3 = data.domainNodes.map((d) => {
    const h = Math.max(18, (d.hours / totalDomHrs) * (usableH - 50));
    const item = { ...d, x: colX[2], y: domY, h };
    domY += h + 12;
    return item;
  });

  // Column 4: Projects (fed from Life Domains)
  const totalProjHrs = Math.max(1, data.projectNodes.reduce((s, p) => s + p.hours, 0));
  let projY = topPad;
  const c4 = data.projectNodes.slice(0, 7).map((p) => {
    const h = Math.max(16, (p.hours / totalProjHrs) * (usableH - 70));
    const item = { ...p, x: colX[3], y: projY, h };
    projY += h + 10;
    return item;
  });

  const makeRibbon = (x1: number, y1Top: number, y1Bot: number, x2: number, y2Top: number, y2Bot: number) => {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1Top} C ${mx} ${y1Top}, ${mx} ${y2Top}, ${x2} ${y2Top} L ${x2} ${y2Bot} C ${mx} ${y2Bot}, ${mx} ${y1Bot}, ${x1} ${y1Bot} Z`;
  };

  // Compute ribbon coordinates C1 -> C2
  let c1Cursor = c1.y;
  const links12 = c2.map((target) => {
    const sliceH = (target.hours / data.totalHrs) * c1.h;
    const d = makeRibbon(c1.x + nodeW, c1Cursor, c1Cursor + sliceH, target.x, target.y, target.y + target.h);
    c1Cursor += sliceH;
    return { key: `12_${target.id}`, d, color: target.color, label: `${target.label}: ${target.hours}h` };
  });

  // Compute ribbon coordinates C2 (Focused) -> C3 (Domains)
  const c2Prod = c2[0];
  let c2ProdCursor = c2Prod.y;
  const links23 = c3.map((dom) => {
    const sliceH = (dom.hours / totalDomHrs) * c2Prod.h;
    const d = makeRibbon(c2Prod.x + nodeW, c2ProdCursor, c2ProdCursor + sliceH, dom.x, dom.y, dom.y + dom.h);
    c2ProdCursor += sliceH;
    return { key: `23_${dom.id}`, d, color: dom.color, label: `${dom.label}: ${dom.hours}h` };
  });

  // Compute ribbon coordinates C3 (Domains) -> C4 (Projects)
  const domCursorMap = new Map(c3.map((d) => [d.id, d.y]));
  const links34 = c4
    .map((proj) => {
      const domNode = c3.find((d) => d.id === proj.domainId);
      if (!domNode) return null;
      const curY = domCursorMap.get(domNode.id) ?? domNode.y;
      const sliceH = Math.min(domNode.y + domNode.h - curY, (proj.hours / Math.max(0.1, domNode.hours)) * domNode.h);
      domCursorMap.set(domNode.id, curY + Math.max(4, sliceH));
      const d = makeRibbon(domNode.x + nodeW, curY, curY + Math.max(4, sliceH), proj.x, proj.y, proj.y + proj.h);
      return { key: `34_${proj.id}`, d, color: proj.color, label: `${proj.label}: ${proj.hours}h` };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="opacity-75">
          Traces your total weekly hours from <strong>Waking Time → Allocation → Life Domains → Projects</strong>. Hover any flow ribbon to highlight.
        </span>
        {hoveredKey && (
          <span className="rounded-full bg-blue-600/12 px-3 py-1 font-semibold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
            {hoveredKey}
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl p-3 soft-surface">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[420px] min-w-[780px] w-full">
          {/* Column Headers */}
          {[
            { x: colX[0], text: '1. Total Time' },
            { x: colX[1], text: '2. Time Allocation' },
            { x: colX[2], text: '3. Life Domains' },
            { x: colX[3], text: '4. Projects & Outcomes' },
          ].map((hdr) => (
            <text
              key={hdr.text}
              x={hdr.x}
              y={18}
              className="fill-current text-[11px] font-bold uppercase tracking-wider opacity-60"
            >
              {hdr.text}
            </text>
          ))}

          {/* Ribbons */}
          {[...links12, ...links23, ...links34].map((lk) => {
            const isHovered = hoveredKey === lk.label;
            return (
              <path
                key={lk.key}
                d={lk.d}
                fill={lk.color}
                fillOpacity={hoveredKey ? (isHovered ? 0.55 : 0.1) : 0.28}
                onMouseEnter={() => setHoveredKey(lk.label)}
                onMouseLeave={() => setHoveredKey(null)}
                className="cursor-pointer transition-opacity duration-200"
              />
            );
          })}

          {/* Column 1 Node */}
          <rect x={c1.x} y={c1.y} width={nodeW} height={c1.h} rx={5} fill={c1.color} />
          <text x={c1.x + nodeW + 8} y={c1.y + c1.h / 2 - 4} className="fill-current text-[11px] font-bold">
            {c1.hours}h
          </text>
          <text x={c1.x + nodeW + 8} y={c1.y + c1.h / 2 + 10} className="fill-current text-[10px] opacity-65">
            Waking Window
          </text>

          {/* Column 2 Nodes */}
          {c2.map((n) => (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={nodeW} height={n.h} rx={5} fill={n.color} />
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 - 2} className="fill-current text-[11px] font-bold">
                {n.label}
              </text>
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 + 12} className="fill-current text-[10px] opacity-65">
                {n.hours}h ({Math.round((n.hours / data.totalHrs) * 100)}%)
              </text>
            </g>
          ))}

          {/* Column 3 Nodes */}
          {c3.map((n) => (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={nodeW} height={n.h} rx={5} fill={n.color} />
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 - 2} className="fill-current text-[11px] font-bold">
                {n.label}
              </text>
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 + 11} className="fill-current text-[10px] opacity-65">
                {n.hours}h
              </text>
            </g>
          ))}

          {/* Column 4 Nodes */}
          {c4.map((n) => (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={nodeW} height={n.h} rx={5} fill={n.color} />
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 - 1} className="fill-current text-[10.5px] font-semibold">
                {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
              </text>
              <text x={n.x + nodeW + 8} y={n.y + n.h / 2 + 11} className="fill-current text-[9.5px] opacity-65">
                {n.hours}h
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. HUB & SPOKE DIAGRAM: Enlarged Studio-Grade Radial Medallion Map         */
/* -------------------------------------------------------------------------- */
const HubAndSpokeDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects, weekAudit } = useApp();
  const [hubTarget, setHubTarget] = useState<{ type: 'week' | 'domain' | 'project'; id: string }>({
    type: 'week',
    id: 'week',
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const W = 1120;
  const H = 660;
  const cx = W / 2;
  const cy = H / 2;

  const { hubLabel, hubSub, hubBadge, hubColor, spokes } = useMemo(() => {
    if (hubTarget.type === 'domain') {
      const dom = domains.find((d) => d.id === hubTarget.id);
      const domBlocks = weekBlocks.filter(
        (b) => b.domainId === hubTarget.id && b.reviewStatus !== 'missed' && !isWastedBlock(b),
      );
      const domHrs = Number(((weekAudit.domainMinutes[hubTarget.id] ?? 0) / 60).toFixed(1));

      const spokeItems = domBlocks.map((b) => {
        const eff = getEffectiveInterval(b);
        const hrs = Number(((eff.end - eff.start) / 60).toFixed(1));
        return {
          id: b.id,
          label: b.title,
          sub: formatShortDay(b.date).label,
          hours: hrs,
          pct: Math.min(100, Math.round((hrs / Math.max(0.5, domHrs)) * 100)),
          color: dom?.color ?? '#3B6FD8',
          nextTarget: b.projectId ? ({ type: 'project', id: b.projectId } as const) : null,
        };
      });

      return {
        hubLabel: dom?.name ?? 'Domain',
        hubSub: `${domHrs}h invested`,
        hubBadge: `${domBlocks.length} sessions`,
        hubColor: dom?.color ?? '#3B6FD8',
        spokes: spokeItems,
      };
    }

    if (hubTarget.type === 'project') {
      const proj = projects.find((p) => p.id === hubTarget.id);
      const dom = domains.find((d) => d.id === proj?.domainId);
      const projBlocks = weekBlocks.filter((b) => b.projectId === hubTarget.id && b.reviewStatus !== 'missed');
      const totalH = projBlocks.reduce((s, b) => {
        const eff = getEffectiveInterval(b);
        return s + (eff.end - eff.start) / 60;
      }, 0);

      return {
        hubLabel: proj?.title ?? 'Project',
        hubSub: `${totalH.toFixed(1)}h / ${proj?.targetHours ?? 10}h`,
        hubBadge: `${projBlocks.length} sessions`,
        hubColor: dom?.color ?? '#3B6FD8',
        spokes: projBlocks.map((b) => {
          const eff = getEffectiveInterval(b);
          const hrs = Number(((eff.end - eff.start) / 60).toFixed(1));
          return {
            id: b.id,
            label: b.title,
            sub: formatShortDay(b.date).label,
            hours: hrs,
            pct: Math.min(100, Math.round((hrs / Math.max(0.5, totalH)) * 100)),
            color: dom?.color ?? '#3B6FD8',
            nextTarget: null,
          };
        }),
      };
    }

    const totalProdH = Number((weekAudit.totalProductiveMinutes / 60).toFixed(1));
    const wasteH = Number((weekAudit.totalWastedMinutes / 60).toFixed(1));
    const domSpokes: Array<{
      id: string;
      label: string;
      sub: string;
      hours: number;
      pct: number;
      color: string;
      nextTarget: { type: 'domain'; id: string } | null;
    }> = domains.map((d) => {
      const hrs = Number(((weekAudit.domainMinutes[d.id] ?? 0) / 60).toFixed(1));
      const pct = d.weeklyTargetHours > 0 ? Math.min(100, Math.round((hrs / d.weeklyTargetHours) * 100)) : 50;
      return {
        id: d.id,
        label: d.name,
        sub: `Target ${d.weeklyTargetHours}h`,
        hours: hrs,
        pct,
        color: d.color,
        nextTarget: { type: 'domain', id: d.id },
      };
    });

    if (wasteH > 0) {
      domSpokes.push({
        id: 'wasted',
        label: 'Distraction / Drift',
        sub: 'Time leaked',
        hours: wasteH,
        pct: Math.min(100, Math.round((wasteH / Math.max(1, totalProdH + wasteH)) * 100)),
        color: '#D95353',
        nextTarget: null,
      });
    }

    return {
      hubLabel: 'My Week',
      hubSub: `${totalProdH}h Focused`,
      hubBadge: `Focus Score ${weekAudit.averageFocusScore}/100`,
      hubColor: '#3B6FD8',
      spokes: domSpokes,
    };
  }, [hubTarget, domains, projects, weekAudit, weekBlocks]);

  const maxSpokeH = Math.max(1, ...spokes.map((s) => s.hours));
  const rx = spokes.length > 6 ? 375 : 340;
  const ry = spokes.length > 6 ? 235 : 220;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="opacity-75">
          <strong>Enlarged Hub & Spoke View:</strong> Curved spoke thickness reflects hours invested; outer rings show progress toward weekly targets. Click any Domain medallion to drill in.
        </span>
        {hubTarget.type !== 'week' && (
          <button
            onClick={() => setHubTarget({ type: 'week', id: 'week' })}
            className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-500"
          >
            ← Back to Full Week Hub
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl bg-gradient-to-b from-slate-50/80 to-white/60 p-2 dark:from-slate-900/50 dark:to-slate-900/20">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[64vh] min-h-[540px] min-w-[760px] w-full select-none">
          <defs>
            <filter id="hubShadow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#0f172a" floodOpacity="0.12" />
            </filter>
            <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={hubColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={hubColor} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Concentric Architectural Halo Rings */}
          <circle cx={cx} cy={cy} r={295} fill="url(#hubGlow)" />
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="currentColor" strokeOpacity="0.09" strokeDasharray="6 6" />
          <ellipse cx={cx} cy={cy} rx={rx * 0.56} ry={ry * 0.56} fill="none" stroke="currentColor" strokeOpacity="0.06" />

          {/* Curved Tapered Spokes + Midpoint Hour Badges */}
          {spokes.map((sp, idx) => {
            const angle = (idx / Math.max(1, spokes.length)) * Math.PI * 2 - Math.PI / 2;
            const sx = cx + Math.cos(angle) * rx;
            const sy = cy + Math.sin(angle) * ry;
            const perpAngle = angle + Math.PI / 2;
            const bend = 26;
            const mx = (cx + sx) / 2 + Math.cos(perpAngle) * bend;
            const my = (cy + sy) / 2 + Math.sin(perpAngle) * bend;

            const isHov = hoveredId === sp.id;
            const muted = hoveredId !== null && !isHov;
            const strokeW = 3 + (sp.hours / maxSpokeH) * 11;

            const badgeX = 0.25 * cx + 0.5 * mx + 0.25 * sx;
            const badgeY = 0.25 * cy + 0.5 * my + 0.25 * sy;

            const spokeRadius = spokes.length > 6 ? 50 : 62;
            const circ = 2 * Math.PI * (spokeRadius - 4);
            const dashOffset = circ * (1 - sp.pct / 100);

            return (
              <g
                key={sp.id}
                onMouseEnter={() => setHoveredId(sp.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => sp.nextTarget && setHubTarget(sp.nextTarget)}
                className={sp.nextTarget ? 'cursor-pointer' : ''}
                style={{ opacity: muted ? 0.35 : 1, transition: 'opacity 0.2s ease' }}
              >
                {/* Curved Spoke */}
                <path
                  d={`M ${cx} ${cy} Q ${mx} ${my} ${sx} ${sy}`}
                  fill="none"
                  stroke={sp.color}
                  strokeWidth={isHov ? strokeW + 2.5 : strokeW}
                  strokeOpacity={isHov ? 0.65 : 0.32}
                  strokeLinecap="round"
                />

                {/* Inline Hour Pill on Spoke */}
                <g transform={`translate(${badgeX}, ${badgeY})`}>
                  <rect
                    x={-26}
                    y={-12}
                    width={52}
                    height={24}
                    rx={12}
                    fill="var(--bg-surface-strong)"
                    stroke={sp.color}
                    strokeWidth={1.6}
                  />
                  <text y={4} textAnchor="middle" fill={sp.color} className="text-[11px] font-bold">
                    {sp.hours}h
                  </text>
                </g>

                {/* Floating Ceramic Spoke Medallion */}
                <g transform={`translate(${sx}, ${sy})`} filter="url(#hubShadow)">
                  <circle
                    r={isHov ? spokeRadius + 4 : spokeRadius}
                    fill="var(--bg-surface-strong)"
                    stroke="var(--border-glass)"
                    strokeWidth={1.5}
                  />
                  {/* Circular Progress Arc */}
                  <circle
                    r={spokeRadius - 4}
                    fill="none"
                    stroke={sp.color}
                    strokeOpacity={0.16}
                    strokeWidth={5}
                  />
                  <circle
                    r={spokeRadius - 4}
                    fill="none"
                    stroke={sp.color}
                    strokeWidth={5}
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                    transform="rotate(-90)"
                  />

                  <text y={-8} textAnchor="middle" className="fill-current text-[12.5px] font-bold">
                    {sp.label.length > 16 ? `${sp.label.slice(0, 15)}…` : sp.label}
                  </text>
                  <text y={10} textAnchor="middle" fill={sp.color} className="text-[13px] font-extrabold">
                    {sp.hours}h · {sp.pct}%
                  </text>
                  <text y={26} textAnchor="middle" className="fill-current text-[10px] opacity-65">
                    {sp.nextTarget ? `${sp.sub} · Drill in →` : sp.sub}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Enlarged Center Hub Medallion */}
          <g
            transform={`translate(${cx}, ${cy})`}
            onClick={() => setHubTarget({ type: 'week', id: 'week' })}
            className="cursor-pointer"
            filter="url(#hubShadow)"
          >
            <circle r={92} fill={hubColor} fillOpacity={0.14} />
            <circle r={78} fill={hubColor} stroke="#ffffff" strokeWidth={4} />
            <text y={-14} textAnchor="middle" fill="#ffffff" className="text-[17px] font-extrabold">
              {hubLabel.length > 15 ? `${hubLabel.slice(0, 14)}…` : hubLabel}
            </text>
            <text y={10} textAnchor="middle" fill="#ffffff" fillOpacity={0.95} className="text-[14px] font-bold">
              {hubSub}
            </text>
            <rect x={-52} y={20} width={104} height={20} rx={10} fill="#ffffff" fillOpacity={0.2} />
            <text y={33} textAnchor="middle" fill="#ffffff" className="text-[10px] font-semibold">
              {hubBadge}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. TIME HEAT MAP: 7 Days x Hourly Matrix (Productive / Drift / Open)       */
/* -------------------------------------------------------------------------- */
const TimeHeatMap: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, settings, weekStart } = useApp();
  const [hoveredCell, setHoveredCell] = useState<{
    dayLabel: string;
    hourLabel: string;
    block?: TimeBlock;
    domainName?: string;
  } | null>(null);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = settings.dayStartHour; h < settings.dayEndHour; h++) list.push(h);
    return list;
  }, [settings.dayStartHour, settings.dayEndHour]);

  // For each (date, hour), find the overlapping block and coverage ratio (0..1)
  const getCellData = (date: string, hour: number) => {
    const hStart = hour * 60;
    const hEnd = (hour + 1) * 60;
    let bestBlock: TimeBlock | undefined;
    let maxOverlap = 0;

    for (const b of weekBlocks) {
      if (b.date !== date || b.reviewStatus === 'missed') continue;
      const eff = getEffectiveInterval(b);
      const overlap = Math.max(0, Math.min(hEnd, eff.end) - Math.max(hStart, eff.start));
      if (overlap > maxOverlap) {
        maxOverlap = overlap;
        bestBlock = b;
      }
    }

    return { block: bestBlock, intensity: maxOverlap / 60 };
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#3B6FD8]" /> Deep Focus (High)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#2D9B78]" /> Fitness / Health
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#D95353]" /> Distraction / Drift
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-teal-500/40 bg-teal-500/10" /> Open Opportunity
          </span>
        </div>

        <div className="min-h-[24px] text-xs font-semibold text-blue-700 dark:text-amber-300">
          {hoveredCell ? (
            hoveredCell.block ? (
              <span>
                {hoveredCell.dayLabel} {hoveredCell.hourLabel} — {hoveredCell.block.title} ({hoveredCell.domainName})
              </span>
            ) : (
              <span className="text-teal-700 dark:text-teal-300">
                {hoveredCell.dayLabel} {hoveredCell.hourLabel} — Open Opportunity Slot
              </span>
            )
          ) : (
            <span className="opacity-55">Hover any hour cell to inspect</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl p-4 soft-surface">
        <div className="min-w-[680px]">
          {/* Hour Headers */}
          <div
            className="mb-1.5 grid items-center gap-1 text-[10px] font-semibold opacity-65"
            style={{ gridTemplateColumns: `82px repeat(${hours.length}, minmax(0, 1fr))` }}
          >
            <span>Day / Hour</span>
            {hours.map((h) => (
              <span key={h} className="text-center">
                {String(h).padStart(2, '0')}
              </span>
            ))}
          </div>

          {/* 7 Day Rows */}
          <div className="space-y-1.5">
            {weekDates.map((dk) => {
              const dayInfo = formatShortDay(dk);
              return (
                <div
                  key={dk}
                  className="grid items-center gap-1"
                  style={{ gridTemplateColumns: `82px repeat(${hours.length}, minmax(0, 1fr))` }}
                >
                  <span className="text-xs font-bold">{dayInfo.label}</span>
                  {hours.map((h) => {
                    const { block, intensity } = getCellData(dk, h);
                    const wasted = block ? isWastedBlock(block) : false;
                    const dom = block ? domainMap.get(block.domainId) : undefined;
                    const bgColor = block
                      ? wasted
                        ? '#D95353'
                        : dom?.color ?? '#3B6FD8'
                      : undefined;

                    return (
                      <div
                        key={`${dk}_${h}`}
                        onMouseEnter={() =>
                          setHoveredCell({
                            dayLabel: dayInfo.label,
                            hourLabel: formatMinutes(h * 60),
                            block,
                            domainName: wasted ? 'Distraction / Drift' : dom?.name ?? 'General',
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className="h-9 rounded-lg border border-black/5 transition-transform hover:scale-105 dark:border-white/5"
                        style={
                          bgColor
                            ? { backgroundColor: bgColor, opacity: Math.max(0.38, Math.min(1, intensity + 0.18)) }
                            : { backgroundColor: 'rgba(42, 157, 176, 0.09)' }
                        }
                        title={
                          block
                            ? `${block.title} (${formatDuration(
                                getEffectiveInterval(block).end - getEffectiveInterval(block).start,
                              )})`
                            : 'Open Opportunity'
                        }
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. TREE MAP: Hierarchical Proportional Rectangles (Domains -> Activities)  */
/* -------------------------------------------------------------------------- */
interface TreeRect {
  id: string;
  label: string;
  sub: string;
  color: string;
  hours: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutSliceDice(
  items: Array<{ id: string; label: string; sub: string; color: string; hours: number }>,
  x: number,
  y: number,
  w: number,
  h: number,
): TreeRect[] {
  const sorted = [...items].filter((i) => i.hours > 0).sort((a, b) => b.hours - a.hours);
  const total = sorted.reduce((s, i) => s + i.hours, 0);
  if (total <= 0 || sorted.length === 0) return [];

  const rects: TreeRect[] = [];
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;
  let rem = total;

  for (const item of sorted) {
    const ratio = item.hours / rem;
    if (rw >= rh) {
      const sliceW = rw * ratio;
      rects.push({ ...item, x: rx, y: ry, w: sliceW, h: rh });
      rx += sliceW;
      rw -= sliceW;
    } else {
      const sliceH = rh * ratio;
      rects.push({ ...item, x: rx, y: ry, w: rw, h: sliceH });
      ry += sliceH;
      rh -= sliceH;
    }
    rem -= item.hours;
  }
  return rects;
}

const TreeMapDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects } = useApp();
  const [hovered, setHovered] = useState<TreeRect | null>(null);

  const rects = useMemo(() => {
    const domMap = new Map(domains.map((d) => [d.id, d]));
    const groups = new Map<
      string,
      { id: string; label: string; sub: string; color: string; hours: number }
    >();

    for (const b of weekBlocks) {
      if (b.reviewStatus === 'missed') continue;
      const eff = getEffectiveInterval(b);
      const hrs = Math.max(0.1, (eff.end - eff.start) / 60);
      const wasted = isWastedBlock(b);
      const dom = domMap.get(b.domainId);
      const proj = b.projectId ? projects.find((p) => p.id === b.projectId) : undefined;

      const key = wasted ? `wasted_${b.title}` : proj ? `proj_${proj.id}` : `dom_${b.domainId}_${b.title}`;
      const existing = groups.get(key);
      if (existing) {
        existing.hours = Number((existing.hours + hrs).toFixed(1));
      } else {
        groups.set(key, {
          id: key,
          label: wasted ? b.title : proj ? proj.title : b.title,
          sub: wasted ? 'Distraction / Drift' : dom?.name ?? 'General',
          color: wasted ? '#D95353' : dom?.color ?? '#3B6FD8',
          hours: Number(hrs.toFixed(1)),
        });
      }
    }

    return layoutSliceDice(Array.from(groups.values()), 8, 8, 904, 404);
  }, [weekBlocks, domains, projects]);

  const totalHours = useMemo(
    () => Number(rects.reduce((s, r) => s + r.hours, 0).toFixed(1)),
    [rects],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="opacity-75">
          Area of each tile represents its exact share of your <strong>{totalHours}h</strong> logged this week.
        </span>
        {hovered && (
          <span className="rounded-full bg-blue-600/12 px-3 py-1 font-semibold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
            {hovered.label} · {hovered.hours}h ({Math.round((hovered.hours / Math.max(1, totalHours)) * 100)}%) · {hovered.sub}
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl p-2 soft-surface">
        <svg viewBox="0 0 920 420" className="h-[420px] min-w-[680px] w-full select-none">
          {rects.map((r) => {
            const pct = Math.round((r.hours / Math.max(1, totalHours)) * 100);
            const showFullText = r.w > 95 && r.h > 56;
            const showCompactText = !showFullText && r.w > 54 && r.h > 32;
            return (
              <g
                key={r.id}
                onMouseEnter={() => setHovered(r)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                <rect
                  x={r.x + 2}
                  y={r.y + 2}
                  width={Math.max(4, r.w - 4)}
                  height={Math.max(4, r.h - 4)}
                  rx={10}
                  fill={r.color}
                  fillOpacity={hovered && hovered.id !== r.id ? 0.55 : 0.9}
                  stroke="var(--bg-canvas)"
                  strokeWidth={2}
                />
                {showFullText && (
                  <>
                    <text x={r.x + 12} y={r.y + 24} fill="#ffffff" className="text-[12px] font-bold">
                      {r.label.length > Math.floor(r.w / 8)
                        ? `${r.label.slice(0, Math.max(6, Math.floor(r.w / 8) - 1))}…`
                        : r.label}
                    </text>
                    <text x={r.x + 12} y={r.y + 41} fill="#ffffff" fillOpacity={0.9} className="text-[11px] font-semibold">
                      {r.hours}h ({pct}%)
                    </text>
                    {r.h > 74 && (
                      <text x={r.x + 12} y={r.y + 57} fill="#ffffff" fillOpacity={0.78} className="text-[10px]">
                        {r.sub}
                      </text>
                    )}
                  </>
                )}
                {showCompactText && (
                  <text
                    x={r.x + r.w / 2}
                    y={r.y + r.h / 2 + 4}
                    textAnchor="middle"
                    fill="#ffffff"
                    className="text-[10px] font-bold"
                  >
                    {r.hours}h
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. QUADRANT ANALYSIS: Strategic Value / Impact vs. Time Invested           */
/* -------------------------------------------------------------------------- */
const QuadrantAnalysisDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects } = useApp();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const points = useMemo(() => {
    const domMap = new Map(domains.map((d) => [d.id, d]));
    const items = new Map<
      string,
      { id: string; label: string; color: string; hours: number; valueScore: number; category: string }
    >();

    for (const b of weekBlocks) {
      if (b.reviewStatus === 'missed') continue;
      const eff = getEffectiveInterval(b);
      const hrs = Math.max(0.2, (eff.end - eff.start) / 60);
      const wasted = isWastedBlock(b);
      const dom = domMap.get(b.domainId);
      const proj = b.projectId ? projects.find((p) => p.id === b.projectId) : undefined;

      const key = wasted ? `w_${b.title}` : proj ? `p_${proj.id}` : `b_${b.title}`;
      const baseValue = wasted
        ? 15
        : proj
          ? 82
          : b.reviewStatus === 'done'
            ? 68
            : b.kind === 'break'
              ? 42
              : 62;

      const existing = items.get(key);
      if (existing) {
        existing.hours = Number((existing.hours + hrs).toFixed(1));
      } else {
        items.set(key, {
          id: key,
          label: wasted ? b.title : proj ? proj.title : b.title,
          color: wasted ? '#D95353' : dom?.color ?? '#3B6FD8',
          hours: Number(hrs.toFixed(1)),
          valueScore: baseValue,
          category: wasted ? 'Distraction / Drift' : proj ? 'Strategic Project' : dom?.name ?? 'Activity',
        });
      }
    }

    return Array.from(items.values());
  }, [weekBlocks, domains, projects]);

  const maxHours = Math.max(4, ...points.map((p) => p.hours));
  const hoveredPt = points.find((p) => p.id === hoveredId) ?? null;

  // Chart box: left=70, right=850, top=40, bottom=380
  const x0 = 70;
  const x1 = 850;
  const y0 = 40;
  const y1 = 380;
  const midX = (x0 + x1) / 2;
  const midY = (y0 + y1) / 2;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="opacity-75">
          Plots every project & activity by <strong>Time Invested (X)</strong> vs. <strong>Strategic Value (Y)</strong> so you know what to protect, scale, or cut.
        </span>
        {hoveredPt && (
          <span className="rounded-full bg-blue-600/12 px-3 py-1 font-semibold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
            {hoveredPt.label} · {hoveredPt.hours}h · Value {hoveredPt.valueScore}/100 ({hoveredPt.category})
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl p-2 soft-surface">
        <svg viewBox="0 0 920 430" className="h-[420px] min-w-[680px] w-full select-none">
          {/* 4 Soft Quadrant Backgrounds */}
          <rect x={x0} y={y0} width={midX - x0} height={midY - y0} fill="#2A9DB0" fillOpacity={0.07} />
          <rect x={midX} y={y0} width={x1 - midX} height={midY - y0} fill="#2D9B78" fillOpacity={0.09} />
          <rect x={x0} y={midY} width={midX - x0} height={y1 - midY} fill="#94a3b8" fillOpacity={0.06} />
          <rect x={midX} y={midY} width={x1 - midX} height={y1 - midY} fill="#D95353" fillOpacity={0.08} />

          {/* Quadrant Divider Lines */}
          <line x1={midX} y1={y0} x2={midX} y2={y1} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="5 5" />
          <line x1={x0} y1={midY} x2={x1} y2={midY} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="5 5" />
          <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="currentColor" strokeOpacity="0.14" rx={8} />

          {/* Quadrant Corner Titles */}
          <text x={x0 + 12} y={y0 + 20} className="fill-teal-700 text-[11px] font-bold dark:fill-teal-300">
            Q2: UNDER-INVESTED OPPORTUNITIES (High Value · Low Time)
          </text>
          <text x={x1 - 12} y={y0 + 20} textAnchor="end" className="fill-emerald-700 text-[11px] font-bold dark:fill-emerald-300">
            Q1: CORE DRIVERS (High Value · High Time)
          </text>
          <text x={x0 + 12} y={y1 - 12} className="fill-current text-[11px] font-semibold opacity-55">
            Q4: MAINTENANCE / BATCH (Low Value · Low Time)
          </text>
          <text x={x1 - 12} y={y1 - 12} textAnchor="end" className="fill-rose-700 text-[11px] font-bold dark:fill-rose-300">
            Q3: TIME DRAINS / CUT OR AUTOMATE (Low Value · High Time)
          </text>

          {/* Axis Labels */}
          <text x={midX} y={412} textAnchor="middle" className="fill-current text-[11px] font-bold opacity-70">
            Time Invested This Week (0h → {maxHours}h) →
          </text>
          <text
            x={24}
            y={midY}
            textAnchor="middle"
            transform={`rotate(-90 24 ${midY})`}
            className="fill-current text-[11px] font-bold opacity-70"
          >
            Strategic Value & Focus Alignment →
          </text>

          {/* Plotted Activity Bubbles */}
          {points.map((pt, idx) => {
            const px = x0 + 36 + (pt.hours / maxHours) * (x1 - x0 - 72);
            // Small deterministic jitter so identical-score items never overlap completely
            const jitterY = ((idx % 3) - 1) * 14;
            const py = y1 - 24 - (pt.valueScore / 100) * (y1 - y0 - 48) + jitterY;
            const r = Math.min(26, Math.max(11, 9 + pt.hours * 1.9));
            const isHov = hoveredId === pt.id;

            return (
              <g
                key={pt.id}
                transform={`translate(${px}, ${py})`}
                onMouseEnter={() => setHoveredId(pt.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer"
              >
                <circle
                  r={isHov ? r + 4 : r}
                  fill={pt.color}
                  fillOpacity={0.85}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <text
                  y={-r - 6}
                  textAnchor="middle"
                  className="fill-current text-[10px] font-semibold"
                >
                  {pt.label.length > 18 ? `${pt.label.slice(0, 17)}…` : pt.label}
                </text>
                <text y={3} textAnchor="middle" fill="#ffffff" className="text-[9px] font-bold">
                  {pt.hours}h
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MAIN VISUAL MAPS CONTAINER                                                 */
/* -------------------------------------------------------------------------- */
export const VisualMapsView: React.FC = () => {
  const { blocks, weekStart, activePersona, loadPersona } = useApp();
  const [mode, setMode] = useState<VisualMode>('hub_spoke');

  const weekDates = useMemo(() => new Set(getWeekDates(weekStart)), [weekStart]);
  const weekBlocks = useMemo(() => blocks.filter((b) => weekDates.has(b.date)), [blocks, weekDates]);

  const LAYOUT_CARDS = [
    { id: 'hub_spoke', label: 'Hub & Spoke', sub: 'Radial focus & drill-in', icon: Network },
    { id: 'sankey', label: 'Sankey Flow', sub: 'Waking → Domain → Project', icon: Share2 },
    { id: 'heatmap', label: 'Time Heat Map', sub: '7-day × hourly intensity', icon: Grid3X3 },
    { id: 'treemap', label: 'Tree Map', sub: 'Proportional hour tiles', icon: LayoutGrid },
    { id: 'quadrant', label: 'Quadrant Matrix', sub: 'Value vs. Time invested', icon: Crosshair },
  ] as const;

  return (
    <div className="space-y-4 pb-10">
      {/* Header + Persona Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 glass-panel">
        <div>
          <h2 className="font-display text-xl font-bold">Visual Maps & Executive Layouts</h2>
          <p className="text-xs opacity-75">
            Choose any of the 5 visual layouts below to explore your time flows, hubs, heat maps, and priorities.
          </p>
        </div>

        {/* Quick Persona Switcher */}
        <div className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 soft-surface">
          <Users className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          <span className="mr-1 text-[11px] font-semibold opacity-70">Profile:</span>
          {DEMO_PERSONAS.map((p) => (
            <button
              key={p.id}
              onClick={() => loadPersona(p.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                activePersona === p.id
                  ? 'bg-amber-600 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Prominent 5-Layout Card Selector */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {LAYOUT_CARDS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              onClick={() => setMode(opt.id)}
              className={`flex items-center gap-2.5 rounded-2xl p-3 text-left transition ${
                active
                  ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500/30'
                  : 'glass-panel hover:border-blue-500/40'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active ? 'bg-white/20 text-white' : 'bg-blue-600/10 text-blue-600 dark:text-amber-400'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-xs font-bold">{opt.label}</div>
                <div className={`truncate text-[10.5px] ${active ? 'text-white/80' : 'opacity-65'}`}>
                  {opt.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Visual Layout Card */}
      <div className="rounded-2xl p-5 glass-panel">
        {weekBlocks.length === 0 ? (
          <div className="py-12 text-center">
            <Flame className="mx-auto mb-2 h-7 w-7 text-amber-500" />
            <p className="text-sm font-semibold">No blocks in this week yet</p>
            <p className="mt-1 text-xs opacity-70">Pick a sample profile above or add blocks to visualize them here.</p>
          </div>
        ) : (
          <>
            {mode === 'sankey' && <SankeyDiagram weekBlocks={weekBlocks} />}
            {mode === 'hub_spoke' && <HubAndSpokeDiagram weekBlocks={weekBlocks} />}
            {mode === 'heatmap' && <TimeHeatMap weekBlocks={weekBlocks} />}
            {mode === 'treemap' && <TreeMapDiagram weekBlocks={weekBlocks} />}
            {mode === 'quadrant' && <QuadrantAnalysisDiagram weekBlocks={weekBlocks} />}
          </>
        )}
      </div>
    </div>
  );
};
