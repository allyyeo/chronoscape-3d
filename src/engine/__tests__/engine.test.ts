import { describe, expect, it } from 'vitest';
import { computeDayAudit, computeWeekAudit, findFreeGaps, mergeIntervals } from '../timeAudit';
import { findOpportunitySlotsForDate } from '../opportunityFinder';
import { computeProjectHealth } from '../projectHealth';
import type { LifeDomain, Project, TaskItem, TimeBlock } from '../../types/models';

const DEFAULT_SETTINGS = {
  dayStartHour: 8,
  dayEndHour: 20,
  minOpportunityMinutes: 45,
};

const DOMAINS: LifeDomain[] = [
  { id: 'work', name: 'Work', color: '#3B82F6', icon: 'Briefcase', weeklyTargetHours: 35 },
  { id: 'fitness', name: 'Fitness', color: '#10B981', icon: 'Dumbbell', weeklyTargetHours: 6 },
  { id: 'personal', name: 'Personal', color: '#F59E0B', icon: 'Sparkles', weeklyTargetHours: 8 },
];

describe('Time Audit Engine', () => {
  it('merges overlapping intervals accurately', () => {
    const merged = mergeIntervals([
      { start: 600, end: 720 },
      { start: 660, end: 780 },
      { start: 840, end: 900 },
    ]);
    expect(merged).toEqual([
      { start: 600, end: 780 },
      { start: 840, end: 900 },
    ]);
  });

  it('finds free opportunity gaps >= minGapMinutes', () => {
    const gaps = findFreeGaps(
      [
        { start: 540, end: 660 }, // 09:00-11:00
        { start: 690, end: 780 }, // 11:30-13:00 (30m gap ignored when min is 45m)
      ],
      480, // 08:00
      960, // 16:00
      45,
    );
    expect(gaps).toEqual([
      { start: 480, end: 540 }, // 08:00-09:00 (60m)
      { start: 780, end: 960 }, // 13:00-16:00 (180m)
    ]);
  });

  it('distinguishes productive, wasted, and missed blocks in day audit', () => {
    const blocks: TimeBlock[] = [
      {
        id: 'b1',
        title: 'Deep Work',
        domainId: 'work',
        date: '2026-11-30',
        plannedStartMin: 540,
        plannedEndMin: 720, // 180m
        kind: 'productive',
        reviewStatus: 'done',
      },
      {
        id: 'b2',
        title: 'Doomscrolling',
        domainId: 'personal',
        date: '2026-11-30',
        plannedStartMin: 780,
        plannedEndMin: 840, // 60m
        kind: 'wasted',
        reviewStatus: 'wasted',
      },
      {
        id: 'b3',
        title: 'Skipped Run',
        domainId: 'fitness',
        date: '2026-11-30',
        plannedStartMin: 900,
        plannedEndMin: 960,
        kind: 'productive',
        reviewStatus: 'missed',
      },
    ];

    const audit = computeDayAudit('2026-11-30', blocks, DEFAULT_SETTINGS);
    expect(audit.productiveMinutes).toBe(180);
    expect(audit.wastedMinutes).toBe(60);
    expect(audit.domainMinutes['work']).toBe(180);
    expect(audit.focusScore).toBeGreaterThan(0);
    expect(audit.focusScore).toBeLessThan(80);
    // Missed block leaves 900..960 open as opportunity!
    expect(audit.opportunityMinutes).toBeGreaterThanOrEqual(420);
  });
});

