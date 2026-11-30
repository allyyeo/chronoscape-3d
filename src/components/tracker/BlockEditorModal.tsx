import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { BlockKind, ReviewStatus, TimeBlock } from '../../types/models';
import { createId, formatMinutes, parseTimeInput, toDateKey } from '../../utils/dateUtils';

interface BlockEditorModalProps {
  initialBlock?: TimeBlock | null;
  defaults?: { date?: string; startMin?: number; endMin?: number } | null;
  onClose: () => void;
}

export const BlockEditorModal: React.FC<BlockEditorModalProps> = ({
  initialBlock,
  defaults,
  onClose,
}) => {
  const { domains, projects, saveBlock, showToast } = useApp();

  const [title, setTitle] = useState(initialBlock?.title ?? '');
  const [date, setDate] = useState(initialBlock?.date ?? defaults?.date ?? toDateKey(new Date()));
  const [startStr, setStartStr] = useState(
    formatMinutes(initialBlock?.plannedStartMin ?? defaults?.startMin ?? 9 * 60),
  );
  const [endStr, setEndStr] = useState(
    formatMinutes(initialBlock?.plannedEndMin ?? defaults?.endMin ?? 10 * 60),
  );
  const [domainId, setDomainId] = useState(initialBlock?.domainId ?? domains[0]?.id ?? 'dom_work');
  const [projectId, setProjectId] = useState(initialBlock?.projectId ?? '');
  const [kind, setKind] = useState<BlockKind>(initialBlock?.kind ?? 'productive');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(initialBlock?.reviewStatus ?? 'pending');
  const [notes, setNotes] = useState(initialBlock?.notes ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const startMin = parseTimeInput(startStr);
    const endMin = Math.max(startMin + 15, parseTimeInput(endStr));

    const block: TimeBlock = {
      id: initialBlock?.id ?? createId('blk'),
      title: title.trim(),
      domainId,
      projectId: projectId || undefined,
      taskId: initialBlock?.taskId,
      date,
      plannedStartMin: startMin,
      plannedEndMin: endMin,
      actualStartMin: initialBlock?.actualStartMin,
      actualEndMin: initialBlock?.actualEndMin,
      kind,
      reviewStatus: kind === 'wasted' ? 'wasted' : reviewStatus,
      notes: notes.trim() || undefined,
      externalCalendarId: initialBlock?.externalCalendarId,
    };

    await saveBlock(block);
    showToast(initialBlock ? 'Time block updated' : 'Time block scheduled');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl p-5 shadow-2xl glass-panel-strong">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold">
            {initialBlock ? 'Edit Time Block' : 'Schedule / Quick-Log Block'}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 opacity-70 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-medium opacity-75">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Deep Work Sprint, 5K Run, Social Scrolling..."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-blue-400"
              autoFocus
            />
          </div>

          {/* Kind Selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'productive', label: 'Productive', active: 'bg-blue-500 text-white' },
                { id: 'wasted', label: 'Wasted / Drift', active: 'bg-rose-500 text-white' },
                { id: 'break', label: 'Break / Rest', active: 'bg-slate-600 text-white' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={`rounded-xl px-2 py-2 font-semibold transition ${
                  kind === opt.id ? opt.active : 'bg-white/5 opacity-75 hover:opacity-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block font-medium opacity-75">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 outline-none focus:border-blue-400"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium opacity-75">Start</label>
              <input
                type="time"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 outline-none focus:border-blue-400"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium opacity-75">End</label>
              <input
                type="time"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 outline-none focus:border-blue-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium opacity-75">Life Domain</label>
              <select
                value={domainId}
                onChange={(e) => setDomainId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none"
              >
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium opacity-75">Project (Optional)</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none"
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {kind !== 'wasted' && (
            <div>
              <label className="mb-1 block font-medium opacity-75">Review Status</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as ReviewStatus)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none"
              >
                <option value="pending">Scheduled (Pending)</option>
                <option value="done">Completed on Time</option>
                <option value="overrun">Overrun</option>
                <option value="missed">Missed</option>
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium opacity-75">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context, reflection, or trigger for distraction..."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 font-semibold opacity-75 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-2 font-semibold text-white shadow-lg shadow-blue-500/25 hover:brightness-110"
            >
              {initialBlock ? 'Save Changes' : 'Add Block'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
