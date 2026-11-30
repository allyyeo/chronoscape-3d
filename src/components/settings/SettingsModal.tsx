import React, { useRef, useState } from 'react';
import {
  Calendar,
  Download,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_PERSONAS } from '../../db/defaults';
import { repository } from '../../db/repository';
import { exportBlocksToICS, parseICSToBlocks, syncWithGoogleCalendar } from '../../services/calendarSync';
import type { ExportPayload } from '../../types/models';
import { addDays, createId } from '../../utils/dateUtils';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const {
    domains,
    blocks,
    settings,
    weekStart,
    updateSettings,
    saveDomain,
    deleteDomain,
    saveBlocksBulk,
    loadPersona,
    resetAllData,
    importBackup,
    showToast,
  } = useApp();

  const [newDomName, setNewDomName] = useState('');
  const [newDomColor, setNewDomColor] = useState('#EC4899');
  const [newDomTarget, setNewDomTarget] = useState(5);
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId ?? '');
  const [syncingGoogle, setSyncingGoogle] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const icsInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportJSON = async () => {
    const data = await repository.exportJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronoscape-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup downloaded');
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportPayload;
      await importBackup(parsed);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import backup');
    }
    e.target.value = '';
  };

  const handleExportICS = () => {
    const ics = exportBlocksToICS(blocks);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronoscape-schedule-${new Date().toISOString().slice(0, 10)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${blocks.length} blocks to .ics calendar`);
  };

  const handleImportICS = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseICSToBlocks(text, domains[0]?.id ?? 'dom_work');
      if (imported.length === 0) {
        showToast('No timed events found in .ics file');
      } else {
        await saveBlocksBulk(imported);
        showToast(`Imported ${imported.length} events from .ics calendar!`);
      }
    } catch {
      showToast('Could not parse .ics file');
    }
    e.target.value = '';
  };

  const handleGoogleSync = async () => {
    const cid = googleClientId.trim();
    if (!cid) {
      showToast('Enter your Google OAuth Client ID first');
      return;
    }
    setSyncingGoogle(true);
    try {
      await updateSettings({ googleClientId: cid });
      const weekEnd = addDays(weekStart, 6);
      const res = await syncWithGoogleCalendar(
        cid,
        weekStart,
        weekEnd,
        blocks,
        domains[0]?.id ?? 'dom_work',
      );
      if (res.pulledBlocks.length > 0) {
        await saveBlocksBulk(res.pulledBlocks);
      }
      await updateSettings({ googleLastSyncISO: new Date().toISOString() });
      showToast(`Google Sync complete: pulled ${res.pulledBlocks.length}, pushed ${res.pushedCount}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Calendar sync failed');
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomName.trim()) return;
    await saveDomain({
      id: createId('dom'),
      name: newDomName.trim(),
      color: newDomColor,
      icon: 'Star',
      weeklyTargetHours: Math.max(1, newDomTarget),
    });
    setNewDomName('');
    showToast(`Added life domain "${newDomName.trim()}"`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl p-5 shadow-2xl glass-panel-strong">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-display text-lg font-bold">Settings, Calendar Sync & Backup</h3>
          <button onClick={onClose} className="rounded-lg p-1 opacity-70 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-6 text-xs">
          {/* Appearance & Schedule Window */}
          <section className="space-y-3">
            <h4 className="font-display text-sm font-bold">Appearance & Audit Window</h4>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 p-3">
              <span>Theme Mode</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => updateSettings({ theme: 'light' })}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                    settings.theme === 'light' ? 'bg-blue-600 text-white' : 'soft-surface opacity-75'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" /> Warm Daylight
                </button>
                <button
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                    settings.theme === 'dark' ? 'bg-blue-600 text-white' : 'soft-surface opacity-75'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" /> Warm Dusk
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="rounded-xl bg-white/5 p-3">
                <span className="block opacity-70">Day Start Hour</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={settings.dayStartHour}
                  onChange={(e) => updateSettings({ dayStartHour: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-semibold outline-none"
                />
              </label>
              <label className="rounded-xl bg-white/5 p-3">
                <span className="block opacity-70">Day End Hour</span>
                <input
                  type="number"
                  min={15}
                  max={24}
                  value={settings.dayEndHour}
                  onChange={(e) => updateSettings({ dayEndHour: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-semibold outline-none"
                />
              </label>
              <label className="rounded-xl bg-white/5 p-3">
                <span className="block opacity-70">Min Opportunity (m)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  step={15}
                  value={settings.minOpportunityMinutes}
                  onChange={(e) => updateSettings({ minOpportunityMinutes: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-semibold outline-none"
                />
              </label>
            </div>
          </section>

          {/* Custom Life Domains */}
          <section className="space-y-2.5">
            <h4 className="font-display text-sm font-bold">Life Domains & Weekly Hour Targets</h4>
            <div className="space-y-1.5">
              {domains.map((dom) => (
                <div key={dom.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: dom.color }} />
                    <span className="font-semibold">{dom.name}</span>
                    <span className="opacity-65">({dom.weeklyTargetHours}h/wk target)</span>
                  </div>
                  {domains.length > 1 && (
                    <button
                      onClick={() => deleteDomain(dom.id)}
                      className="rounded p-1 opacity-55 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleAddDomain} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newDomName}
                onChange={(e) => setNewDomName(e.target.value)}
                placeholder="New domain (e.g., Side Hustle, Family)"
                className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 outline-none"
              />
              <input
                type="color"
                value={newDomColor}
                onChange={(e) => setNewDomColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded-lg border border-white/10 bg-transparent"
              />
              <input
                type="number"
                min={1}
                value={newDomTarget}
                onChange={(e) => setNewDomTarget(Number(e.target.value))}
                className="w-16 rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 outline-none"
                title="Weekly Target Hours"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-xl bg-blue-500 px-3 py-1.5 font-semibold text-white hover:bg-blue-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </section>

          {/* Google Calendar & .ics Sync */}
          <section className="space-y-3 rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-400" />
              <h4 className="font-display text-sm font-bold">Google Calendar & .ics Sync</h4>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportICS}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" /> Export .ics
              </button>
              <button
                onClick={() => icsInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold hover:bg-white/15"
              >
                <Upload className="h-3.5 w-3.5" /> Import .ics
              </button>
              <input
                ref={icsInputRef}
                type="file"
                accept=".ics,text/calendar"
                onChange={handleImportICS}
                className="hidden"
              />
            </div>

            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <label className="block opacity-80">
                Google Cloud OAuth Client ID (for live two-way Google Calendar sync)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="xxxx.apps.googleusercontent.com"
                  className="flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-1.5 outline-none"
                />
                <button
                  onClick={handleGoogleSync}
                  disabled={syncingGoogle}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-500 px-3 py-1.5 font-semibold text-white hover:bg-blue-400 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingGoogle ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              </div>
              {settings.googleLastSyncISO && (
                <p className="text-[11px] opacity-65">
                  Last synced: {new Date(settings.googleLastSyncISO).toLocaleString()}
                </p>
              )}
            </div>
          </section>

          {/* Local Backup & Sample Data */}
          <section className="space-y-2.5">
            <h4 className="font-display text-sm font-bold">Data Backup & Preview Tools</h4>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportJSON}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </button>
              <button
                onClick={() => jsonInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold hover:bg-white/15"
              >
                <Upload className="h-3.5 w-3.5" /> Restore JSON
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportJSON}
                className="hidden"
              />
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.id}
                  onClick={async () => {
                    await loadPersona(p.id);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-600/15 px-3 py-2 font-semibold text-amber-800 hover:bg-amber-600/25 dark:text-amber-300"
                >
                  <Sparkles className="h-3.5 w-3.5" /> {p.label} Demo
                </button>
              ))}
              <button
                onClick={async () => {
                  if (window.confirm('Clear all schedules, projects, and tasks?')) {
                    await resetAllData();
                  }
                }}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 font-semibold text-rose-300 hover:bg-rose-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Data
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
