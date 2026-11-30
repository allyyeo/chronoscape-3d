import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  Flag,
  Flame,
  GitBranch,
  Play,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_PERSONAS } from '../../db/defaults';
import { getCorrelatedBlocksForBlock } from '../../engine/projectCorrelation';
import { JourneyTracerView } from '../graph/JourneyTracerView';
import { NodeGraphView } from '../graph/NodeGraphView';
import type { OpportunitySlot, TimeBlock } from '../../types/models';
import {
  addDays,
  formatDuration,
  formatMinutes,
  formatShortDay,
  getWeekDates,
  getWeekStart,
  toDateKey,
} from '../../utils/dateUtils';
import type { SceneHitData } from './sceneBuilders';
import { type CameraPreset, SceneViewport } from './SceneViewport';

interface View3DPanelProps {
  onOpenNewBlock: (defaults?: { date?: string; startMin?: number; endMin?: number }) => void;
  onEditBlock: (block: TimeBlock) => void;
}

export const View3DPanel: React.FC<View3DPanelProps> = ({ onOpenNewBlock, onEditBlock }) => {
  const {
    domains,
    projects,
    blocks,
    settings,
    view3DMode,
    setView3DMode,
    weekStart,
    setWeekStart,
    weekAudit,
    weekOpportunities,
    activePersona,
    loadPersona,
    startTimer,
    deleteBlock,
    saveBlock,
    fillOpportunityWithTask,
    setActiveTab,
    showToast,
  } = useApp();

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [selectedHit, setSelectedHit] = useState<SceneHitData | null>(null);
  const [showFlowArcs, setShowFlowArcs] = useState(true);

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

  const blockCorrelation = useMemo(() => {
    if (selectedHit?.type !== 'block' || !selectedHit.block) return null;
    return getCorrelatedBlocksForBlock(selectedHit.block, weekBlocks, projects, domains);
  }, [selectedHit, weekBlocks, projects, domains]);

  const relatedBlockIds = useMemo(() => {
    if (!showFlowArcs || !blockCorrelation) return undefined;
    return new Set(blockCorrelation.relatedBlocks.map((b) => b.id));
  }, [showFlowArcs, blockCorrelation]);

  const triggerPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTrigger((n) => n + 1);
  };

  const handleMarkWasted = async (block: TimeBlock) => {
    await saveBlock({ ...block, kind: 'wasted', reviewStatus: 'wasted' });
    setSelectedHit(null);
    showToast(`Marked "${block.title}" as distraction / wasted time`);
  };

  const handleDelete = async (block: TimeBlock) => {
    await deleteBlock(block.id);
    setSelectedHit(null);
    showToast(`Removed "${block.title}"`);
  };

  const handleFillSlot = async (slot: OpportunitySlot, taskId: string) => {
    const suggestion = slot.suggestions.find((s) => s.task.id === taskId);
    if (!suggestion) return;
    await fillOpportunityWithTask(slot, suggestion.task);
    setSelectedHit(null);
  };

  const weekRangeLabel = `${formatShortDay(weekDates[0]).label} – ${formatShortDay(weekDates[6]).label}`;

  return (
    <div className="relative flex h-[calc(100vh-8.5rem)] min-h-[560px] flex-col gap-3 md:h-[calc(100vh-5.5rem)]">
      {/* Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5 glass-panel">
        {/* Dual 3D View Switcher */}
        <div className="flex items-center gap-1 rounded-xl p-1 soft-surface">
          <button
            onClick={() => setView3DMode('city')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'city'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>3D Time-City</span>
          </button>
          <button
            onClick={() => setView3DMode('calendar')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'calendar'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>3D Calendar</span>
          </button>
          <button
            onClick={() => setView3DMode('tracer')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'tracer'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>Case Tracer</span>
          </button>
          <button
            onClick={() => setView3DMode('graph')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view3DMode === 'graph'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Node Graph</span>
          </button>
        </div>

        {/* 1-Click Demo Persona Switcher (Fitness Trainer, CEO, Secretary) */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl px-2 py-1 soft-surface">
          <span className="flex items-center gap-1 px-1 text-[11px] font-semibold opacity-70">
            <Users className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Sample Profile:</span>
          </span>
          {DEMO_PERSONAS.map((persona) => {
            const isActive = activePersona === persona.id;
            return (
              <button
                key={persona.id}
                onClick={() => {
                  setDomainFilter('all');
                  setSelectedHit(null);
                  loadPersona(persona.id);
                }}
                title={persona.tagline}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  isActive
                    ? 'bg-amber-600 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                    : 'opacity-75 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10'
                }`}
              >
                {persona.label}
              </button>
            );
          })}
        </div>

        {/* Week Navigation + Camera + Add */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => setWeekStart(addDays(weekStart, -7))}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
              title="Previous Week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setWeekStart(getWeekStart(toDateKey(new Date())))}
              className="rounded-lg px-2 py-1 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10"
              title="Jump to Current Week"
            >
              {weekRangeLabel}
            </button>
            <button
              onClick={() => setWeekStart(addDays(weekStart, 7))}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
              title="Next Week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden items-center gap-1 rounded-xl px-1.5 py-1 soft-surface xl:flex">
            <Compass className="ml-1 h-3.5 w-3.5 opacity-60" />
            {(['isometric', 'top', 'street'] as CameraPreset[]).map((preset) => (
              <button
                key={preset}
                onClick={() => triggerPreset(preset)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                  cameraPreset === preset
                    ? 'bg-blue-600/15 text-blue-700 dark:bg-amber-400/20 dark:text-amber-300'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            onClick={() => onOpenNewBlock()}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Domain Filter Pills + Warm Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDomainFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              domainFilter === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'glass-panel opacity-80 hover:opacity-100'
            }`}
          >
            All Areas
          </button>
          {domains.map((d) => (
            <button
              key={d.id}
              onClick={() => setDomainFilter(d.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                domainFilter === d.id ? 'ring-2 ring-blue-500/60' : 'opacity-85 hover:opacity-100'
              } glass-panel`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
              <span>{d.name}</span>
            </button>
          ))}
          <button
            onClick={() => setDomainFilter('wasted')}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
              domainFilter === 'wasted'
                ? 'bg-rose-600 text-white'
                : 'glass-panel text-rose-600 dark:text-rose-400'
            }`}
          >
            <Flame className="h-3 w-3" />
            <span>Distractions</span>
          </button>
        </div>

        <div className="hidden items-center gap-2 text-xs lg:flex">
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Focus: <strong className="text-blue-600 dark:text-blue-400">{weekAudit.averageFocusScore}/100</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Invested: <strong className="text-emerald-600 dark:text-emerald-400">{formatDuration(weekAudit.totalProductiveMinutes)}</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Drift: <strong className="text-rose-600 dark:text-rose-400">{formatDuration(weekAudit.totalWastedMinutes)}</strong>
          </span>
          <span className="rounded-full px-2.5 py-1 glass-panel">
            Open: <strong className="text-teal-600 dark:text-teal-400">{formatDuration(weekAudit.totalOpportunityMinutes)}</strong>
          </span>
        </div>
      </div>

      {/* Main 3D / Case Tracer / Node Graph Stage */}
      <div className="relative flex-1 overflow-hidden rounded-2xl border border-black/8 shadow-lg dark:border-white/10">
        {view3DMode === 'tracer' ? (
          <JourneyTracerView onEditBlock={onEditBlock} />
        ) : view3DMode === 'graph' ? (
          <NodeGraphView
            weekBlocks={weekBlocks}
            initialBlockId={selectedHit?.type === 'block' ? selectedHit.block?.id : null}
            onEditBlock={onEditBlock}
          />
        ) : (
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
            relatedBlockIds={relatedBlockIds}
            onSelect={setSelectedHit}
          />
        )}

        {/* Warm Legend Pill (3D modes only) */}
        {(view3DMode === 'city' || view3DMode === 'calendar') && (
          <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-3 rounded-xl px-3 py-1.5 text-[11px] glass-panel sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#3B6FD8]" />
              Focused Time
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D95353]" />
              Distraction / Drift
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#2A9DB0] bg-[#2A9DB0]/35" />
              Open Opportunity (Click to Fill)
            </span>
          </div>
        )}

        {/* Empty-State Callout (only if user manually cleared all data) */}
        {blocks.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
            <div className="pointer-events-auto max-w-md rounded-2xl p-6 text-center shadow-2xl glass-panel-strong">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="font-display text-lg font-bold">Ready for Your Schedule</h3>
              <p className="mt-1.5 text-xs leading-relaxed opacity-75">
                Add your first time block, or explore a realistic sample week for a Fitness Trainer, CEO, or Secretary.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {DEMO_PERSONAS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => loadPersona(p.id)}
                    className="rounded-xl bg-amber-600/15 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-600/25 dark:text-amber-300"
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  onClick={() => onOpenNewBlock()}
                  className="flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Add My Own
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Floating Inspector Card (3D modes only) */}
        {selectedHit && (view3DMode === 'city' || view3DMode === 'calendar') && (
          <div className="absolute right-3 top-3 z-20 max-h-[calc(100%-1.5rem)] w-84 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-4 shadow-2xl glass-panel-strong">
            <div className="flex items-start justify-between gap-2">
              {selectedHit.type === 'block' && selectedHit.block && (
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          selectedHit.block.kind === 'wasted'
                            ? '#D95353'
                            : selectedHit.domain?.color ?? '#3B6FD8',
                      }}
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                      {selectedHit.block.kind === 'wasted'
                        ? 'Distraction / Drift'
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
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    Open Opportunity Window
                  </span>
                  <h4 className="mt-1 font-display text-base font-bold">
                    {formatDuration(selectedHit.slot.durationMin)} Available
                  </h4>
                  <p className="text-xs opacity-75">
                    {formatShortDay(selectedHit.slot.date).label} ·{' '}
                    {formatMinutes(selectedHit.slot.startMin)} – {formatMinutes(selectedHit.slot.endMin)}
                  </p>
                </div>
              )}

              <button
                onClick={() => setSelectedHit(null)}
                className="rounded-lg p-1 opacity-70 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedHit.type === 'block' && selectedHit.block && (
              <div className="mt-3 space-y-3">
                {selectedHit.block.notes && (
                  <p className="rounded-lg p-2 text-xs opacity-80 soft-surface">{selectedHit.block.notes}</p>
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
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/15 px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300"
                  >
                    <Play className="h-3.5 w-3.5" /> Start Focus
                  </button>
                  <button
                    onClick={() => {
                      onEditBlock(selectedHit.block!);
                      setSelectedHit(null);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-600/15 px-2.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-600/25 dark:text-blue-300"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  {selectedHit.block.kind !== 'wasted' && (
                    <button
                      onClick={() => handleMarkWasted(selectedHit.block!)}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600/15 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-600/25 dark:text-rose-300"
                    >
                      <Flame className="h-3.5 w-3.5" /> Mark Drift
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(selectedHit.block!)}
                    className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold soft-surface hover:bg-rose-500/20 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>

                {/* Live Block Correlation & 3D Flow Arcs Panel */}
                {blockCorrelation && (
                  <div className="space-y-2.5 border-t border-black/8 pt-3 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-amber-300">
                        <GitBranch className="h-3.5 w-3.5" />
                        {blockCorrelation.relationLabel}
                      </span>
                      <button
                        onClick={() => setShowFlowArcs((v) => !v)}
                        className="rounded-md px-2 py-0.5 text-[10px] font-semibold soft-surface hover:opacity-100"
                      >
                        {showFlowArcs ? 'Hide 3D Arcs' : 'Show 3D Arcs'}
                      </button>
                    </div>

                    <div className="text-[11px] opacity-75">
                      <strong>{blockCorrelation.relatedBlocks.length}</strong> connected blocks this week ·{' '}
                      <strong>{blockCorrelation.totalRelatedHours}h</strong> total flow
                    </div>

                    {blockCorrelation.relatedBlocks.length > 1 && (
                      <div className="space-y-1">
                        {blockCorrelation.relatedBlocks.map((rb) => {
                          const isCurrent = rb.id === selectedHit.block?.id;
                          const rbDom = domains.find((d) => d.id === rb.domainId);
                          return (
                            <button
                              key={rb.id}
                              onClick={() => setSelectedHit({ type: 'block', block: rb, domain: rbDom })}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                                isCurrent
                                  ? 'bg-blue-600/15 font-semibold text-blue-800 ring-1 ring-blue-500/30 dark:bg-amber-400/15 dark:text-amber-200'
                                  : 'soft-surface hover:bg-blue-500/10'
                              }`}
                            >
                              <span className="truncate">{rb.title}</span>
                              <span className="shrink-0 opacity-70">{formatShortDay(rb.date).label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {blockCorrelation.sameDayBlocks.length > 0 && (
                      <div className="pt-1">
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider opacity-60">
                          Co-occurring on {formatShortDay(selectedHit.block.date).label}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {blockCorrelation.sameDayBlocks.map((sb) => {
                            const sbDom = domains.find((d) => d.id === sb.domainId);
                            return (
                              <button
                                key={sb.id}
                                onClick={() => setSelectedHit({ type: 'block', block: sb, domain: sbDom })}
                                className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium soft-surface hover:bg-blue-500/15"
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: sb.kind === 'wasted' ? '#D95353' : sbDom?.color ?? '#3B6FD8' }}
                                />
                                <span className="max-w-[120px] truncate">{sb.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <button
                      onClick={() => setView3DMode('graph')}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-[11px] font-semibold text-white shadow-sm hover:bg-blue-500"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Explore in Node Graph & Mini-Map
                    </button>

                    <button
                      onClick={() => setActiveTab('projects')}
                      className="w-full rounded-xl py-1.5 text-[11px] font-semibold text-blue-600 hover:bg-blue-500/10 dark:text-amber-300"
                    >
                      Open Full Frequency & Correlation Charts →
                    </button>
                  </div>
                )}
              </div>
            )}

            {selectedHit.type === 'opportunity' && selectedHit.slot && (
              <div className="mt-3 space-y-2">
                {selectedHit.slot.suggestions.length > 0 ? (
                  <>
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-65">
                      Suggested Ways to Use This Time
                    </p>
                    {selectedHit.slot.suggestions.map((s) => (
                      <div
                        key={s.task.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-teal-600/20 bg-teal-600/10 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{s.task.title}</div>
                          <div className="truncate text-[11px] opacity-75">
                            {s.task.estimatedMinutes}m · {s.reason}
                          </div>
                        </div>
                        <button
                          onClick={() => handleFillSlot(selectedHit.slot!, s.task.id)}
                          className="shrink-0 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-500"
                        >
                          Fill Slot
                        </button>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-xs opacity-75">
                    No unscheduled tasks fit this window yet. Schedule a custom block right here!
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
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Schedule Block Here
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
