export type ThemeMode = 'dark' | 'light';
export type View3DMode = 'city' | 'calendar' | 'tracer' | 'graph';
export type ActiveTab = '3d' | 'visuals' | 'dashboard' | 'projects' | 'review';
export type BlockKind = 'productive' | 'wasted' | 'break';
export type ReviewStatus = 'pending' | 'done' | 'overrun' | 'missed' | 'wasted';
export type TaskPriority = 'high' | 'medium' | 'low';
export type ProjectHealthStatus = 'on_track' | 'at_risk' | 'stalled' | 'completed';

export interface LifeDomain {
  id: string;
  name: string;
  color: string;
  icon: string;
  weeklyTargetHours: number;
}

export interface Milestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Project {
  id: string;
  domainId: string;
  title: string;
  description: string;
  targetHours: number;
  deadline?: string; // YYYY-MM-DD
  milestones: Milestone[];
  archived?: boolean;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  projectId?: string;
  domainId: string;
  title: string;
  estimatedMinutes: number;
  priority: TaskPriority;
  completed: boolean;
  createdAt: string;
}

export interface TimeBlock {
  id: string;
  title: string;
  domainId: string;
  projectId?: string;
  taskId?: string;
  date: string; // YYYY-MM-DD
  plannedStartMin: number; // minutes from midnight (0..1440)
  plannedEndMin: number;
  actualStartMin?: number;
  actualEndMin?: number;
  kind: BlockKind;
  reviewStatus: ReviewStatus;
  notes?: string;
  outcome?: string;
  externalCalendarId?: string;
}

export interface ActiveTimer {
  blockId?: string;
  title: string;
  domainId: string;
  projectId?: string;
  startedAtMs: number;
  accumulatedMs: number;
  isPaused: boolean;
  kind: BlockKind;
}

export interface UserSettings {
  id: 'singleton';
  theme: ThemeMode;
  dayStartHour: number;
  dayEndHour: number;
  minOpportunityMinutes: number;
  default3DView: View3DMode;
  googleClientId?: string;
  googleLastSyncISO?: string;
}

export interface DayAudit {
  date: string;
  productiveMinutes: number;
  wastedMinutes: number;
  breakMinutes: number;
  opportunityMinutes: number;
  unaccountedMinutes: number;
  plannedMinutes: number;
  adherenceRatio: number; // 0..1
  focusScore: number; // 0..100
  domainMinutes: Record<string, number>;
}

export interface WeekAudit {
  weekStart: string;
  days: DayAudit[];
  totalProductiveMinutes: number;
  totalWastedMinutes: number;
  totalBreakMinutes: number;
  totalOpportunityMinutes: number;
  totalUnaccountedMinutes: number;
  averageFocusScore: number;
  domainMinutes: Record<string, number>;
}

export interface OpportunitySuggestion {
  task: TaskItem;
  score: number;
  reason: string;
}

export interface OpportunitySlot {
  id: string;
  date: string;
  startMin: number;
  endMin: number;
  durationMin: number;
  suggestions: OpportunitySuggestion[];
}

export interface ProjectHealthMetrics {
  project: Project;
  loggedHours: number;
  progressPercent: number;
  milestoneCompleted: number;
  milestoneTotal: number;
  lastActivityDate?: string;
  daysSinceActivity: number | null;
  status: ProjectHealthStatus;
  statusReason: string;
}

export interface ExportPayload {
  version: 1;
  exportedAt: string;
  domains: LifeDomain[];
  projects: Project[];
  tasks: TaskItem[];
  blocks: TimeBlock[];
  settings: UserSettings;
}
