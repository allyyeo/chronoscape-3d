import type { DayAudit, TimeBlock, UserSettings, WeekAudit } from '../types/models';
import { getWeekDates } from '../utils/dateUtils';

export interface Interval {
  start: number;
  end: number;
}

/** Returns the effective [start, end] in minutes for a block (actual if recorded, else planned). */
export function getEffectiveInterval(block: TimeBlock): Interval {
  const start = block.actualStartMin ?? block.plannedStartMin;
  const end = block.actualEndMin ?? block.plannedEndMin;
  return {
    start: Math.max(0, Math.min(1440, start)),
    end: Math.max(0, Math.min(1440, Math.max(start, end))),
  };
}

/** Merges overlapping intervals into sorted disjoint intervals. */
export function mergeIntervals(intervals: Interval[]): Interval[] {
  const valid = intervals
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  if (valid.length === 0) return [];
  const merged: Interval[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const curr = valid[i];
    const last = merged[merged.length - 1];
    if (curr.start <= last.end) {
      last.end = Math.max(last.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/** Finds free gaps within [windowStart, windowEnd] that are >= minGapMinutes. */
export function findFreeGaps(
  occupied: Interval[],
  windowStart: number,
  windowEnd: number,
  minGapMinutes: number,
): Interval[] {
  const clipped = occupied
    .map((i) => ({
      start: Math.max(windowStart, i.start),
      end: Math.min(windowEnd, i.end),
    }))
    .filter((i) => i.end > i.start);

  const merged = mergeIntervals(clipped);
  const gaps: Interval[] = [];
  let cursor = windowStart;

  for (const seg of merged) {
    if (seg.start - cursor >= minGapMinutes) {
      gaps.push({ start: cursor, end: seg.start });
    }
    cursor = Math.max(cursor, seg.end);
  }

  if (windowEnd - cursor >= minGapMinutes) {
    gaps.push({ start: cursor, end: windowEnd });
  }
  return gaps;
}

export function isWastedBlock(block: TimeBlock): boolean {
  return block.kind === 'wasted' || block.reviewStatus === 'wasted';
}

export function computeDayAudit(
  date: string,
  allBlocks: TimeBlock[],
  settings: Pick<UserSettings, 'dayStartHour' | 'dayEndHour' | 'minOpportunityMinutes'>,
): DayAudit {
  const dayBlocks = allBlocks.filter((b) => b.date === date);
  const windowStart = settings.dayStartHour * 60;
  const windowEnd = Math.max(windowStart + 60, settings.dayEndHour * 60);
  const wakingWindowMin = windowEnd - windowStart;

  let productiveMinutes = 0;
  let wastedMinutes = 0;
  let breakMinutes = 0;
  let plannedMinutes = 0;
  let adheredBlocks = 0;
  let reviewedOrPlannedCount = 0;
  const domainMinutes: Record<string, number> = {};

  const occupiedIntervals: Interval[] = [];

  for (const block of dayBlocks) {
    const plannedDur = Math.max(0, block.plannedEndMin - block.plannedStartMin);
    const eff = getEffectiveInterval(block);
    const effDur = eff.end - eff.start;

    if (block.reviewStatus === 'missed') {
      // Missed blocks count against adherence & planned time, but leave the slot open
      plannedMinutes += plannedDur;
      reviewedOrPlannedCount += 1;
      continue;
    }

    occupiedIntervals.push(eff);
    plannedMinutes += plannedDur;
    reviewedOrPlannedCount += 1;

    if (isWastedBlock(block)) {
      wastedMinutes += effDur;
    } else if (block.kind === 'break') {
      breakMinutes += effDur;
      adheredBlocks += 1;
    } else {
      productiveMinutes += effDur;
      domainMinutes[block.domainId] = (domainMinutes[block.domainId] ?? 0) + effDur;
      if (block.reviewStatus === 'done' || block.reviewStatus === 'pending') {
        adheredBlocks += 1;
      } else if (block.reviewStatus === 'overrun') {
        adheredBlocks += 0.7;
      }
    }
  }

  const mergedOccupied = mergeIntervals(
    occupiedIntervals.map((i) => ({
      start: Math.max(windowStart, i.start),
      end: Math.min(windowEnd, i.end),
    })),
  );
  const occupiedInWindow = mergedOccupied.reduce((sum, i) => sum + (i.end - i.start), 0);

  const opportunityGaps = findFreeGaps(
    occupiedIntervals,
    windowStart,
    windowEnd,
    settings.minOpportunityMinutes,
  );
  const opportunityMinutes = opportunityGaps.reduce((sum, g) => sum + (g.end - g.start), 0);
  const unaccountedMinutes = Math.max(0, wakingWindowMin - occupiedInWindow - opportunityMinutes);

  const adherenceRatio =
    reviewedOrPlannedCount === 0 ? 1 : Math.min(1, Math.max(0, adheredBlocks / reviewedOrPlannedCount));

  // Focus score:
  // - Utilization component (up to 65 pts): productive time vs 65% of waking window target
  // - Adherence component (up to 25 pts): plan vs actual follow-through
  // - Anti-waste bonus/penalty (up to 10 pts minus penalty for wasted share)
  const targetProductiveMin = wakingWindowMin * 0.6;
  const utilizationPts = Math.min(65, (productiveMinutes / Math.max(60, targetProductiveMin)) * 65);
  const adherencePts = dayBlocks.length === 0 ? 0 : adherenceRatio * 25;
  const wasteRatio = wastedMinutes / Math.max(60, productiveMinutes + wastedMinutes);
  const wasteBonus = dayBlocks.length === 0 ? 0 : Math.max(-20, 10 - wasteRatio * 35);

  const focusScore =
    dayBlocks.length === 0
      ? 0
      : Math.round(Math.max(0, Math.min(100, utilizationPts + adherencePts + wasteBonus)));

  return {
    date,
    productiveMinutes,
    wastedMinutes,
    breakMinutes,
    opportunityMinutes,
    unaccountedMinutes,
    plannedMinutes,
    adherenceRatio,
    focusScore,
    domainMinutes,
  };
}

export function computeWeekAudit(
  weekStart: string,
  allBlocks: TimeBlock[],
  settings: Pick<UserSettings, 'dayStartHour' | 'dayEndHour' | 'minOpportunityMinutes'>,
): WeekAudit {
  const dates = getWeekDates(weekStart);
  const days = dates.map((d) => computeDayAudit(d, allBlocks, settings));

  let totalProductiveMinutes = 0;
  let totalWastedMinutes = 0;
  let totalBreakMinutes = 0;
  let totalOpportunityMinutes = 0;
  let totalUnaccountedMinutes = 0;
  const domainMinutes: Record<string, number> = {};

  for (const day of days) {
    totalProductiveMinutes += day.productiveMinutes;
    totalWastedMinutes += day.wastedMinutes;
    totalBreakMinutes += day.breakMinutes;
    totalOpportunityMinutes += day.opportunityMinutes;
    totalUnaccountedMinutes += day.unaccountedMinutes;
    for (const [domainId, mins] of Object.entries(day.domainMinutes)) {
      domainMinutes[domainId] = (domainMinutes[domainId] ?? 0) + mins;
    }
  }

  const activeDays = days.filter((d) => d.productiveMinutes + d.wastedMinutes + d.breakMinutes > 0);
  const averageFocusScore =
    activeDays.length === 0
      ? 0
      : Math.round(activeDays.reduce((s, d) => s + d.focusScore, 0) / activeDays.length);

  return {
    weekStart,
    days,
    totalProductiveMinutes,
    totalWastedMinutes,
    totalBreakMinutes,
    totalOpportunityMinutes,
    totalUnaccountedMinutes,
    averageFocusScore,
    domainMinutes,
  };
}
