import type { LifeDomain, Project, TaskItem, TimeBlock, UserSettings } from '../types/models';
import { addDays, getWeekStart, toDateKey } from '../utils/dateUtils';

export const DEFAULT_DOMAINS: LifeDomain[] = [
  { id: 'dom_work', name: 'Work', color: '#3B82F6', icon: 'Briefcase', weeklyTargetHours: 32 },
  { id: 'dom_fitness', name: 'Fitness', color: '#10B981', icon: 'Dumbbell', weeklyTargetHours: 6 },
  { id: 'dom_personal', name: 'Personal', color: '#F59E0B', icon: 'Sparkles', weeklyTargetHours: 8 },
  { id: 'dom_learning', name: 'Learning', color: '#8B5CF6', icon: 'BookOpen', weeklyTargetHours: 5 },
];

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'singleton',
  theme: 'dark',
  dayStartHour: 7,
  dayEndHour: 22,
  minOpportunityMinutes: 45,
  default3DView: 'city',
};

/** Generates a rich, realistic sample week for optional 1-click preview. */
export function buildSampleDataset(referenceDate: Date = new Date()): {
  domains: LifeDomain[];
  projects: Project[];
  tasks: TaskItem[];
  blocks: TimeBlock[];
} {
  const todayKey = toDateKey(referenceDate);
  const weekStart = getWeekStart(todayKey);
  const d = (offset: number) => addDays(weekStart, offset);

  const projects: Project[] = [
    {
      id: 'proj_app',
      domainId: 'dom_work',
      title: 'ChronoScape Launch',
      description: 'Ship web PWA and Android Play Store release.',
      targetHours: 24,
      deadline: addDays(todayKey, 12),
      milestones: [
        { id: 'ms_1', title: 'Interactive 3D Engine', completed: true },
        { id: 'ms_2', title: 'Time Audit & Opportunity Finder', completed: true },
        { id: 'ms_3', title: 'Play Store Beta Testing', completed: false },
        { id: 'ms_4', title: 'Public Launch', completed: false },
      ],
      createdAt: addDays(todayKey, -10),
    },
    {
      id: 'proj_10k',
      domainId: 'dom_fitness',
      title: '10K Endurance & Strength',
      description: '4x weekly hybrid training & mobility.',
      targetHours: 16,
      deadline: addDays(todayKey, 25),
      milestones: [
        { id: 'ms_5', title: 'Run 5K under 25 min', completed: true },
        { id: 'ms_6', title: 'Hit 8K continuous run', completed: false },
        { id: 'ms_7', title: 'Complete 10K race', completed: false },
      ],
      createdAt: addDays(todayKey, -14),
    },
    {
      id: 'proj_finance',
      domainId: 'dom_personal',
      title: 'Q4 Life & Finance Reset',
      description: 'Budget automation, declutter, and travel planning.',
      targetHours: 8,
      deadline: addDays(todayKey, 4),
      milestones: [
        { id: 'ms_8', title: 'Audit subscriptions', completed: true },
        { id: 'ms_9', title: 'Rebalance portfolio', completed: false },
      ],
      createdAt: addDays(todayKey, -12),
    },
    {
      id: 'proj_ai',
      domainId: 'dom_learning',
      title: 'WebGL & Shaders Mastery',
      description: 'Build custom Three.js shaders and spatial UI patterns.',
      targetHours: 12,
      milestones: [
        { id: 'ms_10', title: 'Lighting & PBR materials', completed: true },
        { id: 'ms_11', title: 'Custom GLSL glow shader', completed: false },
      ],
      createdAt: addDays(todayKey, -8),
    },
  ];

  const tasks: TaskItem[] = [
    {
      id: 'task_1',
      projectId: 'proj_10k',
      domainId: 'dom_fitness',
      title: '45m Zone-2 Recovery Run',
      estimatedMinutes: 45,
      priority: 'high',
      completed: false,
      createdAt: todayKey,
    },
    {
      id: 'task_2',
      projectId: 'proj_app',
      domainId: 'dom_work',
      title: 'Polish Play Store Screenshots',
      estimatedMinutes: 60,
      priority: 'high',
      completed: false,
      createdAt: todayKey,
    },
    {
      id: 'task_3',
      projectId: 'proj_finance',
      domainId: 'dom_personal',
      title: 'Review Monthly Budget & Auto-Save',
      estimatedMinutes: 45,
      priority: 'medium',
      completed: false,
      createdAt: todayKey,
    },
    {
      id: 'task_4',
      projectId: 'proj_ai',
      domainId: 'dom_learning',
      title: 'Practice GLSL Fragment Shaders',
      estimatedMinutes: 60,
      priority: 'medium',
      completed: false,
      createdAt: todayKey,
    },
    {
      id: 'task_5',
      domainId: 'dom_personal',
      title: 'Call Family & Plan Weekend',
      estimatedMinutes: 30,
      priority: 'low',
      completed: false,
      createdAt: todayKey,
    },
  ];

  const blocks: TimeBlock[] = [
    // Monday
    { id: 'sb_1', title: 'Morning Strength Training', domainId: 'dom_fitness', projectId: 'proj_10k', date: d(0), plannedStartMin: 450, plannedEndMin: 525, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_2', title: '3D Architecture Sprint', domainId: 'dom_work', projectId: 'proj_app', date: d(0), plannedStartMin: 570, plannedEndMin: 750, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_3', title: 'Social Media Rabbit Hole', domainId: 'dom_personal', date: d(0), plannedStartMin: 780, plannedEndMin: 840, kind: 'wasted', reviewStatus: 'wasted', notes: 'Unplanned scrolling after lunch' },
    { id: 'sb_4', title: 'Product Roadmap & Specs', domainId: 'dom_work', projectId: 'proj_app', date: d(0), plannedStartMin: 870, plannedEndMin: 1020, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_5', title: 'Evening Reading & Notes', domainId: 'dom_learning', projectId: 'proj_ai', date: d(0), plannedStartMin: 1170, plannedEndMin: 1230, kind: 'productive', reviewStatus: 'done' },

    // Tuesday
    { id: 'sb_6', title: 'Deep Coding Session', domainId: 'dom_work', projectId: 'proj_app', date: d(1), plannedStartMin: 540, plannedEndMin: 720, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_7', title: 'Client & Design Sync', domainId: 'dom_work', projectId: 'proj_app', date: d(1), plannedStartMin: 810, plannedEndMin: 900, kind: 'productive', reviewStatus: 'overrun', actualStartMin: 810, actualEndMin: 930 },
    { id: 'sb_8', title: '5K Tempo Run', domainId: 'dom_fitness', projectId: 'proj_10k', date: d(1), plannedStartMin: 1050, plannedEndMin: 1110, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_9', title: 'Random YouTube Drift', domainId: 'dom_personal', date: d(1), plannedStartMin: 1200, plannedEndMin: 1275, kind: 'wasted', reviewStatus: 'wasted' },

    // Wednesday
    { id: 'sb_10', title: 'Mobility & Core Flow', domainId: 'dom_fitness', projectId: 'proj_10k', date: d(2), plannedStartMin: 450, plannedEndMin: 510, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_11', title: 'Dashboard KPI Build', domainId: 'dom_work', projectId: 'proj_app', date: d(2), plannedStartMin: 570, plannedEndMin: 765, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_12', title: 'Finance Audit', domainId: 'dom_personal', projectId: 'proj_finance', date: d(2), plannedStartMin: 900, plannedEndMin: 960, kind: 'productive', reviewStatus: 'done' },
    { id: 'sb_13', title: 'Three.js Shaders Lab', domainId: 'dom_learning', projectId: 'proj_ai', date: d(2), plannedStartMin: 1110, plannedEndMin: 1200, kind: 'productive', reviewStatus: 'done' },

    // Thursday
    { id: 'sb_14', title: 'Core Feature Execution', domainId: 'dom_work', projectId: 'proj_app', date: d(3), plannedStartMin: 540, plannedEndMin: 750, kind: 'productive', reviewStatus: 'pending' },
    { id: 'sb_15', title: 'Inbox & Slack Overload', domainId: 'dom_work', date: d(3), plannedStartMin: 810, plannedEndMin: 885, kind: 'wasted', reviewStatus: 'wasted' },
    { id: 'sb_16', title: 'Upper Body Lift', domainId: 'dom_fitness', projectId: 'proj_10k', date: d(3), plannedStartMin: 1050, plannedEndMin: 1125, kind: 'productive', reviewStatus: 'pending' },

    // Friday
    { id: 'sb_17', title: 'Sprint Review & QA', domainId: 'dom_work', projectId: 'proj_app', date: d(4), plannedStartMin: 570, plannedEndMin: 720, kind: 'productive', reviewStatus: 'pending' },
    { id: 'sb_18', title: 'Weekly Planning & Reset', domainId: 'dom_personal', projectId: 'proj_finance', date: d(4), plannedStartMin: 900, plannedEndMin: 990, kind: 'productive', reviewStatus: 'pending' },

    // Saturday
    { id: 'sb_19', title: 'Long Trail Run', domainId: 'dom_fitness', projectId: 'proj_10k', date: d(5), plannedStartMin: 510, plannedEndMin: 615, kind: 'productive', reviewStatus: 'pending' },
    { id: 'sb_20', title: 'Personal Errands & Home', domainId: 'dom_personal', date: d(5), plannedStartMin: 720, plannedEndMin: 840, kind: 'productive', reviewStatus: 'pending' },
  ];

  return {
    domains: DEFAULT_DOMAINS,
    projects,
    tasks,
    blocks,
  };
}
