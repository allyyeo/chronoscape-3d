import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { OpportunitySlot, TimeBlock } from '../../types/models';
import { addDays, formatDuration, formatMinutes, formatShortDay, getWeekDates, getWeekStart, toDateKey } from '../../utils/dateUtils';
import type { SceneHitData } from './sceneBuilders';
import { type CameraPreset, SceneViewport } from './SceneViewport';

interface View3DPanelProps {
  onOpenNewBlock: (defaults?: { date?: string; startMin?: number; endMin?: number }) => void;
  onEditBlock: (block: TimeBlock) => void;
}

export const View3DPanel: React.FC<View3DPanelProps> = ({ onOpenNewBlock, onEditBlock }) => {
  const {
    domains,
    blocks,
    settings,
    view3DMode,
    setView3DMode,
    weekStart,
    setWeekStart,
    weekAudit,
    weekOpportunities,
    startTimer,
    deleteBlock,
    saveBlock,
    fillOpportunityWithTask,
    loadSampleWeek,
    showToast,
  } = useApp();

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [selectedHit, setSelectedHit] = useState<SceneHitData | null>(null);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const weekBlocks = useMemo(() => {
    const dateSet = new Set(weekDates);
    return blocks.filter((b) => {
      if (!dateSet.has(b.date)) return false;
      if (domainFilter === 'all') return true;
      if (domainFilter === 'wasted') return b.kind === 'wasted' || b.reviewStatus === 'wasted';
      return b.domainId === domainFilter;
    });
  }, [blocks, weekDates, domainFilter]);

  const selectedId =
    selectedHit?.type === 'block'
      ? selectedHit.block?.id ?? null
      : selectedHit?.type === 'opportunity'
        ? selectedHit.slot?.id ?? null
        : null;

  const triggerPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTrigger((n) => n + 1);
  };

  const handleMarkWasted = async (block: TimeBlock) => {
    await saveBlock({ ...block, kind: 'wasted', reviewStatus: 'wasted' });
    setSelectedHit(null);
    showToast(`Marked "${block.title}" as wasted time`);
  };

  const handleDelete = async (block: TimeBlock) => {
    await deleteBlock(block.id);
    setSelectedHit(null);
    showToast(`Deleted "${block.title}"`);
  };

  const handleFillSlot = async (slot: OpportunitySlot, taskId: string) => {
    const suggestion = slot.suggestions.find((s) => s.task.id === taskId);
    if (!suggestion) return;
    await fillOpportunityWithTask(slot, suggestion.task);
    setSelectedHit(null);
  };

  const weekRangeLabel = `${formatShortDay(weekDates[0]).label} – ${formatShortDay(weekDates[6]).label}`;

  return (
    <div className="relative flex h-[calc(100vh-8.5rem)] min-h-[540px] flex-col gap-3 md:h-[calc(100vh-5.5rem)]">
      {/* Top Floating Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5 glass-panel">
        {/* Dual 3D View Switcher */}
        <div className="flex items-center gap-1 rounded-xl bg-slate-900/40 p-1 dark:bg-slate-900/60">
          <button
            onClick={() => setView3DMode('city')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'city'
                ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>3D Time-City</span>
          </button>
          <button
            onClick={() => setView3DMode('calendar')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'calendar'
                ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>3D Spatial Calendar</span>
          </button>
        </div>

        {/* Week Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Previous Week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => setWeekStart(getWeekStart(toDateKey(new Date())))}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold hover:bg-white/10"
            title="Jump to Current Week"
          >
            {weekRangeLabel}
          </button>
          <button
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            className="rounded-lg p-1.5 hover:bg-white/10"
            title="Next Week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Presets & Quick Add */}
        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-1 rounded-xl border border-white/10 px-1.5 py-1 sm:flex">
            <Compass className="ml-1 h-3.5 w-3.5 text-cyan-400" />
            {(['isometric', 'top', 'street'] as CameraPreset[]).map((preset) => (
              <button
                key={preset}
                onClick={() => triggerPreset(preset)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                  cameraPreset === preset
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            onClick={() => onOpenNewBlock()}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Block</span>
          </button>
        </div>
      </div>

      {/* Domain Filter Pills + Mini Live Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDomainFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              domainFilter === 'all'
                ? 'bg-white/15 text-white ring-1 ring-white/25'
                : 'glass-panel text-slate-400 hover:text-slate-200'
            }`}
          >
            All Domains
          </button>
          {domains.map((d) => (
            <button
              key={d.id}
              onClick={() => setDomainFilter(d.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                domainFilter === d.id ? 'ring-2 ring-white/40' : 'opacity-80 hover:opacity-100'
              } glass-panel`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
              <span>{d.name}</span>
            </button>
          ))}
          <button
            onClick={() => setDomainFilter('wasted')}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
              domainFilter === 'wasted' ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/50' : 'glass-panel text-rose-400'
            }`}
          >
            <Flame className="h-3 w-3" />
            <span>Wasted</span>
          </button>
        </div>

        {/* Compact Telemetry Badges */}
        <div className="hidden items-center gap-2 text-xs lg:flex">
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Focus Score: <strong className="text-blue-400">{weekAudit.averageFocusScore}</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Spent: <strong className="text-emerald-400">{formatDuration(weekAudit.totalProductiveMinutes)}</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Wasted: <strong className="text-rose-400">{formatDuration(weekAudit.totalWastedMinutes)}</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Opportunity: <strong className="text-cyan-400">{formatDuration(weekAudit.totalOpportunityMinutes)}</strong>
          </span>
        </div>
      </div>

      {/* Main 3D WebGL Canvas Stage */}
      <div className="relative flex-1 overflow-hidden rounded-2xl border border-white/10 shadow-2xl">
        <SceneViewport
          mode={view3DMode}
          weekStart={weekStart}
          blocks={weekBlocks}
          opportunities={weekOpportunities}
          domains={domains}
          settings={settings}
          theme={settings.theme}
          cameraPreset={cameraPreset}
          cameraTrigger={cameraTrigger}
          selectedId={selectedId}
          onSelect={setSelectedHit}
        />

        {/* Legend Pill (bottom-left) */}
        <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-3 rounded-xl px-3 py-1.5 text-[11px] glass-panel sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
            Productive Tower
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            Wasted / Drift
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-cyan-400 bg-cyan-500/40" />
            Opportunity Pad (Click to Fill)
          </span>
        </div>

        {/* Clean Empty-State Callout (only when user has 0 blocks in current week) */}
        {blocks.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-4 pointer-events-none">
            <div className="pointer-events-auto max-w-md rounded-2xl p-6 text-center shadow-2xl glass-panel-strong">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 text-cyan-400 ring-1 ring-cyan-400/30">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="font-display text-lg font-bold">Your 3D Time-City Awaits</h3>
              <p className="mt-1.5 text-xs leading-relaxed opacity-75">
                Start fresh by scheduling your first time block, or load a realistic sample week to explore how
                productive towers, wasted drift, and pulsing opportunity pads come alive in 3D.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => onOpenNewBlock()}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add First Block
                </button>
                <button
                  onClick={loadSampleWeek}
                  className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Load Sample Week
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Selected 3D Object Floating Inspector Card */}
        {selectedHit && (
          <div className="absolute right-3 top-3 z-20 w-80 max-w-[calc(100%-1.5rem)] rounded-2xl p-4 shadow-2xl glass-panel-strong">
            <div className="flex items-start justify-between gap-2">
              {selectedHit.type === 'block' && selectedHit.block && (
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          selectedHit.block.kind === 'wasted'
                            ? '#F43F5E'
                            : selectedHit.domain?.color ?? '#3B82F6',
                      }}
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                      {selectedHit.block.kind === 'wasted'
                        ? 'Wasted / Drift'
                        : selectedHit.domain?.name ?? 'General'}
                    </span>
                  </div>
                  <h4 className="mt-1 font-display text-base font-bold">{selectedHit.block.title}</h4>
                  <p className="text-xs opacity-75">
                    {formatShortDay(selectedHit.block.date).label} ·{' '}
                    {formatMinutes(selectedHit.block.actualStartMin ?? selectedHit.block.plannedStartMin)} –{' '}
                    {formatMinutes(selectedHit.block.actualEndMin ?? selectedHit.block.plannedEndMin)}
                  </p>
                </div>
              )}

              {selectedHit.type === 'opportunity' && selectedHit.slot && (
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Unutilized Opportunity
                  </span>
                  <h4 className="mt-1 font-display text-base font-bold">
                    {formatDuration(selectedHit.slot.durationMin)} Open Window
                  </h4>
                  <p className="text-xs opacity-75">
                    {formatShortDay(selectedHit.slot.date).label} ·{' '}
                    {formatMinutes(selectedHit.slot.startMin)} – {formatMinutes(selectedHit.slot.endMin)}
                  </p>
                </div>
              )}

              <button
                onClick={() => setSelectedHit(null)}
                className="rounded-lg p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedHit.type === 'block' && selectedHit.block && (
              <div className="mt-3 space-y-2">
                {selectedHit.block.notes && (
                  <p className="rounded-lg bg-white/5 p-2 text-xs opacity-80">{selectedHit.block.notes}</p>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      const b = selectedHit.block!;
                      startTimer({
                        title: b.title,
                        domainId: b.domainId,
                        projectId: b.projectId,
                        blockId: b.id,
                        kind: b.kind,
                      });
                      setSelectedHit(null);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-2.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Play className="h-3.5 w-3.5" /> Start Timer
                  </button>
                  <button
                    onClick={() => {
                      onEditBlock(selectedHit.block!);
                      setSelectedHit(null);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-500/20 px-2.5 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-500/30"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  {selectedHit.block.kind !== 'wasted' && (
                    <button
                      onClick={() => handleMarkWasted(selectedHit.block!)}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                    >
                      <Flame className="h-3.5 w-3.5" /> Mark Wasted
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(selectedHit.block!)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-rose-500/20 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            )}

            {selectedHit.type === 'opportunity' && selectedHit.slot && (
              <div className="mt-3 space-y-2">
                {selectedHit.slot.suggestions.length > 0 ? (
                  <>
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
                      Smart Task Matches
                    </p>
                    {selectedHit.slot.suggestions.map((s) => (
                      <div
                        key={s.task.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{s.task.title}</div>
                          <div className="truncate text-[11px] opacity-75">
                            {s.task.estimatedMinutes}m · {s.reason}
                          </div>
                        </div>
                        <button
                          onClick={() => handleFillSlot(selectedHit.slot!, s.task.id)}
                          className="shrink-0 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
                        >
                          Fill Slot
                        </button>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-xs opacity-75">
                    No unscheduled backlog tasks fit this window yet. Schedule a custom block right here!
                  </p>
                )}

                <button
                  onClick={() => {
                    onOpenNewBlock({
                      date: selectedHit.slot!.date,
                      startMin: selectedHit.slot!.startMin,
                      endMin: Math.min(selectedHit.slot!.endMin, selectedHit.slot!.startMin + 60),
                    });
                    setSelectedHit(null);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-500 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Schedule Custom Block Here
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
