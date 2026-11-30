import type { LifeDomain, TimeBlock } from '../types/models';
import { parseDateKey } from '../utils/dateUtils';
import { getEffectiveInterval, isWastedBlock } from './timeAudit';

export interface WeekdayFrequencyRow {
  dayIndex: number; // 0=Mon..6=Sun
  weekday: string;
  shortLabel: string;
  sessions: number;
  hours: number;
  topItems: Array<{ title: string; count: number; color: string }>;
}

export interface ActivityFrequencyRow {
  domainId: string;
  name: string;
  color: string;
  sessions: number;
  hours: number;
  avgMinutes: number;
  sharePercent: number;
  peakWeekday: string;
}

export interface ItemFrequencyRow {
  key: string;
  title: string;
  domainName: string;
  color: string;
  isWasted: boolean;
  count: number;
  hours: number;
  avgMinutes: number;
  weekdays: string[]; // e.g. ['Mon', 'Wed', 'Fri']
  patternLabel: string; // e.g. 'Recurring (3x)' or 'One-off'
}

export interface MonthFrequencyRow {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 'Nov 2026'
  sessions: number;
  hours: number;
  wastedHours: number;
}

export interface FrequencyAnalysisReport {
  totalSessions: number;
  byWeekday: WeekdayFrequencyRow[];
  byActivity: ActivityFrequencyRow[];
  byItem: ItemFrequencyRow[];
  byMonth: MonthFrequencyRow[];
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getMonBasedDayIndex(dateKey: string): number {
  const js = parseDateKey(dateKey).getDay(); // 0=Sun..6=Sat
  return js === 0 ? 6 : js - 1;
}

function normalizeItemTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\b(am|pm|\d+:\d+|\d+k|\d+m)\b/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeFrequencyAnalysis(
  blocks: TimeBlock[],
  domains: LifeDomain[],
): FrequencyAnalysisReport {
  const validBlocks = blocks.filter((b) => b.reviewStatus !== 'missed');
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  // 1. By Day of Week (Mon..Sun)
  const weekdayBuckets = WEEKDAYS.map((weekday, idx) => ({
    dayIndex: idx,
    weekday,
    shortLabel: SHORT_WEEKDAYS[idx],
    sessions: 0,
    minutes: 0,
    itemCounts: new Map<string, { title: string; count: number; color: string }>(),
  }));

  // 2. By Activity / Domain
  const activityMap = new Map<
    string,
    {
      domainId: string;
      name: string;
      color: string;
      sessions: number;
      minutes: number;
      weekdayCounts: number[];
    }
  >();

  // 3. By Item (grouped by normalized title)
  const itemMap = new Map<
    string,
    {
      key: string;
      title: string;
      domainName: string;
      color: string;
      isWasted: boolean;
      count: number;
      minutes: number;
      weekdaySet: Set<number>;
    }
  >();

  // 4. By Month
  const monthMap = new Map<
    string,
    { monthKey: string; label: string; sessions: number; minutes: number; wastedMinutes: number }
  >();

  for (const b of validBlocks) {
    const eff = getEffectiveInterval(b);
    const dur = Math.max(5, eff.end - eff.start);
    const dayIdx = getMonBasedDayIndex(b.date);
    const wasted = isWastedBlock(b);
    const dom = domainMap.get(b.domainId);
    const color = wasted ? '#D95353' : dom?.color ?? '#3B6FD8';
    const domainName = wasted ? 'Distraction / Drift' : dom?.name ?? 'General';

    // Weekday update
    const wb = weekdayBuckets[dayIdx];
    wb.sessions += 1;
    wb.minutes += dur;
    const itemKey = normalizeItemTitle(b.title) || b.title.toLowerCase();
    const existingItemOnDay = wb.itemCounts.get(itemKey);
    if (existingItemOnDay) {
      existingItemOnDay.count += 1;
    } else {
      wb.itemCounts.set(itemKey, { title: b.title, count: 1, color });
    }

    // Activity update
    const actKey = wasted ? '__wasted__' : b.domainId;
    let act = activityMap.get(actKey);
    if (!act) {
      act = {
        domainId: actKey,
        name: domainName,
        color,
        sessions: 0,
        minutes: 0,
        weekdayCounts: [0, 0, 0, 0, 0, 0, 0],
      };
      activityMap.set(actKey, act);
    }
    act.sessions += 1;
    act.minutes += dur;
    act.weekdayCounts[dayIdx] += 1;

    // Item update
    let item = itemMap.get(itemKey);
    if (!item) {
      item = {
        key: itemKey,
        title: b.title,
        domainName,
        color,
        isWasted: wasted,
        count: 0,
        minutes: 0,
        weekdaySet: new Set<number>(),
      };
      itemMap.set(itemKey, item);
    }
    item.count += 1;
    item.minutes += dur;
    item.weekdaySet.add(dayIdx);

    // Month update
    const dt = parseDateKey(b.date);
    const monthKey = b.date.slice(0, 7);
    const monthLabel = dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    let mo = monthMap.get(monthKey);
    if (!mo) {
      mo = { monthKey, label: monthLabel, sessions: 0, minutes: 0, wastedMinutes: 0 };
      monthMap.set(monthKey, mo);
    }
    mo.sessions += 1;
    mo.minutes += dur;
    if (wasted) mo.wastedMinutes += dur;
  }

  const totalSessions = validBlocks.length;

  const byWeekday: WeekdayFrequencyRow[] = weekdayBuckets.map((wb) => ({
    dayIndex: wb.dayIndex,
    weekday: wb.weekday,
    shortLabel: wb.shortLabel,
    sessions: wb.sessions,
    hours: Number((wb.minutes / 60).toFixed(1)),
    topItems: Array.from(wb.itemCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
  }));

  const byActivity: ActivityFrequencyRow[] = Array.from(activityMap.values())
    .map((a) => {
      const maxCount = Math.max(...a.weekdayCounts);
      const peakIdx = a.weekdayCounts.indexOf(maxCount);
      return {
        domainId: a.domainId,
        name: a.name,
        color: a.color,
        sessions: a.sessions,
        hours: Number((a.minutes / 60).toFixed(1)),
        avgMinutes: Math.round(a.minutes / Math.max(1, a.sessions)),
        sharePercent: totalSessions > 0 ? Math.round((a.sessions / totalSessions) * 100) : 0,
        peakWeekday: maxCount > 0 ? WEEKDAYS[peakIdx] : '—',
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  const byItem: ItemFrequencyRow[] = Array.from(itemMap.values())
    .map((it) => {
      const sortedDays = Array.from(it.weekdaySet)
        .sort((a, b) => a - b)
        .map((i) => SHORT_WEEKDAYS[i]);
      return {
        key: it.key,
        title: it.title,
        domainName: it.domainName,
        color: it.color,
        isWasted: it.isWasted,
        count: it.count,
        hours: Number((it.minutes / 60).toFixed(1)),
        avgMinutes: Math.round(it.minutes / Math.max(1, it.count)),
        weekdays: sortedDays,
        patternLabel: it.count >= 2 ? `Recurring (${it.count}x)` : '1x this period',
      };
    })
    .sort((a, b) => b.count - a.count || b.hours - a.hours);

  const byMonth: MonthFrequencyRow[] = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => ({
      monthKey: m.monthKey,
      label: m.label,
      sessions: m.sessions,
      hours: Number((m.minutes / 60).toFixed(1)),
      wastedHours: Number((m.wastedMinutes / 60).toFixed(1)),
    }));

  return {
    totalSessions,
    byWeekday,
    byActivity,
    byItem,
    byMonth,
  };
}
