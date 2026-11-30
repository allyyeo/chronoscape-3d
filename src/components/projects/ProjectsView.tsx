import React, { useState } from 'react';
import { CheckCircle2, Circle, FolderPlus, GitBranch, ListTodo, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Project, TaskItem, TaskPriority } from '../../types/models';
import { createId, toDateKey } from '../../utils/dateUtils';
import { ProjectFlowPanel } from './ProjectFlowPanel';

export const ProjectsView: React.FC = () => {
  const { domains, tasks, projectHealthList, saveProject, deleteProject, saveTask, deleteTask, showToast } = useApp();
  const [selectedFlowProjectId, setSelectedFlowProjectId] = useState<string>('');

  // New Project form state
  const [showNewProject, setShowNewProject] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pDomainId, setPDomainId] = useState(domains[0]?.id ?? 'dom_work');
  const [pTargetHours, setPTargetHours] = useState(12);
  const [pDeadline, setPDeadline] = useState('');
  const [pMilestonesRaw, setPMilestonesRaw] = useState('');

  // New Backlog Task form state (feeds Smart Opportunity Finder)
  const [tTitle, setTTitle] = useState('');
  const [tDomainId, setTDomainId] = useState(domains[0]?.id ?? 'dom_work');
  const [tProjectId, setTProjectId] = useState('');
  const [tMinutes, setTMinutes] = useState(45);
  const [tPriority, setTPriority] = useState<TaskPriority>('high');

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    const milestones = pMilestonesRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title) => ({ id: createId('ms'), title, completed: false }));

    const proj: Project = {
      id: createId('proj'),
      domainId: pDomainId,
      title: pTitle.trim(),
      description: pDesc.trim(),
      targetHours: Math.max(1, pTargetHours),
      deadline: pDeadline || undefined,
      milestones,
      createdAt: toDateKey(new Date()),
    };
    await saveProject(proj);
    setPTitle('');
    setPDesc('');
    setPDeadline('');
    setPMilestonesRaw('');
    setShowNewProject(false);
    showToast(`Project "${proj.title}" created`);
  };

  const toggleMilestone = async (project: Project, milestoneId: string) => {
    const updated: Project = {
      ...project,
      milestones: project.milestones.map((m) =>
        m.id === milestoneId ? { ...m, completed: !m.completed } : m,
      ),
    };
    await saveProject(updated);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    const task: TaskItem = {
      id: createId('task'),
      title: tTitle.trim(),
      domainId: tDomainId,
      projectId: tProjectId || undefined,
      estimatedMinutes: Math.max(15, tMinutes),
      priority: tPriority,
      completed: false,
      createdAt: toDateKey(new Date()),
    };
    await saveTask(task);
    setTTitle('');
    showToast(`Added "${task.title}" to Opportunity Backlog`);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 glass-panel">
        <div>
          <h2 className="font-display text-xl font-bold">Project Progress Command Center</h2>
          <p className="text-xs opacity-75">
            Track milestones, hours invested vs. targets, and manage backlog tasks for the Smart Opportunity Finder.
          </p>
        </div>
        <button
          onClick={() => setShowNewProject((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-500/25 hover:brightness-110"
        >
          <FolderPlus className="h-4 w-4" /> New Project
        </button>
      </div>

      {/* Collapsible New Project Drawer */}
      {showNewProject && (
        <form onSubmit={handleCreateProject} className="space-y-3 rounded-2xl p-5 glass-panel-strong text-xs">
          <h3 className="font-display text-sm font-bold">Create New Project</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Project title (e.g., Marathon Prep, SaaS Launch)"
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
            />
            <select
              value={pDomainId}
              onChange={(e) => setPDomainId(e.target.value)}
              className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-slate-100 outline-none"
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Short outcome description"
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={pTargetHours}
                onChange={(e) => setPTargetHours(Number(e.target.value))}
                placeholder="Target Hours"
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
              />
              <input
                type="date"
                value={pDeadline}
                onChange={(e) => setPDeadline(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
              />
            </div>
          </div>
          <textarea
            rows={3}
            value={pMilestonesRaw}
            onChange={(e) => setPMilestonesRaw(e.target.value)}
            placeholder="Milestones (one per line, e.g.&#10;Complete MVP prototype&#10;Beta test with 5 users)"
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-blue-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewProject(false)}
              className="rounded-xl px-4 py-2 opacity-75 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-500 px-4 py-2 font-semibold text-white hover:bg-blue-400"
            >
              Create Project
            </button>
          </div>
        </form>
      )}

      {/* Projects Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {projectHealthList.length === 0 ? (
          <div className="rounded-2xl p-8 text-center glass-panel md:col-span-2">
            <p className="text-sm font-semibold">No projects yet</p>
            <p className="mt-1 text-xs opacity-70">
              Create projects across Work, Fitness, Personal, or Learning to track progress and status health.
            </p>
          </div>
        ) : (
          projectHealthList.map((item) => {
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
              <div key={item.project.id} className="flex flex-col justify-between rounded-2xl p-5 glass-panel">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: domain?.color ?? '#3B82F6' }}
                        />
                        <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                          {domain?.name ?? 'General'}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeClass}`}>
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-bold">{item.project.title}</h3>
                      {item.project.description && (
                        <p className="mt-0.5 text-xs opacity-70">{item.project.description}</p>
                      )}
                    </div>
                    <button
                      onClick={() => deleteProject(item.project.id)}
                      className="rounded-lg p-1.5 opacity-50 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100"
                      title="Delete Project"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{item.progressPercent}% Complete</span>
                      <span className="opacity-75">
                        {item.loggedHours}h / {item.project.targetHours}h · {item.statusReason}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${item.progressPercent}%`,
                          backgroundColor: domain?.color ?? '#3B82F6',
                        }}
                      />
                    </div>
                  </div>

                  {/* Milestones */}
                  {item.project.milestones.length > 0 && (
                    <div className="mt-4 space-y-1.5">
                      {item.project.milestones.map((ms) => (
                        <button
                          key={ms.id}
                          onClick={() => toggleMilestone(item.project, ms.id)}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-white/5"
                        >
                          {ms.completed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 opacity-50" />
                          )}
                          <span className={ms.completed ? 'line-through opacity-55' : ''}>{ms.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-black/5 pt-3 dark:border-white/10">
                  <button
                    onClick={() => {
                      setSelectedFlowProjectId(item.project.id);
                      document.getElementById('project-flow-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600/12 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-600/20 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:bg-amber-400/25"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Inspect Flow & Frequency Analysis
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Project Flow, Frequency & Correlation Analysis */}
      <div id="project-flow-section">
        <ProjectFlowPanel
          selectedProjectId={selectedFlowProjectId}
          onSelectProjectId={setSelectedFlowProjectId}
        />
      </div>

      {/* Unscheduled Task Backlog (Feeds Smart Opportunity Finder) */}
      <div className="rounded-2xl p-5 glass-panel">
        <div className="mb-4 flex items-center gap-2">
          <ListTodo className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="font-display text-base font-bold">Opportunity Task Backlog</h3>
            <p className="text-xs opacity-70">
              Unscheduled tasks & workouts here are automatically matched to open cyan opportunity pads in 3D view.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateTask} className="mb-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-12">
          <input
            type="text"
            required
            value={tTitle}
            onChange={(e) => setTTitle(e.target.value)}
            placeholder="Add task or workout (e.g., 45m Run, Finish Slide Deck)..."
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 outline-none focus:border-cyan-400 sm:col-span-4"
          />
          <select
            value={tDomainId}
            onChange={(e) => setTDomainId(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none sm:col-span-2"
          >
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={tProjectId}
            onChange={(e) => setTProjectId(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none sm:col-span-2"
          >
            <option value="">No project</option>
            {projectHealthList.map((p) => (
              <option key={p.project.id} value={p.project.id}>
                {p.project.title}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={15}
            step={15}
            value={tMinutes}
            onChange={(e) => setTMinutes(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 outline-none sm:col-span-1"
            title="Estimated Minutes"
          />
          <select
            value={tPriority}
            onChange={(e) => setTPriority(e.target.value as TaskPriority)}
            className="rounded-xl border border-white/10 bg-slate-900 px-2.5 py-2 text-slate-100 outline-none sm:col-span-1"
          >
            <option value="high">High</option>
            <option value="medium">Med</option>
            <option value="low">Low</option>
          </select>
          <button
            type="submit"
            className="flex items-center justify-center gap-1 rounded-xl bg-cyan-500 px-3 py-2 font-semibold text-slate-950 hover:bg-cyan-400 sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" /> Add Task
          </button>
        </form>

        <div className="space-y-2">
          {tasks.length === 0 ? (
            <p className="text-xs opacity-65">No backlog tasks yet.</p>
          ) : (
            tasks.map((task) => {
              const domain = domains.find((d) => d.id === task.domainId);
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-xs"
                >
                  <button
                    onClick={() => saveTask({ ...task, completed: !task.completed })}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 opacity-50" />
                    )}
                    <span className={`truncate font-medium ${task.completed ? 'line-through opacity-50' : ''}`}>
                      {task.title}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: `${domain?.color ?? '#3B82F6'}25`, color: domain?.color ?? '#3B82F6' }}
                    >
                      {domain?.name ?? 'General'}
                    </span>
                    <span className="opacity-65">{task.estimatedMinutes}m</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase">{task.priority}</span>
                  </button>
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="rounded-lg p-1 opacity-50 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
