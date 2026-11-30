import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Gauge, Sparkles, Target, TrendingUp, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDuration, formatHoursDecimal, formatMinutes, formatShortDay } from '../../utils/dateUtils';
import { FrequencyAnalysisPanel } from './FrequencyAnalysisPanel';

export const DashboardView: React.FC = () => {
  const {
    domains,
    weekAudit,
    weekOpportunities,
    projectHealthList,
    fillOpportunityWithTask,
    setActiveTab,
    loadSampleWeek,
    blocks,
  } = useApp();

  const dailyChartData = useMemo(
    () =>
      weekAudit.days.map((d) => ({
        day: formatShortDay(d.date).weekday,
        Productive: Number((d.productiveMinutes / 60).toFixed(1)),
        Wasted: Number((d.wastedMinutes / 60).toFixed(1)),
        Opportunity: Number((d.opportunityMinutes / 60).toFixed(1)),
        focusScore: d.focusScore,
      })),
    [weekAudit],
  );

  const domainBalanceData = useMemo(
    () =>
      domains.map((dom) => {
        const loggedHrs = Number(((weekAudit.domainMinutes[dom.id] ?? 0) / 60).toFixed(1));
        const pct = dom.weeklyTargetHours > 0 ? Math.min(100, Math.round((loggedHrs / dom.weeklyTargetHours) * 100)) : 0;
        return {
          ...dom,
          loggedHrs,
          pct,
        };
      }),
    [domains, weekAudit],
  );

  const actionableOpportunities = useMemo(
    () => weekOpportunities.filter((slot) => slot.durationMin >= 30).slice(0, 6),
    [weekOpportunities],
  );

  return (
    <div className="space-y-5 pb-10">
      {/* Top KPI Scorecards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl p-5 glass-panel">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider opacity-70">Weekly Focus Score</span>
            <Gauge className="h-5 w-5 text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-4xl font-bold text-blue-400">{weekAudit.averageFocusScore}</span>
            <span className="text-xs opacity-60">/ 100</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${weekAudit.averageFocusScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl p-5 glass-panel">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider opacity-70">Time Invested</span>
            <TrendingUp className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-emerald-400">
            {formatHoursDecimal(weekAudit.totalProductiveMinutes)}h
          </div>
          <p className="mt-1 text-xs opacity-70">
            {formatDuration(weekAudit.totalProductiveMinutes)} of focused productive work
          </p>
        </div>

        <div className="rounded-2xl p-5 glass-panel">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider opacity-70">Wasted / Drift</span>
            <Flame className="h-5 w-5 text-rose-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-rose-400">
            {formatHoursDecimal(weekAudit.totalWastedMinutes)}h
          </div>
          <p className="mt-1 text-xs opacity-70">
            {weekAudit.totalWastedMinutes > 0
              ? 'Spot red hazard prisms in 3D Time-City'
              : 'Zero wasted time logged this week'}
          </p>
        </div>

        <div className="rounded-2xl p-5 glass-panel">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider opacity-70">Reclaimable Opportunity</span>
            <Zap className="h-5 w-5 text-cyan-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-cyan-400">
            {formatHoursDecimal(weekAudit.totalOpportunityMinutes)}h
          </div>
          <p className="mt-1 text-xs opacity-70">
            Across {weekOpportunities.length} open windows this week
          </p>
        </div>
      </div>

      {blocks.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
          <div className="flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            <div className="text-xs">
              <strong>Want to see the dashboard in action?</strong> Load a realistic sample week with 1 click, or start adding your own blocks.
            </div>
          </div>
          <button
            onClick={loadSampleWeek}
            className="rounded-xl bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Load Sample Week
          </button>
        </div>
      )}

      {/* Charts Row: Time Audit Stacked Bar + Life Domain Balance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl p-5 glass-panel lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Weekly Time Audit (Hours)</h3>
              <p className="text-xs opacity-70">Productive investment vs. Wasted drift vs. Open opportunity</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Productive" stackId="a" fill="#3B82F6" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Wasted" stackId="a" fill="#F43F5E" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Opportunity" stackId="a" fill="#06B6D4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Life Domain Balance vs Weekly Targets */}
        <div className="rounded-2xl p-5 glass-panel">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Life Domain Balance</h3>
              <p className="text-xs opacity-70">Logged vs. weekly hour targets</p>
            </div>
            <Target className="h-4 w-4 text-blue-400" />
          </div>

          <div className="space-y-3.5">
            {domainBalanceData.map((dom) => (
              <div key={dom.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dom.color }} />
                    {dom.name}
                  </span>
                  <span className="tabular-nums opacity-80">
                    <strong>{dom.loggedHrs}h</strong> / {dom.weeklyTargetHours}h ({dom.pct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${dom.pct}%`, backgroundColor: dom.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Mini Domain Chart */}
          <div className="mt-5 h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={domainBalanceData} layout="vertical" margin={{ left: -10, right: 10 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} width={72} />
                <Bar dataKey="loggedHrs" radius={[0, 6, 6, 0]}>
                  {domainBalanceData.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Multi-Dimensional Frequency Analysis Studio (Weekday, Activity, Item, Month) */}
      <FrequencyAnalysisPanel />

      {/* Bottom Row: Smart Opportunity Finder + Project Pulse */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Smart Opportunity Finder */}
        <div className="rounded-2xl p-5 glass-panel">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 font-display text-base font-bold">
                <Zap className="h-4 w-4 text-cyan-400" />
                Smart Opportunity Finder
              </h3>
              <p className="text-xs opacity-70">
                Open gaps matched to your highest-leverage unscheduled tasks & workouts
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {actionableOpportunities.length === 0 ? (
              <p className="rounded-xl bg-white/5 p-4 text-xs opacity-75">
                No open opportunity gaps detected for the active week.
              </p>
            ) : (
              actionableOpportunities.map((slot) => {
                const topMatch = slot.suggestions[0];
                return (
                  <div
                    key={slot.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                        <span>{formatShortDay(slot.date).label}</span>
                        <span>·</span>
                        <span>
                          {formatMinutes(slot.startMin)} – {formatMinutes(slot.endMin)}
                        </span>
                        <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px]">
                          {formatDuration(slot.durationMin)} free
                        </span>
                      </div>
                      {topMatch ? (
                        <div className="mt-1 text-xs">
                          <span className="opacity-70">Recommended: </span>
                          <strong>{topMatch.task.title}</strong>
                          <span className="opacity-70"> ({topMatch.task.estimatedMinutes}m)</span>
                        </div>
                      ) : (
                        <div className="mt-1 text-xs opacity-65">
                          Add backlog tasks in Projects to get automatic slot matches.
                        </div>
                      )}
                    </div>

                    {topMatch && (
                      <button
                        onClick={() => fillOpportunityWithTask(slot, topMatch.task)}
                        className="shrink-0 rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                      >
                        1-Click Fill
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Project Health Pulse */}
        <div className="rounded-2xl p-5 glass-panel">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">Project Progress Pulse</h3>
              <p className="text-xs opacity-70">Status health across Work, Fitness & Personal goals</p>
            </div>
            <button
              onClick={() => setActiveTab('projects')}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              Manage All →
            </button>
          </div>

          <div className="space-y-3">
            {projectHealthList.length === 0 ? (
              <p className="rounded-xl bg-white/5 p-4 text-xs opacity-75">
                No active projects yet. Create one in the Projects tab to track milestones and hours.
              </p>
            ) : (
              projectHealthList.slice(0, 5).map((item) => {
                const domain = domains.find((d) => d.id === item.project.domainId);
                const badgeClass =
                  item.status === 'completed'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : item.status === 'on_track'
                      ? 'bg-blue-500/20 text-blue-300'
                      : item.status === 'at_risk'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300';

                return (
                  <div key={item.project.id} className="rounded-xl bg-white/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: domain?.color ?? '#3B82F6' }}
                        />
                        <span className="truncate text-xs font-semibold">{item.project.title}</span>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeClass}`}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${item.progressPercent}%`,
                            backgroundColor: domain?.color ?? '#3B82F6',
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold tabular-nums">{item.progressPercent}%</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] opacity-70">
                      <span>
                        {item.loggedHours}h / {item.project.targetHours}h · {item.milestoneCompleted}/{item.milestoneTotal} milestones
                      </span>
                      <span>{item.statusReason}</span>
                    </div>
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
