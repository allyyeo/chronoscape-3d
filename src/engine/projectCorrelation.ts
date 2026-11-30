import type { LifeDomain, Project, TimeBlock, UserSettings } from '../types/models';
import { diffDays, parseDateKey } from '../utils/dateUtils';
import { computeDayAudit, getEffectiveInterval, isWastedBlock } from './timeAudit';

export interface FlowStep {
  block: TimeBlock;
  durationMin: number;
  cumulativeHours: number;
  matchedBy: 'linked' | 'mention';
  timeOfDay: 'Morning' | 'Afternoon' | 'Evening';
}

export interface FrequencyBucket {
  label: string;
  sessions: number;
  hours: number;
}

export interface DomainCoOccurrence {
  domainId: string;
  domainName: string;
  color: string;
  coDays: number;
  coPercent: number;
  avgMinutesOnProjectDays: number;
}

export interface ProjectCorrelationReport {
  queryLabel: string;
  project?: Project;
  steps: FlowStep[];
  totalSessions: number;
  totalHours: number;
  avgSessionMinutes: number;
  avgCadenceDays: number | null;
  peakTimeOfDay: 'Morning' | 'Afternoon' | 'Evening' | 'N/A';
  dayOfWeekFreq: FrequencyBucket[];
  timeOfDayFreq: FrequencyBucket[];
  avgFocusOnProjectDays: number;
  avgFocusOnOtherDays: number;
  focusDelta: number;
  avgDriftOnProjectDaysMin: number;
  avgDriftOnOtherDaysMin: number;
  coOccurrences: DomainCoOccurrence[];
}

function classifyTimeOfDay(startMin: number): 'Morning' | 'Afternoon' | 'Evening' {
  if (startMin < 12 * 60) return 'Morning';
  if (startMin < 17 * 60) return 'Afternoon';
  return 'Evening';
}

/**
 * Analyzes the entire chronological flow, frequency rhythm, and cross-activity correlations
 * for a selected Project OR any free-text keyword mention across all time blocks.
 */
