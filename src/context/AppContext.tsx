import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_DOMAINS, DEFAULT_SETTINGS, DEMO_PERSONAS, type DemoPersonaId } from '../db/defaults';
import { repository } from '../db/repository';
import { findWeekOpportunitySlots } from '../engine/opportunityFinder';
import { computeProjectHealth } from '../engine/projectHealth';
import { computeWeekAudit } from '../engine/timeAudit';
import type {
  ActiveTab,
  ActiveTimer,
  BlockKind,
  ExportPayload,
  LifeDomain,
  OpportunitySlot,
  Project,
  ProjectHealthMetrics,
  TaskItem,
  TimeBlock,
  UserSettings,
  View3DMode,
  WeekAudit,
} from '../types/models';
import { createId, getCurrentMinutesOfDay, getWeekStart, toDateKey } from '../utils/dateUtils';

const TIMER_STORAGE_KEY = 'chronoscape_active_timer_v1';

interface AppContextValue {
  ready: boolean;
  domains: LifeDomain[];
  projects: Project[];
  tasks: TaskItem[];
  blocks: TimeBlock[];
  settings: UserSettings;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  view3DMode: View3DMode;
  setView3DMode: (mode: View3DMode) => void;
  weekStart: string;
  setWeekStart: (weekStart: string) => void;
  weekAudit: WeekAudit;
  weekOpportunities: OpportunitySlot[];
  projectHealthList: ProjectHealthMetrics[];
  activeTimer: ActiveTimer | null;
  activePersona: DemoPersonaId | null;
  toast: string | null;
  showToast: (msg: string) => void;

  // CRUD actions
  saveBlock: (block: TimeBlock) => Promise<void>;
  saveBlocksBulk: (blocks: TimeBlock[]) => Promise<void>;
  deleteBlock: (id: string) => Promise<void>;
  saveProject: (project: Project) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  saveTask: (task: TaskItem) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  saveDomain: (domain: LifeDomain) => Promise<void>;
  deleteDomain: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;

  // Opportunity filler
  fillOpportunityWithTask: (slot: OpportunitySlot, task: TaskItem) => Promise<void>;

  // Live Timer actions
  startTimer: (opts: { title: string; domainId: string; projectId?: string; blockId?: string; kind?: BlockKind }) => void;
  togglePauseTimer: () => void;
  stopAndSaveTimer: (overrideKind?: BlockKind) => Promise<void>;
  discardTimer: () => void;

