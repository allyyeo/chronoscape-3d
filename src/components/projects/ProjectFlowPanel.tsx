import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Clock, GitBranch, Search, Sparkles, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { computeProjectCorrelation } from '../../engine/projectCorrelation';
import { formatDuration, formatMinutes, formatShortDay } from '../../utils/dateUtils';

interface ProjectFlowPanelProps {
  selectedProjectId: string;
  onSelectProjectId: (id: string) => void;
}

export const ProjectFlowPanel: React.FC<ProjectFlowPanelProps> = ({
  selectedProjectId,
  onSelectProjectId,
}) => {
  const { projects, blocks, domains, settings } = useApp();
  const [keyword, setKeyword] = useState('');

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? projects[0],
    [projects, selectedProjectId],
  );

  const report = useMemo(
    () =>
      computeProjectCorrelation({
        project: keyword.trim() ? undefined : selectedProject,
        keyword: keyword.trim() || undefined,
        blocks,
        domains,
        settings,
      }),
    [selectedProject, keyword, blocks, domains, settings],
  );

  return (
    <div className="space-y-4 rounded-2xl p-5 glass-panel">
      {/* Header + Project Selector & Keyword Mention Search */}
      <div className="flex flex-col justify-between gap-3 border-b border-black/8 pb-4 dark:border-white/10 lg:flex-row lg:items-center">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold">
            <GitBranch className="h-4 w-4 text-blue-600 dark:text-amber-400" />
            Project Flow, Frequency & Correlation Analysis
          </h3>
          <p className="mt-0.5 text-xs opacity-75">
            Select a project—or type any keyword you mention in your blocks—to inspect its chronological flow, cadence, peak hours, and cross-activity correlations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProject?.id ?? ''}
            onChange={(e) => {
              setKeyword('');
              onSelectProjectId(e.target.value);
            }}
            className="rounded-xl border border-black/10 bg-white/80 px-3 py-2 text-xs font-semibold outline-none dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Project: {p.title}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Or search mention (e.g. Board, Run)..."
              className="w-56 rounded-xl border border-black/10 bg-white/80 py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-500 dark:border-white/10 dark:bg-white/5"
            />
          </div>
        </div>
      </div>

      {/* Top Frequency & Correlation KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl p-3.5 soft-surface">
          <div className="text-[11px] font-medium opacity-70">Total Flow & Frequency</div>
          <div className="mt-1 font-display text-xl font-bold text-blue-600 dark:text-blue-400">
            {report.totalSessions} sessions
          </div>
          <div className="text-[11px] opacity-70">
            {report.totalHours}h total · avg {formatDuration(report.avgSessionMinutes)}/session
          </div>
        </div>

        <div className="rounded-xl p-3.5 soft-surface">
          <div className="text-[11px] font-medium opacity-70">Rhythm & Cadence</div>
          <div className="mt-1 font-display text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {report.peakTimeOfDay}
          </div>
          <div className="text-[11px] opacity-70">
            {report.avgCadenceDays !== null
              ? `Every ${report.avgCadenceDays} days on avg`
              : 'Single-day activity so far'}
          </div>
        </div>

        <div className="rounded-xl p-3.5 soft-surface">
          <div className="text-[11px] font-medium opacity-70">Focus Score Correlation</div>
          <div className="mt-1 flex items-baseline gap-1.5 font-display text-xl font-bold">
            <span>{report.avgFocusOnProjectDays}</span>
            {report.focusDelta !== 0 && (
              <span
                className={`text-xs font-semibold ${
                  report.focusDelta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                ({report.focusDelta > 0 ? '+' : ''}
                {report.focusDelta} vs other days)
              </span>
            )}
          </div>
          <div className="text-[11px] opacity-70">Avg Focus Score on active days</div>
        </div>

        <div className="rounded-xl p-3.5 soft-surface">
          <div className="text-[11px] font-medium opacity-70">Distraction Drift Correlation</div>
          <div className="mt-1 font-display text-xl font-bold text-amber-600 dark:text-amber-400">
            {formatDuration(report.avgDriftOnProjectDaysMin)}
          </div>
          <div className="text-[11px] opacity-70">
            vs {formatDuration(report.avgDriftOnOtherDaysMin)} on non-project days
          </div>
        </div>
      </div>

      {/* Frequency Charts + Co-Occurrence Correlations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Day-of-Week Frequency Bar Chart */}
        <div className="rounded-xl p-4 soft-surface lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Activity className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Day-of-Week Frequency ({report.queryLabel})
            </span>
            <div className="flex items-center gap-2 text-[11px] opacity-75">
              {report.timeOfDayFreq.map((t) => (
                <span key={t.label}>
                  {t.label}: <strong>{t.hours}h</strong>
                </span>
              ))}
            </div>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.dayOfWeekFreq} margin={{ top: 5, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" stroke="#78716c" fontSize={11} />
                <YAxis stroke="#78716c" fontSize={11} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f242d',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="hours" name="Hours" fill="#3B6FD8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Same-Day Co-Occurrence Correlations */}
        <div className="rounded-xl p-4 soft-surface">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-bold">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            What Co-Occurs on These Days
          </div>
          {report.coOccurrences.length === 0 ? (
            <p className="text-xs opacity-65">No co-occurring activities detected yet.</p>
          ) : (
            <div className="space-y-2.5">
              {report.coOccurrences.map((co) => (
                <div key={co.domainId}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: co.color }} />
                      {co.domainName}
                    </span>
                    <span className="opacity-75">
                      <strong>{co.coPercent}%</strong> of days ({formatDuration(co.avgMinutesOnProjectDays)}/d)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${co.coPercent}%`, backgroundColor: co.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Entire Chronological Flow Thread */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold">
            <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Chronological Project Flow ({report.steps.length} touchpoints)
          </span>
        </div>

        {report.steps.length === 0 ? (
          <p className="rounded-xl p-4 text-xs opacity-70 soft-surface">
            No sessions matched {report.queryLabel}. Link blocks to this project or mention its name in any time block title/notes.
          </p>
        ) : (
          <div className="relative space-y-2 pl-4 before:absolute before:bottom-3 before:left-1.5 before:top-3 before:w-0.5 before:bg-blue-500/25">
            {report.steps.map((step, i) => {
              const start = step.block.actualStartMin ?? step.block.plannedStartMin;
              const end = step.block.actualEndMin ?? step.block.plannedEndMin;
              return (
                <div
                  key={`${step.block.id}_${i}`}
                  className="relative flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs soft-surface"
                >
                  <span className="absolute -left-[15px] h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-[var(--bg-canvas)]" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{step.block.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          step.matchedBy === 'linked'
                            ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300'
                            : 'bg-amber-600/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {step.matchedBy === 'linked' ? 'Linked' : 'Mention Match'}
                      </span>
                      <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] opacity-75 dark:bg-white/10">
                        {step.timeOfDay}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] opacity-70">
                      <Clock className="h-3 w-3" />
                      <span>
                        {formatShortDay(step.block.date).label} · {formatMinutes(start)} – {formatMinutes(end)} ({formatDuration(step.durationMin)})
                      </span>
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-semibold tabular-nums opacity-80">
                    Cumulative: <span className="text-blue-600 dark:text-blue-400">{step.cumulativeHours}h</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