export function computeProjectCorrelation(opts: {
  project?: Project;
  keyword?: string;
  blocks: TimeBlock[];
  domains: LifeDomain[];
  settings: Pick<UserSettings, 'dayStartHour' | 'dayEndHour' | 'minOpportunityMinutes'>;
}): ProjectCorrelationReport {
  const { project, keyword, blocks, domains, settings } = opts;
  const cleanKeyword = (keyword ?? '').trim().toLowerCase();
  const projectTitleLower = project?.title.toLowerCase() ?? '';
  const projectTokens = projectTitleLower
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  const matched: Array<{ block: TimeBlock; matchedBy: 'linked' | 'mention' }> = [];

  for (const b of blocks) {
    if (b.reviewStatus === 'missed') continue;
    if (project && b.projectId === project.id) {
      matched.push({ block: b, matchedBy: 'linked' });
      continue;
    }

    const haystack = `${b.title} ${b.notes ?? ''}`.toLowerCase();
    if (cleanKeyword && haystack.includes(cleanKeyword)) {
      matched.push({ block: b, matchedBy: 'mention' });
    } else if (
      project &&
      !cleanKeyword &&
      (haystack.includes(projectTitleLower) ||
        (projectTokens.length > 0 && projectTokens.some((tok) => haystack.includes(tok))))
    ) {
      matched.push({ block: b, matchedBy: 'mention' });
    }
  }

  // Sort chronologically
  matched.sort((a, b) => {
    if (a.block.date !== b.block.date) return a.block.date.localeCompare(b.block.date);
    return (a.block.actualStartMin ?? a.block.plannedStartMin) - (b.block.actualStartMin ?? b.block.plannedStartMin);
  });

  let cumulativeMin = 0;
  const steps: FlowStep[] = matched.map(({ block, matchedBy }) => {
    const eff = getEffectiveInterval(block);
    const durationMin = Math.max(5, eff.end - eff.start);
    cumulativeMin += durationMin;
    return {
      block,
      durationMin,
      cumulativeHours: Number((cumulativeMin / 60).toFixed(1)),
      matchedBy,
      timeOfDay: classifyTimeOfDay(eff.start),
    };
  });

  const totalSessions = steps.length;
  const totalHours = Number((cumulativeMin / 60).toFixed(1));
  const avgSessionMinutes = totalSessions > 0 ? Math.round(cumulativeMin / totalSessions) : 0;

  // Cadence (average days between distinct project days)
  const projectDates = Array.from(new Set(steps.map((s) => s.block.date))).sort();
  let avgCadenceDays: number | null = null;
  if (projectDates.length >= 2) {
    let gapSum = 0;
    for (let i = 1; i < projectDates.length; i++) {
      gapSum += Math.max(1, diffDays(projectDates[i - 1], projectDates[i]));
    }
    avgCadenceDays = Number((gapSum / (projectDates.length - 1)).toFixed(1));
  }

  // Day-of-week frequency
  const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dowCounts = weekdayLabels.map((label) => ({ label, sessions: 0, mins: 0 }));
  const todMap: Record<'Morning' | 'Afternoon' | 'Evening', { sessions: number; mins: number }> = {
    Morning: { sessions: 0, mins: 0 },
    Afternoon: { sessions: 0, mins: 0 },
    Evening: { sessions: 0, mins: 0 },
  };

  for (const step of steps) {
    const jsDay = parseDateKey(step.block.date).getDay(); // 0=Sun..6=Sat
    const idx = jsDay === 0 ? 6 : jsDay - 1;
    dowCounts[idx].sessions += 1;
    dowCounts[idx].mins += step.durationMin;

    todMap[step.timeOfDay].sessions += 1;
    todMap[step.timeOfDay].mins += step.durationMin;
  }

  const dayOfWeekFreq: FrequencyBucket[] = dowCounts.map((d) => ({
    label: d.label,
    sessions: d.sessions,
    hours: Number((d.mins / 60).toFixed(1)),
  }));

  const timeOfDayFreq: FrequencyBucket[] = (['Morning', 'Afternoon', 'Evening'] as const).map((slot) => ({
    label: slot,
    sessions: todMap[slot].sessions,
    hours: Number((todMap[slot].mins / 60).toFixed(1)),
  }));

  const sortedTod = [...timeOfDayFreq].sort((a, b) => b.hours - a.hours);
  const peakTimeOfDay =
    totalSessions === 0 ? 'N/A' : (sortedTod[0].label as 'Morning' | 'Afternoon' | 'Evening');

  // Focus & Drift Correlation: Project Days vs Other Active Days
  const allActiveDates = Array.from(new Set(blocks.map((b) => b.date)));
  const projectDateSet = new Set(projectDates);
  const otherDates = allActiveDates.filter((d) => !projectDateSet.has(d));

  const projectDayAudits = projectDates.map((d) => computeDayAudit(d, blocks, settings));
  const otherDayAudits = otherDates.map((d) => computeDayAudit(d, blocks, settings));

  const avgFocusOnProjectDays =
    projectDayAudits.length > 0
      ? Math.round(projectDayAudits.reduce((s, a) => s + a.focusScore, 0) / projectDayAudits.length)
      : 0;
  const avgFocusOnOtherDays =
    otherDayAudits.length > 0
      ? Math.round(otherDayAudits.reduce((s, a) => s + a.focusScore, 0) / otherDayAudits.length)
      : 0;

  const avgDriftOnProjectDaysMin =
    projectDayAudits.length > 0
      ? Math.round(projectDayAudits.reduce((s, a) => s + a.wastedMinutes, 0) / projectDayAudits.length)
      : 0;
  const avgDriftOnOtherDaysMin =
    otherDayAudits.length > 0
      ? Math.round(otherDayAudits.reduce((s, a) => s + a.wastedMinutes, 0) / otherDayAudits.length)
      : 0;

  // Co-occurring domains on the same days as this project
  const coOccurrences: DomainCoOccurrence[] = domains
    .map((dom) => {
      let coDays = 0;
      let totalDomMin = 0;
      for (const date of projectDates) {
        const domBlocks = blocks.filter(
          (b) =>
            b.date === date &&
            b.domainId === dom.id &&
            b.reviewStatus !== 'missed' &&
            !isWastedBlock(b) &&
            (!project || b.projectId !== project.id),
        );
        if (domBlocks.length > 0) {
          coDays += 1;
          for (const db of domBlocks) {
            const eff = getEffectiveInterval(db);
            totalDomMin += eff.end - eff.start;
          }
        }
      }
      return {
        domainId: dom.id,
        domainName: dom.name,
        color: dom.color,
        coDays,
        coPercent: projectDates.length > 0 ? Math.round((coDays / projectDates.length) * 100) : 0,
        avgMinutesOnProjectDays: coDays > 0 ? Math.round(totalDomMin / coDays) : 0,
      };
    })
    .filter((c) => c.coDays > 0)
    .sort((a, b) => b.coPercent - a.coPercent);

  return {
    queryLabel: cleanKeyword ? `"${keyword?.trim()}"` : project?.title ?? 'All Activity',
    project,
    steps,
    totalSessions,
    totalHours,
    avgSessionMinutes,
    avgCadenceDays,
    peakTimeOfDay,
    dayOfWeekFreq,
    timeOfDayFreq,
    avgFocusOnProjectDays,
    avgFocusOnOtherDays,
    focusDelta: otherDayAudits.length > 0 ? avgFocusOnProjectDays - avgFocusOnOtherDays : 0,
    avgDriftOnProjectDaysMin,
    avgDriftOnOtherDaysMin,
    coOccurrences,
  };
}

