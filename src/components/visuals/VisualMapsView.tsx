import React, { useMemo, useState } from 'react';
import { CalendarDays, Crosshair, Flame, Grid3X3, LayoutGrid, Network, Repeat, Share2, Sun, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_PERSONAS } from '../../db/defaults';
import { getEffectiveInterval, isWastedBlock } from '../../engine/timeAudit';
import type { TimeBlock } from '../../types/models';
import { addDays, diffDays, formatMinutes, formatShortDay, getWeekDates, getWeekStart } from '../../utils/dateUtils';
import { FrequencyAnalysisPanel } from '../dashboard/FrequencyAnalysisPanel';

type VisualMode = 'sankey' | 'hub_spoke' | 'heatmap' | 'treemap' | 'quadrant' | 'frequency' | 'cal_tracer' | 'sunburst';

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
  const [axisMode, setAxisMode] = useState<'day_hour' | 'hour_day' | 'domain_day'>('day_hour');
  const [hoveredCell, setHoveredCell] = useState<{
    rowLabel: string;
    colLabel: string;
    detail: string;
  } | null>(null);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = settings.dayStartHour; h < settings.dayEndHour; h++) list.push(h);
    return list;
  }, [settings.dayStartHour, settings.dayEndHour]);

  const getHourCell = (date: string, hour: number) => {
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

  const domainRows = useMemo(
    () => [
      ...domains.map((d) => ({ id: d.id, label: d.name, color: d.color, isWasted: false })),
      { id: '__wasted__', label: 'Distraction / Drift', color: '#D95353', isWasted: true },
    ],
    [domains],
  );

  const getDomainDayHours = (rowId: string, isWastedRow: boolean, date: string) => {
    let mins = 0;
    for (const b of weekBlocks) {
      if (b.date !== date || b.reviewStatus === 'missed') continue;
      const w = isWastedBlock(b);
      if ((isWastedRow && w) || (!isWastedRow && !w && b.domainId === rowId)) {
        const eff = getEffectiveInterval(b);
        mins += Math.max(0, eff.end - eff.start);
      }
    }
    return Number((mins / 60).toFixed(1));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Axis Mode Selector */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl p-1 soft-surface">
          <span className="px-2 text-[11px] font-bold opacity-65">Axes:</span>
          {(
            [
              { id: 'day_hour', label: 'Days × Hours' },
              { id: 'hour_day', label: 'Hours × Days' },
              { id: 'domain_day', label: 'Domains × Days' },
            ] as const
          ).map((ax) => (
            <button
              key={ax.id}
              onClick={() => setAxisMode(ax.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                axisMode === ax.id ? 'bg-blue-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
              }`}
            >
              {ax.label}
            </button>
          ))}
        </div>

        <div className="min-h-[24px] text-xs font-semibold text-blue-700 dark:text-amber-300">
          {hoveredCell ? (
            <span>
              {hoveredCell.rowLabel} · {hoveredCell.colLabel} — {hoveredCell.detail}
            </span>
          ) : (
            <span className="opacity-55">Hover any cell to inspect</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl p-4 soft-surface">
        {axisMode === 'day_hour' && (
          <div className="min-w-[680px]">
            <div
              className="mb-1.5 grid items-center gap-1 text-[10px] font-semibold opacity-65"
              style={{ gridTemplateColumns: `82px repeat(${hours.length}, minmax(0, 1fr))` }}
            >
              <span>Day \ Hour</span>
              {hours.map((h) => (
                <span key={h} className="text-center">
                  {String(h).padStart(2, '0')}
                </span>
              ))}
            </div>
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
                      const { block, intensity } = getHourCell(dk, h);
                      const wasted = block ? isWastedBlock(block) : false;
                      const dom = block ? domainMap.get(block.domainId) : undefined;
                      const bgColor = block ? (wasted ? '#D95353' : dom?.color ?? '#3B6FD8') : undefined;
                      return (
                        <div
                          key={`${dk}_${h}`}
                          onMouseEnter={() =>
                            setHoveredCell({
                              rowLabel: dayInfo.label,
                              colLabel: formatMinutes(h * 60),
                              detail: block
                                ? `${block.title} (${wasted ? 'Drift' : dom?.name ?? 'General'})`
                                : 'Open Opportunity',
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          className="h-9 rounded-lg border border-black/5 transition-transform hover:scale-105 dark:border-white/5"
                          style={
                            bgColor
                              ? { backgroundColor: bgColor, opacity: Math.max(0.38, Math.min(1, intensity + 0.18)) }
                              : { backgroundColor: 'rgba(42, 157, 176, 0.09)' }
                          }
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {axisMode === 'hour_day' && (
          <div className="min-w-[560px]">
            <div
              className="mb-1.5 grid items-center gap-1.5 text-[11px] font-bold opacity-75"
              style={{ gridTemplateColumns: `72px repeat(${weekDates.length}, minmax(0, 1fr))` }}
            >
              <span>Hour \ Day</span>
              {weekDates.map((dk) => (
                <span key={dk} className="text-center">
                  {formatShortDay(dk).label}
                </span>
              ))}
            </div>
            <div className="space-y-1">
              {hours.map((h) => (
                <div
                  key={h}
                  className="grid items-center gap-1.5"
                  style={{ gridTemplateColumns: `72px repeat(${weekDates.length}, minmax(0, 1fr))` }}
                >
                  <span className="text-[11px] font-semibold opacity-70">{formatMinutes(h * 60)}</span>
                  {weekDates.map((dk) => {
                    const { block, intensity } = getHourCell(dk, h);
                    const wasted = block ? isWastedBlock(block) : false;
                    const dom = block ? domainMap.get(block.domainId) : undefined;
                    const bgColor = block ? (wasted ? '#D95353' : dom?.color ?? '#3B6FD8') : undefined;
                    return (
                      <div
                        key={`${h}_${dk}`}
                        onMouseEnter={() =>
                          setHoveredCell({
                            rowLabel: formatMinutes(h * 60),
                            colLabel: formatShortDay(dk).label,
                            detail: block ? block.title : 'Open Opportunity',
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className="h-6 rounded-md border border-black/5 transition-transform hover:scale-[1.03] dark:border-white/5"
                        style={
                          bgColor
                            ? { backgroundColor: bgColor, opacity: Math.max(0.38, Math.min(1, intensity + 0.18)) }
                            : { backgroundColor: 'rgba(42, 157, 176, 0.08)' }
                        }
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {axisMode === 'domain_day' && (
          <div className="min-w-[600px]">
            <div
              className="mb-2 grid items-center gap-1.5 text-[11px] font-bold opacity-75"
              style={{ gridTemplateColumns: `150px repeat(${weekDates.length}, minmax(0, 1fr))` }}
            >
              <span>Domain \ Day</span>
              {weekDates.map((dk) => (
                <span key={dk} className="text-center">
                  {formatShortDay(dk).label}
                </span>
              ))}
            </div>
            <div className="space-y-2">
              {domainRows.map((row) => (
                <div
                  key={row.id}
                  className="grid items-center gap-1.5"
                  style={{ gridTemplateColumns: `150px repeat(${weekDates.length}, minmax(0, 1fr))` }}
                >
                  <span className="flex items-center gap-2 truncate text-xs font-bold">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                    <span className="truncate">{row.label}</span>
                  </span>
                  {weekDates.map((dk) => {
                    const hrs = getDomainDayHours(row.id, row.isWasted, dk);
                    const opacity = hrs === 0 ? 0.08 : Math.min(1, 0.25 + hrs / 5);
                    return (
                      <div
                        key={`${row.id}_${dk}`}
                        onMouseEnter={() =>
                          setHoveredCell({
                            rowLabel: row.label,
                            colLabel: formatShortDay(dk).label,
                            detail: hrs > 0 ? `${hrs}h logged` : '0h',
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        className="flex h-11 items-center justify-center rounded-xl text-xs font-bold transition-transform hover:scale-105"
                        style={{
                          backgroundColor: row.color,
                          opacity,
                          color: hrs > 0 ? '#ffffff' : 'transparent',
                        }}
                      >
                        {hrs > 0 ? `${hrs}h` : '·'}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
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
  const [groupBy, setGroupBy] = useState<'project' | 'domain' | 'weekday'>('project');
  const [hovered, setHovered] = useState<TreeRect | null>(null);

  const rects = useMemo(() => {
    const domMap = new Map(domains.map((d) => [d.id, d]));
    const dayPalette = ['#3B6FD8', '#2D9B78', '#7C5CBF', '#D98A2B', '#0EA5A4', '#EC4899', '#64748B'];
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

      let key = '';
      let label = '';
      let sub = '';
      let color = '#3B6FD8';

      if (groupBy === 'domain') {
        key = wasted ? '__wasted__' : b.domainId;
        label = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';
        sub = 'Life Domain';
        color = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
      } else if (groupBy === 'weekday') {
        const info = formatShortDay(b.date);
        key = b.date;
        label = info.label;
        sub = 'Day of Week';
        const dIdx = new Date(b.date).getDay();
        color = dayPalette[dIdx % dayPalette.length];
      } else {
        key = wasted ? `wasted_${b.title}` : proj ? `proj_${proj.id}` : `dom_${b.domainId}_${b.title}`;
        label = wasted ? b.title : proj ? proj.title : b.title;
        sub = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';
        color = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
      }

      const existing = groups.get(key);
      if (existing) {
        existing.hours = Number((existing.hours + hrs).toFixed(1));
      } else {
        groups.set(key, { id: key, label, sub, color, hours: Number(hrs.toFixed(1)) });
      }
    }

    return layoutSliceDice(Array.from(groups.values()), 28, 10, 884, 384);
  }, [weekBlocks, domains, projects, groupBy]);

  const totalHours = useMemo(
    () => Number(rects.reduce((s, r) => s + r.hours, 0).toFixed(1)),
    [rects],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1 rounded-xl p-1 soft-surface">
          <span className="px-2 text-[11px] font-bold opacity-65">Axis / Group:</span>
          {(
            [
              { id: 'project', label: 'By Project / Activity' },
              { id: 'domain', label: 'By Life Domain' },
              { id: 'weekday', label: 'By Day of Week' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              onClick={() => setGroupBy(g.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                groupBy === g.id ? 'bg-blue-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        {hovered ? (
          <span className="rounded-full bg-blue-600/12 px-3 py-1 font-semibold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
            {hovered.label} · {hovered.hours}h ({Math.round((hovered.hours / Math.max(1, totalHours)) * 100)}%) · {hovered.sub}
          </span>
        ) : (
          <span className="opacity-65">Total area = {totalHours}h logged</span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl p-2 soft-surface">
        <svg viewBox="0 0 920 426" className="h-[426px] min-w-[680px] w-full select-none">
          {/* Proportion Axis Ticks along Bottom & Left */}
          {[0, 25, 50, 75, 100].map((pct) => (
            <text
              key={`x_${pct}`}
              x={28 + (pct / 100) * 884}
              y={414}
              textAnchor="middle"
              className="fill-current text-[10px] font-semibold opacity-55"
            >
              {pct}%
            </text>
          ))}
          {[0, 50, 100].map((pct) => (
            <text
              key={`y_${pct}`}
              x={14}
              y={394 - (pct / 100) * 384}
              textAnchor="middle"
              className="fill-current text-[9.5px] font-semibold opacity-55"
            >
              {pct}%
            </text>
          ))}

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
/* 5. QUADRANT ANALYSIS: Collision-Free Value vs. Time Matrix + Side Legend   */
/* -------------------------------------------------------------------------- */
type QuadrantAxisMetric = 'hours' | 'sessions' | 'avgMin' | 'value';

const AXIS_LABELS: Record<QuadrantAxisMetric, { label: string; unit: string }> = {
  hours: { label: 'Time Invested', unit: 'h' },
  sessions: { label: 'Session Frequency', unit: 'x' },
  avgMin: { label: 'Avg Session Length', unit: 'm' },
  value: { label: 'Strategic Value', unit: '/100' },
};

const QuadrantAnalysisDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects } = useApp();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [xMetric, setXMetric] = useState<QuadrantAxisMetric>('hours');
  const [yMetric, setYMetric] = useState<QuadrantAxisMetric>('value');

  const x0 = 68;
  const x1 = 680;
  const y0 = 42;
  const y1 = 402;
  const midX = (x0 + x1) / 2;
  const midY = (y0 + y1) / 2;

  const { plotted, maxX, maxY } = useMemo(() => {
    const domMap = new Map(domains.map((d) => [d.id, d]));
    const items = new Map<
      string,
      {
        id: string;
        label: string;
        color: string;
        hours: number;
        sessions: number;
        valueScore: number;
        category: string;
      }
    >();

    for (const b of weekBlocks) {
      if (b.reviewStatus === 'missed') continue;
      const eff = getEffectiveInterval(b);
      const hrs = Math.max(0.2, (eff.end - eff.start) / 60);
      const wasted = isWastedBlock(b);
      const dom = domMap.get(b.domainId);
      const proj = b.projectId ? projects.find((p) => p.id === b.projectId) : undefined;

      const key = wasted ? `w_${b.title}` : proj ? `p_${proj.id}` : `b_${b.title}`;
      const baseValue = wasted ? 18 : proj ? 84 : b.reviewStatus === 'done' ? 70 : b.kind === 'break' ? 40 : 60;

      const existing = items.get(key);
      if (existing) {
        existing.hours = Number((existing.hours + hrs).toFixed(1));
        existing.sessions += 1;
      } else {
        items.set(key, {
          id: key,
          label: wasted ? b.title : proj ? proj.title : b.title,
          color: wasted ? '#D95353' : dom?.color ?? '#3B6FD8',
          hours: Number(hrs.toFixed(1)),
          sessions: 1,
          valueScore: baseValue,
          category: wasted ? 'Distraction / Drift' : proj ? 'Strategic Project' : dom?.name ?? 'Activity',
        });
      }
    }

    const list = Array.from(items.values())
      .map((it) => ({
        ...it,
        avgMin: Math.round((it.hours * 60) / Math.max(1, it.sessions)),
      }))
      .sort((a, b) => b.hours - a.hours);

    const getVal = (it: (typeof list)[number], m: QuadrantAxisMetric) =>
      m === 'hours' ? it.hours : m === 'sessions' ? it.sessions : m === 'avgMin' ? it.avgMin : it.valueScore;

    const mX = xMetric === 'value' ? 100 : Math.max(2, ...list.map((it) => getVal(it, xMetric)));
    const mY = yMetric === 'value' ? 100 : Math.max(2, ...list.map((it) => getVal(it, yMetric)));

    const nodes = list.map((pt, idx) => {
      const xv = getVal(pt, xMetric);
      const yv = getVal(pt, yMetric);
      const r = Math.min(22, Math.max(14, 11 + pt.hours * 1.4));
      const px = x0 + 36 + (xv / mX) * (x1 - x0 - 72);
      const py = y1 - 32 - (yv / mY) * (y1 - y0 - 64);
      const quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
        yv >= mY / 2 ? (xv >= mX / 2 ? 'Q1' : 'Q2') : xv >= mX / 2 ? 'Q3' : 'Q4';
      return { ...pt, num: idx + 1, x: px, y: py, r, quadrant, xv, yv };
    });

    for (let iter = 0; iter < 24; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.1;
          const minDist = a.r + b.r + 8;
          if (dist < minDist) {
            const push = (minDist - dist) / 2;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x = Math.max(x0 + a.r + 8, Math.min(x1 - a.r - 8, a.x - nx * push));
            a.y = Math.max(y0 + a.r + 24, Math.min(y1 - a.r - 22, a.y - ny * push));
            b.x = Math.max(x0 + b.r + 8, Math.min(x1 - b.r - 8, b.x + nx * push));
            b.y = Math.max(y0 + b.r + 24, Math.min(y1 - b.r - 22, b.y + ny * push));
          }
        }
      }
    }

    return { plotted: nodes, maxX: mX, maxY: mY };
  }, [weekBlocks, domains, projects, xMetric, yMetric]);

  const hoveredPt = plotted.find((p) => p.id === hoveredId) ?? null;

  return (
    <div className="space-y-3">
      {/* Interactive X & Y Axis Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 soft-surface">
            <span className="font-bold opacity-65">X-Axis:</span>
            <select
              value={xMetric}
              onChange={(e) => setXMetric(e.target.value as QuadrantAxisMetric)}
              className="bg-transparent font-semibold outline-none"
            >
              {(Object.keys(AXIS_LABELS) as QuadrantAxisMetric[]).map((m) => (
                <option key={m} value={m} className="text-slate-900">
                  {AXIS_LABELS[m].label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 soft-surface">
            <span className="font-bold opacity-65">Y-Axis:</span>
            <select
              value={yMetric}
              onChange={(e) => setYMetric(e.target.value as QuadrantAxisMetric)}
              className="bg-transparent font-semibold outline-none"
            >
              {(Object.keys(AXIS_LABELS) as QuadrantAxisMetric[]).map((m) => (
                <option key={m} value={m} className="text-slate-900">
                  {AXIS_LABELS[m].label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {hoveredPt && (
          <span className="rounded-full bg-blue-600/12 px-3 py-1 font-semibold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
            #{hoveredPt.num} {hoveredPt.label} · {AXIS_LABELS[xMetric].label}: {hoveredPt.xv}
            {AXIS_LABELS[xMetric].unit} · {AXIS_LABELS[yMetric].label}: {hoveredPt.yv}
            {AXIS_LABELS[yMetric].unit}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="overflow-x-auto rounded-2xl p-2 soft-surface xl:col-span-2">
          <svg viewBox="0 0 710 456" className="h-[446px] min-w-[540px] w-full select-none">
            <rect x={x0} y={y0} width={midX - x0} height={midY - y0} fill="#2A9DB0" fillOpacity={0.07} />
            <rect x={midX} y={y0} width={x1 - midX} height={midY - y0} fill="#2D9B78" fillOpacity={0.09} />
            <rect x={x0} y={midY} width={midX - x0} height={y1 - midY} fill="#94a3b8" fillOpacity={0.06} />
            <rect x={midX} y={midY} width={x1 - midX} height={y1 - midY} fill="#D95353" fillOpacity={0.08} />

            <line x1={midX} y1={y0} x2={midX} y2={y1} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="5 5" />
            <line x1={x0} y1={midY} x2={x1} y2={midY} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="5 5" />
            <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="currentColor" strokeOpacity="0.14" rx={10} />

            <text x={x0 + 12} y={y0 + 19} className="fill-teal-700 text-[10.5px] font-bold dark:fill-teal-300">
              Q2 · HIGH Y / LOW X
            </text>
            <text x={x1 - 12} y={y0 + 19} textAnchor="end" className="fill-emerald-700 text-[10.5px] font-bold dark:fill-emerald-300">
              Q1 · HIGH Y / HIGH X
            </text>
            <text x={x0 + 12} y={y1 - 10} className="fill-current text-[10.5px] font-semibold opacity-60">
              Q4 · LOW Y / LOW X
            </text>
            <text x={x1 - 12} y={y1 - 10} textAnchor="end" className="fill-rose-700 text-[10.5px] font-bold dark:fill-rose-300">
              Q3 · LOW Y / HIGH X
            </text>

            {/* Numeric X-Axis Ticks */}
            {[0, 0.5, 1].map((t) => (
              <text
                key={`xt_${t}`}
                x={x0 + t * (x1 - x0)}
                y={y1 + 16}
                textAnchor="middle"
                className="fill-current text-[10px] font-semibold opacity-60"
              >
                {Math.round(maxX * t * 10) / 10}
                {AXIS_LABELS[xMetric].unit}
              </text>
            ))}

            {/* Numeric Y-Axis Ticks */}
            {[0, 0.5, 1].map((t) => (
              <text
                key={`yt_${t}`}
                x={x0 - 8}
                y={y1 - t * (y1 - y0) + 4}
                textAnchor="end"
                className="fill-current text-[10px] font-semibold opacity-60"
              >
                {Math.round(maxY * t)}
              </text>
            ))}

            {/* Axis Titles */}
            <text x={midX} y={442} textAnchor="middle" className="fill-current text-[11px] font-bold opacity-75">
              {AXIS_LABELS[xMetric].label} →
            </text>
            <text
              x={18}
              y={midY}
              textAnchor="middle"
              transform={`rotate(-90 18 ${midY})`}
              className="fill-current text-[11px] font-bold opacity-75"
            >
              {AXIS_LABELS[yMetric].label} →
            </text>

            {plotted.map((pt) => {
              const isHov = hoveredId === pt.id;
              const muted = hoveredId !== null && !isHov;
              return (
                <g
                  key={pt.id}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onMouseEnter={() => setHoveredId(pt.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="cursor-pointer"
                  style={{ opacity: muted ? 0.35 : 1, transition: 'opacity 0.18s ease' }}
                >
                  <circle
                    r={isHov ? pt.r + 4 : pt.r}
                    fill={pt.color}
                    fillOpacity={0.92}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                  />
                  <text y={4} textAnchor="middle" fill="#ffffff" className="text-[11px] font-extrabold">
                    {pt.num}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="max-h-[456px] space-y-2 overflow-y-auto rounded-2xl p-3.5 soft-surface">
          <div className="text-xs font-bold">Plotted Items ({plotted.length})</div>
          {plotted.map((pt) => {
            const isHov = hoveredId === pt.id;
            const qBadge =
              pt.quadrant === 'Q1'
                ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                : pt.quadrant === 'Q2'
                  ? 'bg-teal-600/15 text-teal-700 dark:text-teal-300'
                  : pt.quadrant === 'Q3'
                    ? 'bg-rose-600/15 text-rose-700 dark:text-rose-300'
                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300';

            return (
              <div
                key={`leg_${pt.id}`}
                onMouseEnter={() => setHoveredId(pt.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                  isHov ? 'bg-blue-600/12 ring-1 ring-blue-500/35' : 'bg-white/75 dark:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: pt.color }}
                  >
                    {pt.num}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{pt.label}</div>
                    <div className="text-[10.5px] opacity-65">
                      {pt.xv}
                      {AXIS_LABELS[xMetric].unit} · {pt.yv}
                      {AXIS_LABELS[yMetric].unit}
                    </div>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${qBadge}`}>
                  {pt.quadrant}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. CALENDAR TRACER: Multi-Week Calendar Grid with Visual Trace Arrows      */
/* -------------------------------------------------------------------------- */
const CalendarTracerDiagram: React.FC = () => {
  const { projects, blocks, domains } = useApp();
  const domainMap = useMemo(() => new Map(domains.map((d) => [d.id, d])), [domains]);

  const projectJourneys = useMemo(() => {
    return projects
      .map((proj) => {
        const steps = blocks
          .filter((b) => b.projectId === proj.id && b.reviewStatus !== 'missed')
          .sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin);
          });
        return { project: proj, steps };
      })
      .filter((p) => p.steps.length > 0)
      .sort((a, b) => b.steps.length - a.steps.length);
  }, [projects, blocks]);

  const [selectedProjId, setSelectedProjId] = useState<string>(() => projectJourneys[0]?.project.id ?? '');
  const active = projectJourneys.find((p) => p.project.id === selectedProjId) ?? projectJourneys[0] ?? null;
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);

  const { weeks, stepCoords, enrichedSteps } = useMemo(() => {
    if (!active || active.steps.length === 0) {
      return { weeks: [] as string[][], stepCoords: [] as Array<{ col: number; row: number }>, enrichedSteps: [] as Array<{ block: TimeBlock; cumHrs: number; gapDays: number }> };
    }
    const firstWeekStart = getWeekStart(active.steps[0].date);
    const lastWeekStart = getWeekStart(active.steps[active.steps.length - 1].date);
    const totalWeeks = Math.max(1, Math.min(8, Math.floor(diffDays(firstWeekStart, lastWeekStart) / 7) + 1));

    const gridWeeks: string[][] = [];
    for (let w = 0; w < totalWeeks; w++) {
      const ws = addDays(firstWeekStart, w * 7);
      gridWeeks.push(getWeekDates(ws));
    }

    const datePosMap = new Map<string, { col: number; row: number }>();
    gridWeeks.forEach((wk, r) => {
      wk.forEach((dk, c) => datePosMap.set(dk, { col: c, row: r }));
    });

    let cumMin = 0;
    const enriched = active.steps.map((b, i) => {
      const eff = getEffectiveInterval(b);
      cumMin += Math.max(15, eff.end - eff.start);
      const gapDays = i > 0 ? Math.max(0, diffDays(active.steps[i - 1].date, b.date)) : 0;
      return { block: b, cumHrs: Number((cumMin / 60).toFixed(1)), gapDays };
    });

    const coords = active.steps.map((b) => datePosMap.get(b.date) ?? { col: 0, row: 0 });
    return { weeks: gridWeeks, stepCoords: coords, enrichedSteps: enriched };
  }, [active]);

  if (!active || enrichedSteps.length === 0) {
    return (
      <div className="py-10 text-center text-xs opacity-70">
        No multi-week case journeys found. Pick a sample profile above or link time blocks to a project.
      </div>
    );
  }

  const safeIdx = Math.min(selectedStepIdx, enrichedSteps.length - 1);
  const currentStep = enrichedSteps[safeIdx];
  const accent = domainMap.get(active.project.domainId)?.color ?? '#3B6FD8';
  const cellW = 128;
  const cellH = 82;
  const svgW = cellW * 7;
  const svgH = cellH * weeks.length;

  const stepByDate = new Map<string, { idx: number; block: TimeBlock }>();
  active.steps.forEach((b, idx) => stepByDate.set(b.date, { idx, block: b }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold opacity-70">Traced Case:</span>
          <select
            value={active.project.id}
            onChange={(e) => {
              setSelectedProjId(e.target.value);
              setSelectedStepIdx(0);
            }}
            className="rounded-xl border border-black/10 bg-white/90 px-3 py-1.5 font-semibold outline-none dark:border-white/10 dark:bg-slate-900"
          >
            {projectJourneys.map((pj) => (
              <option key={pj.project.id} value={pj.project.id}>
                {pj.project.title} ({pj.steps.length} meetings)
              </option>
            ))}
          </select>
        </div>
        <span className="opacity-75">
          Visual trace arrows connect Meeting <strong>#1 → #{active.steps.length}</strong> directly across the multi-week calendar. Click any meeting cell to audit.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        {/* Multi-Week Visual Calendar Grid + SVG Arrow Overlay */}
        <div className="overflow-x-auto rounded-2xl p-3 soft-surface xl:col-span-3">
          <div style={{ width: svgW }} className="relative mx-auto">
            {/* Weekday Column Headers */}
            <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-bold uppercase tracking-wider opacity-65">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="relative" style={{ width: svgW, height: svgH }}>
              {/* Calendar Day Cells */}
              <div className="grid grid-cols-7" style={{ width: svgW, height: svgH }}>
                {weeks.flat().map((dk) => {
                  const hit = stepByDate.get(dk);
                  const isSel = hit && hit.idx === safeIdx;
                  const isFinal = hit && hit.idx === active.steps.length - 1;
                  const info = formatShortDay(dk);
                  return (
                    <div
                      key={dk}
                      onClick={() => hit && setSelectedStepIdx(hit.idx)}
                      style={{ width: cellW, height: cellH }}
                      className={`relative border border-black/6 p-1.5 transition dark:border-white/8 ${
                        hit
                          ? isSel
                            ? 'cursor-pointer bg-blue-600/15 ring-2 ring-inset ring-blue-600'
                            : 'cursor-pointer bg-white/90 hover:bg-blue-500/10 dark:bg-white/10'
                          : 'bg-white/40 dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="text-[10px] font-semibold opacity-55">
                        {info.dayNum} {dk.slice(5, 7) === '11' ? 'Nov' : dk.slice(5, 7) === '12' ? 'Dec' : dk.slice(5, 7) === '10' ? 'Oct' : ''}
                      </div>

                      {hit && (
                        <div className="mt-1">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm"
                            style={{ backgroundColor: isFinal ? '#10B981' : accent }}
                          >
                            #{hit.idx + 1} {hit.block.outcome ?? (isFinal ? 'Closed' : 'Mtg')}
                          </span>
                          <div className="mt-0.5 truncate text-[9.5px] font-semibold opacity-85">
                            {hit.block.title.replace(/^.*·\s*/, '')}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Visual SVG Trace Arrows Connecting Calendar Cells Chronologically */}
              <svg
                width={svgW}
                height={svgH}
                className="pointer-events-none absolute inset-0"
              >
                <defs>
                  <marker id="cal-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1 L7,4 L0,7 Z" fill={accent} />
                  </marker>
                </defs>
                {stepCoords.slice(0, -1).map((from, idx) => {
                  const to = stepCoords[idx + 1];
                  const x1 = from.col * cellW + cellW / 2;
                  const y1 = from.row * cellH + cellH * 0.62;
                  const x2 = to.col * cellW + cellW / 2;
                  const y2 = to.row * cellH + cellH * 0.62;
                  const mx = (x1 + x2) / 2;
                  const my = (y1 + y2) / 2 - (from.row === to.row ? 18 : 10);
                  const isLit = idx < safeIdx;

                  return (
                    <g key={`cal_link_${idx}`}>
                      <path
                        d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                        fill="none"
                        stroke={accent}
                        strokeWidth={isLit ? 3 : 2}
                        strokeOpacity={isLit ? 0.85 : 0.45}
                        strokeDasharray={isLit ? undefined : '5 4'}
                        markerEnd="url(#cal-arrow)"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Right Side Audit Card for Clicked Calendar Meeting */}
        <div className="flex flex-col justify-between rounded-2xl p-4 soft-surface">
          <div>
            <span
              className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: safeIdx === enrichedSteps.length - 1 ? '#10B981' : accent }}
            >
              Meeting #{safeIdx + 1} of {enrichedSteps.length} · {currentStep.block.outcome ?? 'Milestone'}
            </span>
            <h4 className="mt-2 font-display text-sm font-bold">{currentStep.block.title}</h4>
            <p className="mt-1 text-xs opacity-70">
              {currentStep.block.date} · {formatMinutes(currentStep.block.plannedStartMin)} –{' '}
              {formatMinutes(currentStep.block.plannedEndMin)}
            </p>
            <div className="mt-3 rounded-xl bg-white/80 p-3 text-xs leading-relaxed dark:bg-white/5">
              {currentStep.block.notes || 'No meeting notes recorded yet.'}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-black/8 pt-3 text-xs dark:border-white/10">
            <div className="flex justify-between">
              <span className="opacity-70">Gap since previous:</span>
              <strong>{safeIdx === 0 ? 'Kickoff' : `+${currentStep.gapDays} days`}</strong>
            </div>
            <div className="flex justify-between">
              <span className="opacity-70">Cumulative time:</span>
              <strong style={{ color: accent }}>{currentStep.cumHrs}h</strong>
            </div>
            <div className="flex gap-1.5 pt-1">
              <button
                disabled={safeIdx <= 0}
                onClick={() => setSelectedStepIdx((i) => Math.max(0, i - 1))}
                className="flex-1 rounded-xl bg-white/80 py-1.5 font-semibold hover:bg-blue-500/15 disabled:opacity-40 dark:bg-white/10"
              >
                ← Prev
              </button>
              <button
                disabled={safeIdx >= enrichedSteps.length - 1}
                onClick={() => setSelectedStepIdx((i) => Math.min(enrichedSteps.length - 1, i + 1))}
                className="flex-1 rounded-xl bg-blue-600 py-1.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. EXPLODED SUNBURST: Multi-Ring Radial Chart with Changeable Ring Axes    */
/* -------------------------------------------------------------------------- */
function describeArcSlice(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
): string {
  const safeEnd = Math.min(endAngle, startAngle + Math.PI * 1.999);
  const largeArc = safeEnd - startAngle > Math.PI ? 1 : 0;
  const x1 = cx + Math.cos(startAngle) * rOuter;
  const y1 = cy + Math.sin(startAngle) * rOuter;
  const x2 = cx + Math.cos(safeEnd) * rOuter;
  const y2 = cy + Math.sin(safeEnd) * rOuter;
  const x3 = cx + Math.cos(safeEnd) * rInner;
  const y3 = cy + Math.sin(safeEnd) * rInner;
  const x4 = cx + Math.cos(startAngle) * rInner;
  const y4 = cy + Math.sin(startAngle) * rInner;

  return [
    `M ${x1} ${y1}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4}`,
    'Z',
  ].join(' ');
}

const ExplodedSunburstDiagram: React.FC<{ weekBlocks: TimeBlock[] }> = ({ weekBlocks }) => {
  const { domains, projects } = useApp();
  const [ringAxis, setRingAxis] = useState<'domain_project' | 'day_domain' | 'tod_domain'>('domain_project');
  const [explodeAll, setExplodeAll] = useState(true);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<{ label: string; parent: string; hours: number; pct: number } | null>(null);

  const { innerSlices, outerSlices, totalHours } = useMemo(() => {
    const domMap = new Map(domains.map((d) => [d.id, d]));
    const dayColors = ['#3B6FD8', '#2D9B78', '#7C5CBF', '#D98A2B', '#0EA5A4', '#EC4899', '#64748B'];
    const todColors = { Morning: '#D98A2B', Afternoon: '#3B6FD8', Evening: '#7C5CBF' };

    const tree = new Map<
      string,
      {
        id: string;
        label: string;
        color: string;
        hours: number;
        children: Map<string, { id: string; label: string; color: string; hours: number }>;
      }
    >();

    for (const b of weekBlocks) {
      if (b.reviewStatus === 'missed') continue;
      const eff = getEffectiveInterval(b);
      const hrs = Math.max(0.15, (eff.end - eff.start) / 60);
      const wasted = isWastedBlock(b);
      const dom = domMap.get(b.domainId);
      const proj = b.projectId ? projects.find((p) => p.id === b.projectId) : undefined;

      let pKey = '';
      let pLabel = '';
      let pColor = '#3B6FD8';
      let cKey = '';
      let cLabel = '';
      let cColor = '#3B6FD8';

      if (ringAxis === 'domain_project') {
        pKey = wasted ? '__wasted__' : b.domainId;
        pLabel = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';
        pColor = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
        cKey = `${pKey}__${proj ? proj.id : b.title}`;
        cLabel = proj ? proj.title : b.title;
        cColor = pColor;
      } else if (ringAxis === 'day_domain') {
        const info = formatShortDay(b.date);
        pKey = b.date;
        pLabel = info.label;
        pColor = dayColors[new Date(b.date).getDay() % dayColors.length];
        cKey = `${pKey}__${wasted ? 'wasted' : b.domainId}`;
        cLabel = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';
        cColor = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
      } else {
        const tod = eff.start < 12 * 60 ? 'Morning' : eff.start < 17 * 60 ? 'Afternoon' : 'Evening';
        pKey = tod;
        pLabel = tod;
        pColor = todColors[tod];
        cKey = `${pKey}__${wasted ? 'wasted' : b.domainId}`;
        cLabel = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';
        cColor = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
      }

      let parent = tree.get(pKey);
      if (!parent) {
        parent = { id: pKey, label: pLabel, color: pColor, hours: 0, children: new Map() };
        tree.set(pKey, parent);
      }
      parent.hours += hrs;

      const existingChild = parent.children.get(cKey);
      if (existingChild) {
        existingChild.hours += hrs;
      } else {
        parent.children.set(cKey, { id: cKey, label: cLabel, color: cColor, hours: hrs });
      }
    }

    const parents = Array.from(tree.values()).sort((a, b) => b.hours - a.hours);
    const total = Math.max(0.1, parents.reduce((s, p) => s + p.hours, 0));

    const inner: Array<{
      id: string;
      label: string;
      color: string;
      hours: number;
      startAngle: number;
      endAngle: number;
      midAngle: number;
    }> = [];

    const outer: Array<{
      id: string;
      parentId: string;
      parentLabel: string;
      label: string;
      color: string;
      hours: number;
      startAngle: number;
      endAngle: number;
      midAngle: number;
    }> = [];

    let angle = -Math.PI / 2;
    const gap = 0.025;

    for (const p of parents) {
      const span = (p.hours / total) * Math.PI * 2;
      const startA = angle + gap / 2;
      const endA = Math.max(startA + 0.02, angle + span - gap / 2);
      inner.push({
        id: p.id,
        label: p.label,
        color: p.color,
        hours: Number(p.hours.toFixed(1)),
        startAngle: startA,
        endAngle: endA,
        midAngle: (startA + endA) / 2,
      });

      const kids = Array.from(p.children.values()).sort((a, b) => b.hours - a.hours);
      let cAngle = startA;
      const innerSpan = endA - startA;
      for (const k of kids) {
        const kSpan = (k.hours / p.hours) * innerSpan;
        const cs = cAngle + 0.008;
        const ce = Math.max(cs + 0.015, cAngle + kSpan - 0.008);
        outer.push({
          id: k.id,
          parentId: p.id,
          parentLabel: p.label,
          label: k.label,
          color: k.color,
          hours: Number(k.hours.toFixed(1)),
          startAngle: cs,
          endAngle: ce,
          midAngle: (cs + ce) / 2,
        });
        cAngle += kSpan;
      }

      angle += span;
    }

    return { innerSlices: inner, outerSlices: outer, totalHours: Number(total.toFixed(1)) };
  }, [weekBlocks, domains, projects, ringAxis]);

  const cx = 310;
  const cy = 265;

  return (
    <div className="space-y-3">
      {/* Ring Axis Switcher + Explode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1 rounded-xl p-1 soft-surface">
          <span className="px-2 text-[11px] font-bold opacity-65">Ring Axes:</span>
          {(
            [
              { id: 'domain_project', label: 'Domain → Project' },
              { id: 'day_domain', label: 'Day → Domain' },
              { id: 'tod_domain', label: 'Time of Day → Domain' },
            ] as const
          ).map((ax) => (
            <button
              key={ax.id}
              onClick={() => {
                setRingAxis(ax.id);
                setSelectedSliceId(null);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                ringAxis === ax.id ? 'bg-blue-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
              }`}
            >
              {ax.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setExplodeAll((v) => !v)}
          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            explodeAll ? 'bg-amber-600 text-white shadow-sm' : 'soft-surface hover:bg-amber-500/15'
          }`}
        >
          {explodeAll ? 'Exploded View: ON' : 'Explode All Wedges'}
        </button>
      </div>

      <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-3">
        {/* Exploded Sunburst SVG */}
        <div className="overflow-x-auto rounded-2xl bg-gradient-to-b from-slate-50/80 to-white/60 p-2 dark:from-slate-900/50 dark:to-slate-900/20 lg:col-span-2">
          <svg viewBox="0 0 620 530" className="mx-auto h-[500px] min-w-[460px] w-full select-none">
            <defs>
              <filter id="sunShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="#0f172a" floodOpacity="0.14" />
              </filter>
            </defs>

            {/* Inner Ring Slices */}
            {innerSlices.map((s) => {
              const isSel = selectedSliceId === s.id;
              const offset = isSel ? 22 : explodeAll ? 10 : 0;
              const dx = Math.cos(s.midAngle) * offset;
              const dy = Math.sin(s.midAngle) * offset;
              const pct = Math.round((s.hours / totalHours) * 100);
              const labelR = 114;
              const lx = cx + Math.cos(s.midAngle) * labelR;
              const ly = cy + Math.sin(s.midAngle) * labelR;

              return (
                <g
                  key={s.id}
                  transform={`translate(${dx}, ${dy})`}
                  onClick={() => setSelectedSliceId(isSel ? null : s.id)}
                  onMouseEnter={() => setHoveredSlice({ label: s.label, parent: 'Inner Ring', hours: s.hours, pct })}
                  onMouseLeave={() => setHoveredSlice(null)}
                  className="cursor-pointer transition-transform duration-300"
                  filter="url(#sunShadow)"
                >
                  <path
                    d={describeArcSlice(cx, cy, 74, 152, s.startAngle, s.endAngle)}
                    fill={s.color}
                    fillOpacity={selectedSliceId && !isSel ? 0.55 : 0.94}
                    stroke="#ffffff"
                    strokeWidth={2}
                  />
                  {s.endAngle - s.startAngle > 0.34 && (
                    <text x={lx} y={ly + 4} textAnchor="middle" fill="#ffffff" className="pointer-events-none text-[10.5px] font-bold">
                      {pct}%
                    </text>
                  )}
                </g>
              );
            })}

            {/* Outer Ring Slices */}
            {outerSlices.map((k) => {
              const isSel = selectedSliceId === k.parentId || selectedSliceId === k.id;
              const offset = isSel ? 28 : explodeAll ? 16 : 2;
              const dx = Math.cos(k.midAngle) * offset;
              const dy = Math.sin(k.midAngle) * offset;
              const pct = Math.round((k.hours / totalHours) * 100);

              return (
                <g
                  key={k.id}
                  transform={`translate(${dx}, ${dy})`}
                  onClick={() => setSelectedSliceId(selectedSliceId === k.id ? null : k.id)}
                  onMouseEnter={() => setHoveredSlice({ label: k.label, parent: k.parentLabel, hours: k.hours, pct })}
                  onMouseLeave={() => setHoveredSlice(null)}
                  className="cursor-pointer transition-transform duration-300"
                >
                  <path
                    d={describeArcSlice(cx, cy, 160, 224, k.startAngle, k.endAngle)}
                    fill={k.color}
                    fillOpacity={selectedSliceId && !isSel ? 0.32 : 0.72}
                    stroke="#ffffff"
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}

            {/* Center Hub Readout */}
            <circle cx={cx} cy={cy} r={66} fill="var(--bg-surface-strong)" stroke="var(--border-glass)" strokeWidth={2} />
            <text x={cx} y={cy - 10} textAnchor="middle" className="fill-current text-[11px] font-bold opacity-65">
              {hoveredSlice ? hoveredSlice.parent.slice(0, 16) : 'Total Logged'}
            </text>
            <text x={cx} y={cy + 12} textAnchor="middle" className="fill-blue-600 text-[18px] font-extrabold dark:fill-amber-400">
              {hoveredSlice ? `${hoveredSlice.hours}h` : `${totalHours}h`}
            </text>
            <text x={cx} y={cy + 28} textAnchor="middle" className="fill-current text-[10px] font-semibold opacity-75">
              {hoveredSlice
                ? `${hoveredSlice.label.slice(0, 16)} (${hoveredSlice.pct}%)`
                : 'Click wedge to explode'}
            </text>
          </svg>
        </div>

        {/* Right Breakdown Legend */}
        <div className="max-h-[500px] space-y-2 overflow-y-auto rounded-2xl p-4 soft-surface">
          <div className="text-xs font-bold">Ring Breakdown (Click to Explode)</div>
          {innerSlices.map((s) => {
            const pct = Math.round((s.hours / totalHours) * 100);
            const isSel = selectedSliceId === s.id;
            return (
              <button
                key={`sleg_${s.id}`}
                onClick={() => setSelectedSliceId(isSel ? null : s.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                  isSel ? 'bg-blue-600/15 ring-1 ring-blue-500/40' : 'bg-white/75 hover:bg-blue-500/10 dark:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="truncate font-semibold">{s.label}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">
                  {s.hours}h ({pct}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MAIN VISUAL MAPS CONTAINER                                                 */
/* -------------------------------------------------------------------------- */
export const VisualMapsView: React.FC = () => {
  const { blocks, weekStart, activePersona, loadPersona } = useApp();
  const [mode, setMode] = useState<VisualMode>('sunburst');

  const weekDates = useMemo(() => new Set(getWeekDates(weekStart)), [weekStart]);
  const weekBlocks = useMemo(() => blocks.filter((b) => weekDates.has(b.date)), [blocks, weekDates]);

  const LAYOUT_CARDS = [
    { id: 'sunburst', label: 'Sunburst', sub: 'Exploded ring axes', icon: Sun },
    { id: 'cal_tracer', label: 'Calendar Tracer', sub: 'Multi-week arrow map', icon: CalendarDays },
    { id: 'hub_spoke', label: 'Hub & Spoke', sub: 'Radial focus & drill-in', icon: Network },
    { id: 'sankey', label: 'Sankey Flow', sub: 'Waking → Domain → Project', icon: Share2 },
    { id: 'heatmap', label: 'Time Heat Map', sub: 'Switchable axis matrix', icon: Grid3X3 },
    { id: 'treemap', label: 'Tree Map', sub: 'Proportional hour tiles', icon: LayoutGrid },
    { id: 'quadrant', label: 'Quadrant Matrix', sub: 'Custom X/Y axis plot', icon: Crosshair },
    { id: 'frequency', label: 'Frequency', sub: 'Weekday · Item · Month', icon: Repeat },
  ] as const;

  return (
    <div className="space-y-4 pb-10">
      {/* Header + Persona Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 glass-panel">
        <div>
          <h2 className="font-display text-xl font-bold">Visual Maps & Frequency Studio</h2>
          <p className="text-xs opacity-75">
            Choose any of the 8 visual & analytical layouts below—including Exploded Sunburst, Multi-Week Calendar Tracer, Frequency Studio, Sankey, Hub & Spoke, Heat Map, Tree Map, and Quadrant Matrix.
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

      {/* Prominent 8-Layout Card Selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LAYOUT_CARDS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              onClick={() => setMode(opt.id)}
              className={`flex items-center gap-2.5 rounded-2xl p-2.5 text-left transition ${
                active
                  ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500/30'
                  : 'glass-panel hover:border-blue-500/40'
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  active ? 'bg-white/20 text-white' : 'bg-blue-600/10 text-blue-600 dark:text-amber-400'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-xs font-bold">{opt.label}</div>
                <div className={`truncate text-[10px] ${active ? 'text-white/80' : 'opacity-65'}`}>
                  {opt.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Visual Layout Card */}
      {mode === 'frequency' ? (
        <FrequencyAnalysisPanel />
      ) : mode === 'cal_tracer' ? (
        <div className="rounded-2xl p-5 glass-panel">
          <CalendarTracerDiagram />
        </div>
      ) : (
        <div className="rounded-2xl p-5 glass-panel">
          {weekBlocks.length === 0 ? (
            <div className="py-12 text-center">
              <Flame className="mx-auto mb-2 h-7 w-7 text-amber-500" />
              <p className="text-sm font-semibold">No blocks in this week yet</p>
              <p className="mt-1 text-xs opacity-70">Pick a sample profile above or add blocks to visualize them here.</p>
            </div>
          ) : (
            <>
              {mode === 'sunburst' && <ExplodedSunburstDiagram weekBlocks={weekBlocks} />}
              {mode === 'sankey' && <SankeyDiagram weekBlocks={weekBlocks} />}
              {mode === 'hub_spoke' && <HubAndSpokeDiagram weekBlocks={weekBlocks} />}
              {mode === 'heatmap' && <TimeHeatMap weekBlocks={weekBlocks} />}
              {mode === 'treemap' && <TreeMapDiagram weekBlocks={weekBlocks} />}
              {mode === 'quadrant' && <QuadrantAnalysisDiagram weekBlocks={weekBlocks} />}
            </>
          )}
        </div>
      )}
    </div>
  );
};
