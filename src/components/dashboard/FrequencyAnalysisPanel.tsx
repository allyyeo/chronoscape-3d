import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calendar, Layers, Repeat, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { computeFrequencyAnalysis } from '../../engine/frequencyAnalysis';
import { formatDuration } from '../../utils/dateUtils';

type FreqTab = 'weekday' | 'activity' | 'item' | 'month';

export const FrequencyAnalysisPanel: React.FC = () => {
  const { blocks, domains } = useApp();
  const [tab, setTab] = useState<FreqTab>('weekday');

  const report = useMemo(() => computeFrequencyAnalysis(blocks, domains), [blocks, domains]);

  return (
    <div className="space-y-4 rounded-2xl p-5 glass-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold">
            <Repeat className="h-4 w-4 text-blue-600 dark:text-amber-400" />
            Frequency Analysis Studio
          </h3>
          <p className="text-xs opacity-70">
            Analyze recurring patterns by Day of Week (Mon–Sun), Activity, Item, and Month ({report.totalSessions} total sessions).
          </p>
        </div>

        {/* Dimension Switcher */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl p-1 soft-surface">
          {(
            [
              { id: 'weekday', label: 'Days of Week', icon: Calendar },
              { id: 'activity', label: 'By Activity', icon: Layers },
              { id: 'item', label: 'By Item', icon: Repeat },
              { id: 'month', label: 'By Month', icon: TrendingUp },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id ? 'bg-blue-600 text-white shadow-sm' : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Every Monday, Tuesday, Wednesday... */}
      {tab === 'weekday' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {report.byWeekday.map((day) => (
            <div key={day.weekday} className="flex flex-col rounded-xl p-3 soft-surface">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold">{day.shortLabel}</span>
                <span className="rounded-full bg-blue-600/12 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-amber-400/15 dark:text-amber-300">
                  {day.hours}h
                </span>
              </div>
              <div className="mt-0.5 text-[10px] opacity-65">
                {day.sessions} session{day.sessions === 1 ? '' : 's'}
              </div>

              <div className="mt-2.5 space-y-1.5">
                {day.topItems.length === 0 ? (
                  <p className="text-[10px] italic opacity-45">Open day</p>
                ) : (
                  day.topItems.map((it, idx) => (
                    <div
                      key={`${day.shortLabel}_${idx}`}
                      className="flex items-center gap-1.5 rounded-lg bg-white/70 px-2 py-1 text-[10.5px] dark:bg-white/5"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: it.color }}
                      />
                      <span className="truncate font-medium">{it.title}</span>
                      {it.count > 1 && (
                        <span className="ml-auto shrink-0 text-[9.5px] font-bold opacity-70">
                          {it.count}x
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Frequency By Activity / Domain */}
      {tab === 'activity' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-56 w-full rounded-xl p-3 soft-surface">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.byActivity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f242d',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="sessions" name="Sessions" radius={[6, 6, 0, 0]}>
                  {report.byActivity.map((row) => (
                    <Cell key={row.domainId} fill={row.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2">
            {report.byActivity.map((row) => (
              <div
                key={row.domainId}
                className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs soft-surface"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{row.name}</div>
                    <div className="text-[11px] opacity-70">
                      Peak day: <strong>{row.peakWeekday}</strong> · Avg {formatDuration(row.avgMinutes)}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-bold">
                    {row.sessions}x ({row.sharePercent}%)
                  </div>
                  <div className="text-[11px] opacity-70">{row.hours}h total</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Frequency By Item / Recurring Title */}
      {tab === 'item' && (
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {report.byItem.length === 0 ? (
            <p className="text-xs opacity-65">No items recorded yet.</p>
          ) : (
            report.byItem.map((it) => (
              <div
                key={it.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs soft-surface"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: it.color }} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{it.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          it.count >= 2
                            ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-black/5 opacity-70 dark:bg-white/10'
                        }`}
                      >
                        {it.patternLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] opacity-70">
                      {it.domainName} · Runs on: <strong>{it.weekdays.join(' · ')}</strong>
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className="font-bold">{it.hours}h</div>
                  <div className="text-[11px] opacity-65">avg {formatDuration(it.avgMinutes)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: Frequency By Month */}
      {tab === 'month' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-52 w-full rounded-xl p-3 soft-surface">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.byMonth} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} unit="h" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f242d',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Bar dataKey="hours" name="Total Hours" fill="#3B6FD8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="wastedHours" name="Drift Hours" fill="#D95353" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {report.byMonth.map((m) => (
              <div
                key={m.monthKey}
                className="flex items-center justify-between rounded-xl px-4 py-3 text-xs soft-surface"
              >
                <div>
                  <div className="font-display font-bold">{m.label}</div>
                  <div className="text-[11px] opacity-70">{m.sessions} total sessions</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold text-blue-600 dark:text-blue-400">{m.hours}h logged</div>
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">{m.wastedHours}h drift</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