export interface BlockCorrelationSnapshot {
  relationLabel: string;
  relatedBlocks: TimeBlock[];
  sameDayBlocks: TimeBlock[];
  totalRelatedHours: number;
}

/**
 * Given a clicked TimeBlock, finds all chronologically correlated blocks
 * (same project or same domain/distraction pattern) and same-day co-occurring blocks.
 */
export function getCorrelatedBlocksForBlock(
  selected: TimeBlock,
  allBlocks: TimeBlock[],
  projects: Project[],
  domains: LifeDomain[],
): BlockCorrelationSnapshot {
  const project = selected.projectId ? projects.find((p) => p.id === selected.projectId) : undefined;
  const domain = domains.find((d) => d.id === selected.domainId);
  const selectedIsWasted = isWastedBlock(selected);

  const projectTokens = (project?.title ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  const relatedBlocks = allBlocks
    .filter((b) => {
      if (b.reviewStatus === 'missed') return false;
      if (b.id === selected.id) return true;

      if (selectedIsWasted) {
        return isWastedBlock(b);
      }
      if (project) {
        if (b.projectId === project.id) return true;
        const hay = `${b.title} ${b.notes ?? ''}`.toLowerCase();
        return projectTokens.some((tok) => hay.includes(tok));
      }
      return !isWastedBlock(b) && b.domainId === selected.domainId;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin);
    });

  const sameDayBlocks = allBlocks
    .filter((b) => b.date === selected.date && b.id !== selected.id && b.reviewStatus !== 'missed')
    .sort((a, b) => (a.actualStartMin ?? a.plannedStartMin) - (b.actualStartMin ?? b.plannedStartMin));

  const totalMin = relatedBlocks.reduce((sum, b) => {
    const eff = getEffectiveInterval(b);
    return sum + Math.max(5, eff.end - eff.start);
  }, 0);

  const relationLabel = selectedIsWasted
    ? 'Distraction / Drift Pattern'
    : project
      ? `Project Flow: ${project.title}`
      : `Domain Flow: ${domain?.name ?? 'General'}`;

  return {
    relationLabel,
    relatedBlocks,
    sameDayBlocks,
    totalRelatedHours: Number((totalMin / 60).toFixed(1)),
  };
}

