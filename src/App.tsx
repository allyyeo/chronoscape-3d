import React, { useState } from 'react';
import {
  Box,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  Moon,
  Network,
  Plus,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { DashboardView } from './components/dashboard/DashboardView';
import { ProjectsView } from './components/projects/ProjectsView';
import { ImportHubModal } from './components/settings/ImportHubModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { View3DPanel } from './components/three/View3DPanel';
import { BlockEditorModal } from './components/tracker/BlockEditorModal';
import { DailyReviewView } from './components/tracker/DailyReviewView';
import { VisualMapsView } from './components/visuals/VisualMapsView';
import { AppProvider, useApp } from './context/AppContext';
import type { ActiveTab, TimeBlock } from './types/models';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: '3d', label: '3D Stage', icon: Box },
  { id: 'visuals', label: 'Visual Maps', icon: Network },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'review', label: 'Human Review', icon: CheckSquare },
];

const Shell: React.FC = () => {
  const { ready, activeTab, setActiveTab, settings, updateSettings, toast } = useApp();
  const [showSettings, setShowSettings] = useState(false);
  const [showImportHub, setShowImportHub] = useState(false);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    block?: TimeBlock | null;
    defaults?: { date?: string; startMin?: number; endMin?: number } | null;
  }>({ open: false });

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="font-display text-sm font-semibold opacity-75">Loading ChronoScape 3D...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16 md:pb-0">
      {/* Soft Warm Ambient Tints */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-blue-500/8 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-emerald-500/8 blur-3xl" />
      </div>

      {/* Desktop Left Rail */}
      <aside className="fixed bottom-0 left-0 top-0 z-30 hidden w-56 flex-col justify-between border-r border-black/5 p-4 glass-panel dark:border-white/10 md:flex">
        <div>
          <div className="flex items-center gap-2.5 px-2 py-1">
            <img src="/icon.svg" alt="ChronoScape 3D" className="h-8 w-8 rounded-xl shadow-sm" />
            <div>
              <h1 className="font-display text-base font-bold leading-tight tracking-tight">
                ChronoScape <span className="text-amber-600 dark:text-amber-400">3D</span>
              </h1>
              <p className="text-[10px] opacity-65">Personal Time Studio</p>
            </div>
          </div>

          <nav className="mt-6 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/20 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/25'
                      : 'opacity-75 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setEditorState({ open: true, block: null, defaults: null })}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Schedule / Log Time
          </button>

          <button
            onClick={() => setShowImportHub(true)}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold soft-surface transition hover:bg-blue-500/12"
          >
            <Upload className="h-3.5 w-3.5 text-blue-600 dark:text-amber-400" />
            Import Calendar / Notion
          </button>
        </div>

        <div className="space-y-1.5 border-t border-black/5 pt-3 dark:border-white/10">
          <button
            onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium opacity-80 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/5"
          >
            {settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            <span>{settings.theme === 'dark' ? 'Warm Daylight Mode' : 'Warm Dusk Mode'}</span>
          </button>
          <button
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium opacity-80 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/5"
          >
            <Settings className="h-4 w-4" />
            <span>Settings & Backup</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="md:pl-56">
        {/* Top Bar with Universal Import Button */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-black/5 px-4 py-2.5 glass-panel dark:border-white/10">
          <div className="flex items-center gap-2 md:hidden">
            <img src="/icon.svg" alt="ChronoScape 3D" className="h-7 w-7 rounded-lg" />
            <span className="font-display text-sm font-bold">
              ChronoScape <span className="text-amber-600 dark:text-amber-400">3D</span>
            </span>
          </div>

          <div className="hidden md:block">
            <span className="font-display text-sm font-semibold opacity-80">
              {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowImportHub(true)}
              className="flex items-center gap-1.5 rounded-full border border-blue-600/25 bg-blue-600/10 px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-600/20 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import Calendar / Notion</span>
            </button>
            <button
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="rounded-xl p-2 hover:bg-black/5 dark:hover:bg-white/10 md:hidden"
              aria-label="Toggle Theme"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="rounded-xl p-2 hover:bg-black/5 dark:hover:bg-white/10 md:hidden"
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="p-3 sm:p-5">
          {activeTab === '3d' && (
            <View3DPanel
              onOpenNewBlock={(defaults) => setEditorState({ open: true, block: null, defaults: defaults ?? null })}
              onEditBlock={(block) => setEditorState({ open: true, block, defaults: null })}
            />
          )}
          {activeTab === 'visuals' && <VisualMapsView />}
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'projects' && <ProjectsView />}
          {activeTab === 'review' && (
            <DailyReviewView
              onOpenNewBlock={(defaults) => setEditorState({ open: true, block: null, defaults: defaults ?? null })}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-black/8 px-2 py-2 glass-panel-strong dark:border-white/10 md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-semibold transition ${
                active ? 'text-blue-600 dark:text-amber-400' : 'opacity-65'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {editorState.open && (
        <BlockEditorModal
          initialBlock={editorState.block}
          defaults={editorState.defaults}
          onClose={() => setEditorState({ open: false })}
        />
      )}
      {showImportHub && <ImportHubModal onClose={() => setShowImportHub(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-cyan-400/30 px-4 py-2 text-xs font-semibold shadow-2xl glass-panel-strong md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

export default App;