  // Data utilities
  loadPersona: (persona: DemoPersonaId) => Promise<void>;
  loadSampleWeek: () => Promise<void>;
  resetAllData: () => Promise<void>;
  importBackup: (payload: ExportPayload) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [domains, setDomains] = useState<LifeDomain[]>(DEFAULT_DOMAINS);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [blocks, setBlocks] = useState<TimeBlock[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<ActiveTab>('3d');
  const [view3DMode, setView3DMode] = useState<View3DMode>('city');
  const [weekStart, setWeekStart] = useState<string>(() => getWeekStart(toDateKey(new Date())));
  const [activePersona, setActivePersona] = useState<DemoPersonaId | null>(() => {
    try {
      const saved = localStorage.getItem('chronoscape_seeded_v2');
      if (saved === 'fitness_trainer' || saved === 'ceo' || saved === 'secretary') return saved;
      return 'ceo';
    } catch {
      return 'ceo';
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(() => {
    try {
      const raw = localStorage.getItem(TIMER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ActiveTimer) : null;
    } catch {
      return null;
    }
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist timer to localStorage so reload never loses a running session
  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(TIMER_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeTimer]);

  // Apply Dark / Light theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [settings.theme]);

  // Hydrate from IndexedDB
  useEffect(() => {
    let mounted = true;
    repository.loadAll().then((snap) => {
      if (!mounted) return;
      setDomains(snap.domains);
      setProjects(snap.projects);
      setTasks(snap.tasks);
      setBlocks(snap.blocks);
      setSettings(snap.settings);
      setView3DMode(snap.settings.default3DView);
      setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const weekAudit = useMemo(
    () => computeWeekAudit(weekStart, blocks, settings),
    [weekStart, blocks, settings],
  );

  const weekOpportunities = useMemo(
    () => findWeekOpportunitySlots(weekStart, blocks, tasks, domains, weekAudit, settings),
    [weekStart, blocks, tasks, domains, weekAudit, settings],
  );

  const projectHealthList = useMemo(
    () =>
      projects
        .filter((p) => !p.archived)
        .map((p) => computeProjectHealth(p, blocks)),
    [projects, blocks],
  );

  const saveBlock = useCallback(async (block: TimeBlock) => {
    await repository.saveBlock(block);
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === block.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = block;
        return next;
      }
      return [...prev, block];
    });
  }, []);

  const saveBlocksBulk = useCallback(async (incoming: TimeBlock[]) => {
    await repository.saveBlocksBulk(incoming);
    setBlocks((prev) => {
      const map = new Map(prev.map((b) => [b.id, b]));
      for (const b of incoming) map.set(b.id, b);
      return Array.from(map.values());
    });
  }, []);

  const deleteBlock = useCallback(async (id: string) => {
    await repository.deleteBlock(id);
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const saveProject = useCallback(async (project: Project) => {
    await repository.saveProject(project);
    setProjects((prev) => {
      const idx = prev.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = project;
        return next;
      }
      return [...prev, project];
    });
  }, []);

  const deleteProject = useCallback(async (id: string) => {
    await repository.deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const saveTask = useCallback(async (task: TaskItem) => {
    await repository.saveTask(task);
    setTasks((prev) => {
      const idx = prev.findIndex((t) => t.id === task.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = task;
        return next;
      }
      return [...prev, task];
    });
  }, []);

  const deleteTask = useCallback(async (id: string) => {
    await repository.deleteTask(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const saveDomain = useCallback(async (domain: LifeDomain) => {
    await repository.saveDomain(domain);
    setDomains((prev) => {
      const idx = prev.findIndex((d) => d.id === domain.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = domain;
        return next;
      }
      return [...prev, domain];
    });
  }, []);

  const deleteDomain = useCallback(async (id: string) => {
    await repository.deleteDomain(id);
    setDomains((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const updated: UserSettings = { ...settings, ...patch, id: 'singleton' };
      await repository.saveSettings(updated);
      setSettings(updated);
    },
    [settings],
  );

  const fillOpportunityWithTask = useCallback(
    async (slot: OpportunitySlot, task: TaskItem) => {
      const endMin = Math.min(slot.endMin, slot.startMin + task.estimatedMinutes);
      const newBlock: TimeBlock = {
        id: createId('blk'),
        title: task.title,
        domainId: task.domainId,
        projectId: task.projectId,
        taskId: task.id,
        date: slot.date,
        plannedStartMin: slot.startMin,
        plannedEndMin: endMin,
        kind: 'productive',
        reviewStatus: 'pending',
        notes: 'Scheduled from Smart Opportunity Finder',
      };
      await saveBlock(newBlock);
      showToast(`Scheduled "${task.title}" into opportunity slot!`);
    },
    [saveBlock, showToast],
  );

  // Live timer controls
  const startTimer = useCallback(
    (opts: { title: string; domainId: string; projectId?: string; blockId?: string; kind?: BlockKind }) => {
      setActiveTimer({
        blockId: opts.blockId,
        title: opts.title,
        domainId: opts.domainId,
        projectId: opts.projectId,
        startedAtMs: Date.now(),
        accumulatedMs: 0,
        isPaused: false,
        kind: opts.kind ?? 'productive',
      });
      showToast(`Timer started: ${opts.title}`);
    },
    [showToast],
  );

  const togglePauseTimer = useCallback(() => {
    setActiveTimer((prev) => {
      if (!prev) return null;
      if (prev.isPaused) {
        return { ...prev, isPaused: false, startedAtMs: Date.now() };
      }
      const elapsed = Date.now() - prev.startedAtMs;
      return { ...prev, isPaused: true, accumulatedMs: prev.accumulatedMs + elapsed };
    });
  }, []);

  const stopAndSaveTimer = useCallback(
    async (overrideKind?: BlockKind) => {
      if (!activeTimer) return;
      const totalMs =
        activeTimer.accumulatedMs + (activeTimer.isPaused ? 0 : Date.now() - activeTimer.startedAtMs);
      const durationMin = Math.max(5, Math.round(totalMs / 60000));
      const nowMin = getCurrentMinutesOfDay();
      const startMin = Math.max(0, nowMin - durationMin);
      const endMin = Math.min(1440, startMin + durationMin);
      const finalKind = overrideKind ?? activeTimer.kind;

      const existing = activeTimer.blockId ? blocks.find((b) => b.id === activeTimer.blockId) : undefined;
      if (existing) {
        await saveBlock({
          ...existing,
          actualStartMin: startMin,
          actualEndMin: endMin,
          kind: finalKind,
          reviewStatus: finalKind === 'wasted' ? 'wasted' : 'done',
        });
      } else {
        await saveBlock({
          id: createId('blk'),
          title: activeTimer.title,
          domainId: activeTimer.domainId,
          projectId: activeTimer.projectId,
          date: toDateKey(new Date()),
          plannedStartMin: startMin,
          plannedEndMin: endMin,
          actualStartMin: startMin,
          actualEndMin: endMin,
          kind: finalKind,
          reviewStatus: finalKind === 'wasted' ? 'wasted' : 'done',
        });
      }
      setActiveTimer(null);
      showToast(`Logged ${durationMin}m for "${activeTimer.title}"`);
    },
    [activeTimer, blocks, saveBlock, showToast],
  );

  const discardTimer = useCallback(() => {
    setActiveTimer(null);
    showToast('Timer discarded');
  }, [showToast]);

  const loadPersona = useCallback(
    async (persona: DemoPersonaId) => {
      const snap = await repository.loadPersona(persona);
      setDomains(snap.domains);
      setProjects(snap.projects);
      setTasks(snap.tasks);
      setBlocks(snap.blocks);
      setActivePersona(persona);
      setWeekStart(getWeekStart(toDateKey(new Date())));
      const meta = DEMO_PERSONAS.find((p) => p.id === persona);
      showToast(`Loaded ${meta?.label ?? persona} sample schedule`);
    },
    [showToast],
  );

  const loadSampleWeek = useCallback(async () => {
    await loadPersona('ceo');
  }, [loadPersona]);

  const resetAllData = useCallback(async () => {
    const snap = await repository.resetAllData();
    setDomains(snap.domains);
    setProjects(snap.projects);
    setTasks(snap.tasks);
    setBlocks(snap.blocks);
    setActivePersona(null);
    showToast('All personal data cleared.');
  }, [showToast]);

  const importBackup = useCallback(
    async (payload: ExportPayload) => {
      const snap = await repository.importJSON(payload);
      setDomains(snap.domains);
      setProjects(snap.projects);
      setTasks(snap.tasks);
      setBlocks(snap.blocks);
      setSettings(snap.settings);
      setActivePersona(null);
      showToast('Backup restored successfully!');
    },
    [showToast],
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        domains,
        projects,
        tasks,
        blocks,
        settings,
        activeTab,
        setActiveTab,
        view3DMode,
        setView3DMode,
        weekStart,
        setWeekStart,
        weekAudit,
        weekOpportunities,
        projectHealthList,
        activeTimer,
        activePersona,
        toast,
        showToast,
        saveBlock,
        saveBlocksBulk,
        deleteBlock,
        saveProject,
        deleteProject,
        saveTask,
        deleteTask,
        saveDomain,
        deleteDomain,
        updateSettings,
        fillOpportunityWithTask,
        startTimer,
        togglePauseTimer,
        stopAndSaveTimer,
        discardTimer,
        loadPersona,
        loadSampleWeek,
        resetAllData,
        importBackup,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
