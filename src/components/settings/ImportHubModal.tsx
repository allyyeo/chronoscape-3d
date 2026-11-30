import React, { useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  parseCSVToBlocks,
  parseICSToBlocks,
  syncWithGoogleCalendar,
} from '../../services/calendarSync';
import type { Project } from '../../types/models';
import { addDays, createId, toDateKey } from '../../utils/dateUtils';

interface ImportHubModalProps {
  onClose: () => void;
}

export const ImportHubModal: React.FC<ImportHubModalProps> = ({ onClose }) => {
  const {
    domains,
    projects,
    blocks,
    settings,
    weekStart,
    saveBlocksBulk,
    saveProject,
    updateSettings,
    setActiveTab,
    showToast,
  } = useApp();

  const [targetDomainId, setTargetDomainId] = useState(domains[0]?.id ?? 'dom_work');
  const [targetProjectId, setTargetProjectId] = useState('');
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId ?? '');
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  const icsInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [csvSource, setCsvSource] = useState<'notion' | 'microsoft' | 'csv'>('notion');

  const handleICSFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseICSToBlocks(text, targetDomainId).map((b) => ({
        ...b,
        projectId: targetProjectId || b.projectId,
        reviewStatus: 'pending' as const,
      }));
      if (parsed.length === 0) {
        showToast('No timed calendar events found in this .ics file.');
      } else {
        await saveBlocksBulk(parsed);
        setImportSummary(`Imported ${parsed.length} events from ${file.name}. Queued for Human Review!`);
        showToast(`Imported ${parsed.length} calendar events`);
      }
    } catch {
      showToast('Could not read .ics file.');
    }
    e.target.value = '';
  };

  const handleCSVFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { blocks: parsed, detectedCaseNames } = parseCSVToBlocks(text, targetDomainId, csvSource);
      if (parsed.length === 0) {
        showToast('No rows with valid titles found in this CSV.');
      } else {
        // Auto-create Case/Project threads for detected case names if no target project chosen
        const createdMap = new Map<string, string>();
        if (!targetProjectId && detectedCaseNames.length > 0) {
          for (const name of detectedCaseNames.slice(0, 6)) {
            const existing = projects.find((p) => p.title.toLowerCase() === name.toLowerCase());
            if (existing) {
              createdMap.set(name.toLowerCase(), existing.id);
            } else {
              const newProj: Project = {
                id: createId('proj'),
                domainId: targetDomainId,
                title: name,
                description: `Auto-created from ${csvSource.toUpperCase()} import`,
                targetHours: 10,
                milestones: [],
                createdAt: toDateKey(new Date()),
              };
              await saveProject(newProj);
              createdMap.set(name.toLowerCase(), newProj.id);
            }
          }
        }

        const linked = parsed.map((b) => {
          if (targetProjectId) return { ...b, projectId: targetProjectId };
          for (const [k, pid] of createdMap.entries()) {
            if (b.title.toLowerCase().includes(k)) return { ...b, projectId: pid };
          }
          return b;
        });

        await saveBlocksBulk(linked);
        setImportSummary(
          `Imported ${linked.length} items from ${file.name}${
            createdMap.size > 0 ? ` and linked ${createdMap.size} Case Thread(s)` : ''
          }. Ready for Human Review & Tracing!`,
        );
        showToast(`Imported ${linked.length} events from ${csvSource.toUpperCase()}`);
      }
    } catch {
      showToast('Could not parse CSV file.');
    }
    e.target.value = '';
  };

  const handleGoogleSync = async () => {
    const cid = googleClientId.trim();
    if (!cid) {
      showToast('Paste your Google OAuth Client ID to sync live, or upload a Google .ics export below.');
      return;
    }
    setSyncingGoogle(true);
    try {
      await updateSettings({ googleClientId: cid });
      const res = await syncWithGoogleCalendar(
        cid,
        weekStart,
        addDays(weekStart, 6),
        blocks,
        targetDomainId,
      );
      if (res.pulledBlocks.length > 0) {
        const tagged = res.pulledBlocks.map((b) => ({
          ...b,
          projectId: targetProjectId || b.projectId,
        }));
        await saveBlocksBulk(tagged);
      }
      await updateSettings({ googleLastSyncISO: new Date().toISOString() });
      setImportSummary(`Google Calendar synced: pulled ${res.pulledBlocks.length} events, pushed ${res.pushedCount}.`);
      showToast(`Google Calendar synced (${res.pulledBlocks.length} pulled)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Calendar sync failed');
    } finally {
      setSyncingGoogle(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 shadow-2xl glass-panel-strong">
        <div className="flex items-center justify-between border-b border-black/8 pb-3 dark:border-white/10">
          <div>
            <h3 className="font-display text-lg font-bold">Import Calendar & Notion Schedule</h3>
            <p className="text-xs opacity-70">
              Bring in events from Notion, Google Calendar, Microsoft Outlook/365, Apple Calendar, or any `.ics`/`.csv` tool.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 opacity-70 hover:bg-black/5 dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {/* Default Target Domain & Case Thread */}
          <div className="grid grid-cols-1 gap-2.5 rounded-xl p-3 soft-surface sm:grid-cols-2">
            <label>
              <span className="mb-1 block font-semibold opacity-75">Assign Imported Events to Life Domain</span>
              <select
                value={targetDomainId}
                onChange={(e) => setTargetDomainId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-white/90 px-3 py-2 font-medium outline-none dark:border-white/10 dark:bg-slate-900"
              >
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1 block font-semibold opacity-75">Link to Case / Project Thread (Optional)</span>
              <select
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-white/90 px-3 py-2 font-medium outline-none dark:border-white/10 dark:bg-slate-900"
              >
                <option value="">Auto-detect from file / Review later</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 4 Provider Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Notion */}
            <div className="flex flex-col justify-between rounded-2xl border border-black/8 p-4 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-bold">
                  <FileSpreadsheet className="h-4 w-4 text-slate-800 dark:text-slate-200" />
                  Notion Calendar / Database
                </div>
                <p className="mt-1 opacity-70">
                  Export your Notion calendar or project table as <strong>CSV</strong> (`Name`, `Date`, `Status`, `Project`, `Notes`). Automatically links cases for Tracing.
                </p>
              </div>
              <button
                onClick={() => {
                  setCsvSource('notion');
                  setTimeout(() => csvInputRef.current?.click(), 0);
                }}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                <Upload className="h-3.5 w-3.5" /> Import Notion CSV
              </button>
            </div>

            {/* Microsoft Outlook / 365 */}
            <div className="flex flex-col justify-between rounded-2xl border border-black/8 p-4 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-bold">
                  <Calendar className="h-4 w-4 text-blue-600" />
                  Microsoft Outlook / 365
                </div>
                <p className="mt-1 opacity-70">
                  Import Outlook Web or Desktop calendar exports in either <strong>.ics</strong> or <strong>.csv</strong> format (`Subject`, `Start Date`, `Start Time`, `End Time`).
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => icsInputRef.current?.click()}
                  className="flex items-center justify-center gap-1 rounded-xl bg-blue-600 py-2 font-semibold text-white hover:bg-blue-500"
                >
                  <Upload className="h-3.5 w-3.5" /> .ICS File
                </button>
                <button
                  onClick={() => {
                    setCsvSource('microsoft');
                    setTimeout(() => csvInputRef.current?.click(), 0);
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl bg-blue-600/15 py-2 font-semibold text-blue-700 hover:bg-blue-600/25 dark:text-blue-300"
                >
                  <Upload className="h-3.5 w-3.5" /> .CSV File
                </button>
              </div>
            </div>

            {/* Google Calendar */}
            <div className="flex flex-col justify-between rounded-2xl border border-black/8 p-4 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-bold">
                  <RefreshCw className="h-4 w-4 text-emerald-600" />
                  Google Calendar
                </div>
                <p className="mt-1 opacity-70">
                  Sync live with your Google OAuth Client ID, or import an exported Google Calendar <strong>.ics</strong> file instantly.
                </p>
                <input
                  type="text"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="Optional: xxxx.apps.googleusercontent.com"
                  className="mt-2 w-full rounded-lg border border-black/10 bg-white/80 px-2.5 py-1.5 text-[11px] outline-none dark:border-white/10 dark:bg-white/5"
                />
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleGoogleSync}
                  disabled={syncingGoogle}
                  className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingGoogle ? 'animate-spin' : ''}`} /> Live Sync
                </button>
                <button
                  onClick={() => icsInputRef.current?.click()}
                  className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600/15 py-2 font-semibold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload .ICS
                </button>
              </div>
            </div>

            {/* Apple / Any Common Calendar */}
            <div className="flex flex-col justify-between rounded-2xl border border-black/8 p-4 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-bold">
                  <FileText className="h-4 w-4 text-amber-600" />
                  Apple / Zoho / Fastmail / Any Tool
                </div>
                <p className="mt-1 opacity-70">
                  Any calendar supporting standard <strong>iCalendar (.ics)</strong> or spreadsheet <strong>.csv</strong> imports cleanly into your Human Review queue.
                </p>
              </div>
              <button
                onClick={() => icsInputRef.current?.click()}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 py-2 font-semibold text-white hover:bg-amber-500"
              >
                <Upload className="h-3.5 w-3.5" /> Upload Universal .ICS
              </button>
            </div>
          </div>

          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleICSFile}
            className="hidden"
          />
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCSVFile}
            className="hidden"
          />

          {/* Post-Import Human Review Call-to-Action */}
          {importSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{importSummary}</span>
              </div>
              <button
                onClick={() => {
                  setActiveTab('review');
                  onClose();
                }}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
              >
                Open Human Review →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