describe('Smart Opportunity Finder', () => {
  it('matches tasks that fit open gaps and boosts domains behind weekly target', () => {
    const blocks: TimeBlock[] = [
      {
        id: 'b1',
        title: 'Morning Sprint',
        domainId: 'work',
        date: '2026-11-30',
        plannedStartMin: 480,
        plannedEndMin: 720, // 08:00-12:00
        kind: 'productive',
        reviewStatus: 'done',
      },
      {
        id: 'b2',
        title: 'Afternoon Sync',
        domainId: 'work',
        date: '2026-11-30',
        plannedStartMin: 780,
        plannedEndMin: 1200, // 13:00-20:00
        kind: 'productive',
        reviewStatus: 'done',
      },
    ];

    const tasks: TaskItem[] = [
      {
        id: 't1',
        domainId: 'fitness',
        title: 'HIIT Workout',
        estimatedMinutes: 45,
        priority: 'high',
        completed: false,
        createdAt: '2026-11-30',
      },
      {
        id: 't2',
        domainId: 'work',
        title: 'Long Architecture Doc',
        estimatedMinutes: 120, // Too long for 60m gap!
        priority: 'high',
        completed: false,
        createdAt: '2026-11-30',
      },
    ];

    const weekAudit = computeWeekAudit('2026-11-30', blocks, DEFAULT_SETTINGS);
    const slots = findOpportunitySlotsForDate(
      '2026-11-30',
      blocks,
      tasks,
      DOMAINS,
      weekAudit,
      DEFAULT_SETTINGS,
    );

    expect(slots).toHaveLength(1);
    expect(slots[0].startMin).toBe(720);
    expect(slots[0].endMin).toBe(780);
    expect(slots[0].suggestions).toHaveLength(1);
    expect(slots[0].suggestions[0].task.id).toBe('t1');
  });
});

describe('Project Health Calculator', () => {
  it('flags stalled projects with no recent activity and tracks on_track projects', () => {
    const project: Project = {
      id: 'p1',
      domainId: 'work',
      title: 'Launch Mobile App',
      description: 'Ship v1 to Play Store',
      targetHours: 20,
      deadline: '2026-12-20',
      milestones: [
        { id: 'm1', title: 'Design 3D View', completed: true },
        { id: 'm2', title: 'Build Dashboard', completed: false },
      ],
      createdAt: '2026-11-01',
    };

    const recentBlocks: TimeBlock[] = [
      {
        id: 'b1',
        title: 'Build 3D Scene',
        domainId: 'work',
        projectId: 'p1',
        date: '2026-11-30',
        plannedStartMin: 540,
        plannedEndMin: 780, // 4h
        kind: 'productive',
        reviewStatus: 'done',
      },
    ];

    const activeHealth = computeProjectHealth(project, recentBlocks, '2026-11-30');
    expect(activeHealth.status).toBe('on_track');
    expect(activeHealth.loggedHours).toBe(4);
    expect(activeHealth.progressPercent).toBeGreaterThan(30);

    const stalledHealth = computeProjectHealth(project, [], '2026-11-30');
    expect(stalledHealth.status).toBe('stalled');
  });
});

describe('Project Flow & Frequency Correlation Engine', () => {
  it('tracks both linked project blocks and keyword mentions with frequency & focus correlation', async () => {
    const { computeProjectCorrelation } = await import('../projectCorrelation');
    const project: Project = {
      id: 'p_board',
      domainId: 'work',
      title: 'Board Strategy',
      description: 'Annual board deck',
      targetHours: 10,
      milestones: [],
      createdAt: '2026-11-01',
    };

    const blocks: TimeBlock[] = [
      {
        id: 'b1',
        title: 'Draft Financial Model',
        domainId: 'work',
        projectId: 'p_board',
        date: '2026-11-30',
        plannedStartMin: 540,
        plannedEndMin: 660, // 2h Morning
        kind: 'productive',
        reviewStatus: 'done',
      },
      {
        id: 'b2',
        title: 'Morning Run',
        domainId: 'fitness',
        date: '2026-11-30',
        plannedStartMin: 420,
        plannedEndMin: 480,
        kind: 'productive',
        reviewStatus: 'done',
      },
      {
        id: 'b3',
        title: 'Quick Board Strategy Call',
        domainId: 'work',
        date: '2026-12-02',
        plannedStartMin: 600,
        plannedEndMin: 660, // 1h Morning (matched by mention!)
        kind: 'productive',
        reviewStatus: 'done',
      },
    ];

    const report = computeProjectCorrelation({
      project,
      blocks,
      domains: DOMAINS,
      settings: DEFAULT_SETTINGS,
    });

    expect(report.totalSessions).toBe(2);
    expect(report.totalHours).toBe(3);
    expect(report.peakTimeOfDay).toBe('Morning');
    expect(report.avgCadenceDays).toBe(2);
    expect(report.steps[0].matchedBy).toBe('linked');
    expect(report.steps[1].matchedBy).toBe('mention');
    expect(report.coOccurrences.some((c) => c.domainId === 'fitness')).toBe(true);
  });
});
