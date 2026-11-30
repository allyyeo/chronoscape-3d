import type {
  LifeDomain,
  OpportunitySlot,
  OpportunitySuggestion,
  TaskItem,
  TimeBlock,
  UserSettings,
  WeekAudit,
} from '../types/models';
import { getWeekDates } from '../utils/dateUtils';
import { findFreeGaps, getEffectiveInterval } from './timeAudit';

const PRIORITY_WEIGHT = {
  high: 40,
  medium: 25,
  low: 12,
} as const;

export function findOpportunitySlotsForDate(
  date: string,
  allBlocks: TimeBlock[],
  tasks: TaskItem[],
  domains: LifeDomain[],
  weekAudit: WeekAudit,
  settings: Pick<UserSettings, 'dayStartHour' | 'dayEndHour' | 'minOpportunityMinutes'>,
): OpportunitySlot[] {
  const dayBlocks = allBlocks.filter((b) => b.date === date && b.reviewStatus !== 'missed');
  const occupied = dayBlocks.map(getEffectiveInterval);

  const windowStart = settings.dayStartHour * 60;
  const windowEnd = Math.max(windowStart + 60, settings.dayEndHour * 60);

  const gaps = findFreeGaps(occupied, windowStart, windowEnd, settings.minOpportunityMinutes);
  const openTasks = tasks.filter((t) => !t.completed);
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  return gaps.map((gap) => {
    const durationMin = gap.end - gap.start;
    const suggestions: OpportunitySuggestion[] = openTasks
      .filter((t) => t.estimatedMinutes <= durationMin)
      .map((task) => {
        const fitRatio = task.estimatedMinutes / durationMin; // closer to 1 = cleaner fit
        const priorityScore = PRIORITY_WEIGHT[task.priority];
        const fitScore = fitRatio * 30;

        // Boost tasks whose domain is currently behind its weekly target
        const domain = domainMap.get(task.domainId);
        let deficitBoost = 0;
        let reason = `Fits cleanly (${task.estimatedMinutes}m in ${durationMin}m slot)`;

        if (domain && domain.weeklyTargetHours > 0) {
          const loggedHours = (weekAudit.domainMinutes[domain.id] ?? 0) / 60;
          const remainingRatio = Math.max(0, (domain.weeklyTargetHours - loggedHours) / domain.weeklyTargetHours);
          deficitBoost = remainingRatio * 30;
          if (remainingRatio > 0.35) {
            reason = `${domain.name} is behind weekly target (${loggedHours.toFixed(1)}h / ${domain.weeklyTargetHours}h)`;
          }
        }
        if (task.priority === 'high') {
          reason = `High priority · ${reason}`;
        }

        return {
          task,
          score: Math.round(priorityScore + fitScore + deficitBoost),
          reason,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return {
      id: `opp_${date}_${gap.start}_${gap.end}`,
      date,
      startMin: gap.start,
      endMin: gap.end,
      durationMin,
      suggestions,
    };
  });
}

export function findWeekOpportunitySlots(
  weekStart: string,
  allBlocks: TimeBlock[],
  tasks: TaskItem[],
  domains: LifeDomain[],
  weekAudit: WeekAudit,
  settings: Pick<UserSettings, 'dayStartHour' | 'dayEndHour' | 'minOpportunityMinutes'>,
): OpportunitySlot[] {
  return getWeekDates(weekStart).flatMap((date) =>
    findOpportunitySlotsForDate(date, allBlocks, tasks, domains, weekAudit, settings),
  );
}
