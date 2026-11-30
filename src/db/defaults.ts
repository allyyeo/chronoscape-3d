import type { LifeDomain, Project, TaskItem, TimeBlock, UserSettings } from '../types/models';
import { addDays, getWeekStart, toDateKey } from '../utils/dateUtils';

export type DemoPersonaId = 'fitness_trainer' | 'ceo' | 'secretary';

export interface DemoPersonaMeta {
  id: DemoPersonaId;
  label: string;
  roleTitle: string;
  tagline: string;
}

export const DEMO_PERSONAS: DemoPersonaMeta[] = [
  {
    id: 'fitness_trainer',
    label: 'Fitness Trainer',
    roleTitle: 'Alex · Personal Trainer & Coach',
    tagline: 'Client coaching, program design, personal training & recovery',
  },
  {
    id: 'ceo',
    label: 'CEO',
    roleTitle: 'Morgan · Founder & CEO',
    tagline: 'Strategy, board prep, leadership 1:1s, fitness & family',
  },
  {
    id: 'secretary',
    label: 'Secretary',
    roleTitle: 'Sam · Executive Secretary',
    tagline: 'Calendar triage, travel logistics, board ops & personal balance',
  },
];

// Warm, humanized natural-yet-clear color palette
export const DEFAULT_DOMAINS: LifeDomain[] = [
  { id: 'dom_work', name: 'Work & Focus', color: '#3B6FD8', icon: 'Briefcase', weeklyTargetHours: 32 },
  { id: 'dom_fitness', name: 'Fitness & Health', color: '#2D9B78', icon: 'Dumbbell', weeklyTargetHours: 6 },
  { id: 'dom_personal', name: 'Personal & Life', color: '#D98A2B', icon: 'Sparkles', weeklyTargetHours: 8 },
  { id: 'dom_learning', name: 'Growth & Prep', color: '#7C5CBF', icon: 'BookOpen', weeklyTargetHours: 5 },
];

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'singleton',
  theme: 'light',
  dayStartHour: 6,
  dayEndHour: 21,
  minOpportunityMinutes: 45,
  default3DView: 'city',
};

export function buildPersonaDataset(
  persona: DemoPersonaId,
  referenceDate: Date = new Date(),
): {
  domains: LifeDomain[];
  projects: Project[];
  tasks: TaskItem[];
  blocks: TimeBlock[];
} {
  const todayKey = toDateKey(referenceDate);
  const weekStart = getWeekStart(todayKey);
  const d = (offset: number) => addDays(weekStart, offset);

  if (persona === 'fitness_trainer') {
    const domains: LifeDomain[] = [
      { id: 'dom_work', name: 'Client Coaching', color: '#3B6FD8', icon: 'Briefcase', weeklyTargetHours: 26 },
      { id: 'dom_fitness', name: 'My Training', color: '#2D9B78', icon: 'Dumbbell', weeklyTargetHours: 8 },
      { id: 'dom_personal', name: 'Personal & Rest', color: '#D98A2B', icon: 'Sparkles', weeklyTargetHours: 8 },
      { id: 'dom_learning', name: 'Program & Content', color: '#7C5CBF', icon: 'BookOpen', weeklyTargetHours: 6 },
    ];

    const projects: Project[] = [
      {
        id: 'ft_p1',
        domainId: 'dom_work',
        title: '12-Week Transformation Cohort',
        description: 'Weekly check-ins, form reviews, and custom workout plans for 14 clients.',
        targetHours: 28,
        deadline: addDays(todayKey, 18),
        milestones: [
          { id: 'ft_m1', title: 'Complete baseline movement screens', completed: true },
          { id: 'ft_m2', title: 'Deliver Phase 2 hypertrophy plans', completed: true },
          { id: 'ft_m3', title: 'Mid-cohort body composition check', completed: false },
        ],
        createdAt: addDays(todayKey, -12),
      },
      {
        id: 'ft_p2',
        domainId: 'dom_fitness',
        title: 'Half-Marathon & Mobility Prep',
        description: 'Maintain personal conditioning alongside client coaching.',
        targetHours: 14,
        deadline: addDays(todayKey, 30),
        milestones: [
          { id: 'ft_m4', title: '10K tempo under 48m', completed: true },
          { id: 'ft_m5', title: '15K weekend long run', completed: false },
        ],
        createdAt: addDays(todayKey, -10),
      },
      {
        id: 'ft_p3',
        domainId: 'dom_learning',
        title: 'Mobility Video Library',
        description: 'Film 15 short exercise form demos for client app.',
        targetHours: 10,
        deadline: addDays(todayKey, 6),
        milestones: [
          { id: 'ft_m6', title: 'Script 15 movement cues', completed: true },
          { id: 'ft_m7', title: 'Film hip & shoulder series', completed: false },
        ],
        createdAt: addDays(todayKey, -8),
      },
    ];

    const tasks: TaskItem[] = [
      { id: 'ft_t1', projectId: 'ft_p1', domainId: 'dom_work', title: 'Review Client Nutrition Logs', estimatedMinutes: 45, priority: 'high', completed: false, createdAt: todayKey },
      { id: 'ft_t2', projectId: 'ft_p3', domainId: 'dom_learning', title: 'Film 3 Squat Warm-Up Demos', estimatedMinutes: 60, priority: 'high', completed: false, createdAt: todayKey },
      { id: 'ft_t3', projectId: 'ft_p2', domainId: 'dom_fitness', title: '45m Zone-2 Easy Jog', estimatedMinutes: 45, priority: 'medium', completed: false, createdAt: todayKey },
      { id: 'ft_t4', domainId: 'dom_personal', title: 'Weekly Meal Prep & Groceries', estimatedMinutes: 60, priority: 'medium', completed: false, createdAt: todayKey },
    ];

    const blocks: TimeBlock[] = [
      // Mon
      { id: 'ft_b1', title: '6:30 AM 1:1 Client Strength', domainId: 'dom_work', projectId: 'ft_p1', date: d(0), plannedStartMin: 390, plannedEndMin: 510, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b2', title: 'Group Conditioning Class', domainId: 'dom_work', projectId: 'ft_p1', date: d(0), plannedStartMin: 540, plannedEndMin: 630, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b3', title: 'Own Upper Body & Core', domainId: 'dom_fitness', projectId: 'ft_p2', date: d(0), plannedStartMin: 690, plannedEndMin: 765, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b4', title: 'Instagram Reels Scroll', domainId: 'dom_personal', date: d(0), plannedStartMin: 840, plannedEndMin: 900, kind: 'wasted', reviewStatus: 'wasted', notes: 'Intended to post 1 story, scrolled for an hour' },
      { id: 'ft_b5', title: 'Evening Personal Training', domainId: 'dom_work', projectId: 'ft_p1', date: d(0), plannedStartMin: 1020, plannedEndMin: 1140, kind: 'productive', reviewStatus: 'done' },
      // Tue
      { id: 'ft_b6', title: 'Morning Client Mobility & HIIT', domainId: 'dom_work', projectId: 'ft_p1', date: d(1), plannedStartMin: 420, plannedEndMin: 540, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b7', title: 'Client Programming & Check-ins', domainId: 'dom_learning', projectId: 'ft_p3', date: d(1), plannedStartMin: 600, plannedEndMin: 720, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b8', title: 'Own 8K Tempo Run', domainId: 'dom_fitness', projectId: 'ft_p2', date: d(1), plannedStartMin: 900, plannedEndMin: 960, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b9', title: 'Evening Client Sessions', domainId: 'dom_work', projectId: 'ft_p1', date: d(1), plannedStartMin: 1050, plannedEndMin: 1170, kind: 'productive', reviewStatus: 'done' },
      // Wed
      { id: 'ft_b10', title: 'Early Bird Strength Clients', domainId: 'dom_work', projectId: 'ft_p1', date: d(2), plannedStartMin: 390, plannedEndMin: 510, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b11', title: 'Film Shoulder Mobility Clips', domainId: 'dom_learning', projectId: 'ft_p3', date: d(2), plannedStartMin: 600, plannedEndMin: 690, kind: 'productive', reviewStatus: 'done' },
      { id: 'ft_b12', title: 'Unplanned Chatting at Gym Desk', domainId: 'dom_personal', date: d(2), plannedStartMin: 720, plannedEndMin: 780, kind: 'wasted', reviewStatus: 'wasted' },
      { id: 'ft_b13', title: 'Physio & Recovery Stretch', domainId: 'dom_personal', date: d(2), plannedStartMin: 960, plannedEndMin: 1035, kind: 'productive', reviewStatus: 'done' },
      // Thu
      { id: 'ft_b14', title: 'Morning 1:1 Coaching Block', domainId: 'dom_work', projectId: 'ft_p1', date: d(3), plannedStartMin: 420, plannedEndMin: 570, kind: 'productive', reviewStatus: 'pending' },
      { id: 'ft_b15', title: 'Own Lower Body Strength', domainId: 'dom_fitness', projectId: 'ft_p2', date: d(3), plannedStartMin: 690, plannedEndMin: 765, kind: 'productive', reviewStatus: 'pending' },
      { id: 'ft_b16', title: 'Evening Group Bootcamp', domainId: 'dom_work', projectId: 'ft_p1', date: d(3), plannedStartMin: 1050, plannedEndMin: 1140, kind: 'productive', reviewStatus: 'pending' },
      // Fri
      { id: 'ft_b17', title: 'Client Progress Assessments', domainId: 'dom_work', projectId: 'ft_p1', date: d(4), plannedStartMin: 450, plannedEndMin: 600, kind: 'productive', reviewStatus: 'pending' },
      { id: 'ft_b18', title: 'Weekly Nutrition & Plan Updates', domainId: 'dom_learning', projectId: 'ft_p1', date: d(4), plannedStartMin: 720, plannedEndMin: 810, kind: 'productive', reviewStatus: 'pending' },
      { id: 'ft_b19', title: 'Dinner with Friends', domainId: 'dom_personal', date: d(4), plannedStartMin: 1110, plannedEndMin: 1230, kind: 'productive', reviewStatus: 'pending' },
      // Sat
      { id: 'ft_b20', title: 'Saturday Community Run Club', domainId: 'dom_fitness', projectId: 'ft_p2', date: d(5), plannedStartMin: 480, plannedEndMin: 585, kind: 'productive', reviewStatus: 'pending' },
    ];

    return { domains, projects, tasks, blocks };
  }

  if (persona === 'secretary') {
    const domains: LifeDomain[] = [
      { id: 'dom_work', name: 'Exec Operations', color: '#3B6FD8', icon: 'Briefcase', weeklyTargetHours: 34 },
      { id: 'dom_fitness', name: 'Wellness & Walk', color: '#2D9B78', icon: 'Dumbbell', weeklyTargetHours: 5 },
      { id: 'dom_personal', name: 'Personal & Home', color: '#D98A2B', icon: 'Sparkles', weeklyTargetHours: 8 },
      { id: 'dom_learning', name: 'Systems & Tools', color: '#7C5CBF', icon: 'BookOpen', weeklyTargetHours: 4 },
    ];

    const projects: Project[] = [
      {
        id: 'sec_p1',
        domainId: 'dom_work',
        title: 'Q4 Annual Board Retreat',
        description: 'Venue booking, executive travel itineraries, catering, and briefing binders.',
        targetHours: 20,
        deadline: addDays(todayKey, 9),
        milestones: [
          { id: 'sec_m1', title: 'Confirm hotel & AV contract', completed: true },
          { id: 'sec_m2', title: 'Finalize flight & airport transfers', completed: true },
          { id: 'sec_m3', title: 'Distribute board briefing packs', completed: false },
        ],
        createdAt: addDays(todayKey, -14),
      },
      {
        id: 'sec_p2',
        domainId: 'dom_learning',
        title: 'Inbox & Calendar Automation',
        description: 'Build templates and triage rules to save 4 hours/week.',
        targetHours: 8,
        milestones: [
          { id: 'sec_m4', title: 'Standardize meeting brief template', completed: true },
          { id: 'sec_m5', title: 'Set up VIP filter rules', completed: false },
        ],
        createdAt: addDays(todayKey, -7),
      },
      {
        id: 'sec_p3',
        domainId: 'dom_fitness',
        title: 'Daily 8,000 Steps & Pilates',
        description: 'Protect midday movement despite busy office schedule.',
        targetHours: 10,
        milestones: [
          { id: 'sec_m6', title: '3x Pilates sessions this week', completed: false },
        ],
        createdAt: addDays(todayKey, -5),
      },
    ];

    const tasks: TaskItem[] = [
      { id: 'sec_t1', projectId: 'sec_p1', domainId: 'dom_work', title: 'Confirm Board Dinner Dietary List', estimatedMinutes: 45, priority: 'high', completed: false, createdAt: todayKey },
      { id: 'sec_t2', projectId: 'sec_p2', domainId: 'dom_learning', title: 'Organize Shared Expense Templates', estimatedMinutes: 45, priority: 'medium', completed: false, createdAt: todayKey },
      { id: 'sec_t3', projectId: 'sec_p3', domainId: 'dom_fitness', title: '45m Evening Pilates Class', estimatedMinutes: 45, priority: 'high', completed: false, createdAt: todayKey },
      { id: 'sec_t4', domainId: 'dom_personal', title: 'Renew Passport & Home Admin', estimatedMinutes: 30, priority: 'low', completed: false, createdAt: todayKey },
    ];

    const blocks: TimeBlock[] = [
      // Mon
      { id: 'sec_b1', title: 'Executive Calendar & Inbox Triage', domainId: 'dom_work', projectId: 'sec_p1', date: d(0), plannedStartMin: 510, plannedEndMin: 630, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b2', title: 'Board Retreat Vendor Calls', domainId: 'dom_work', projectId: 'sec_p1', date: d(0), plannedStartMin: 660, plannedEndMin: 750, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b3', title: 'Lunchtime Park Walk', domainId: 'dom_fitness', projectId: 'sec_p3', date: d(0), plannedStartMin: 780, plannedEndMin: 825, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b4', title: 'Back-and-Forth Scheduling Reshuffle', domainId: 'dom_work', date: d(0), plannedStartMin: 870, plannedEndMin: 930, kind: 'wasted', reviewStatus: 'wasted', notes: 'Multiple uncoordinated meeting changes' },
      { id: 'sec_b5', title: 'Leadership Meeting Minutes & Actions', domainId: 'dom_work', date: d(0), plannedStartMin: 960, plannedEndMin: 1050, kind: 'productive', reviewStatus: 'done' },
      // Tue
      { id: 'sec_b6', title: 'Morning Briefing Prep', domainId: 'dom_work', projectId: 'sec_p1', date: d(1), plannedStartMin: 510, plannedEndMin: 615, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b7', title: 'Travel & Hotel Confirmations', domainId: 'dom_work', projectId: 'sec_p1', date: d(1), plannedStartMin: 660, plannedEndMin: 765, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b8', title: 'Expense Reconciliation & Approvals', domainId: 'dom_work', date: d(1), plannedStartMin: 870, plannedEndMin: 990, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b9', title: 'Pilates Studio Session', domainId: 'dom_fitness', projectId: 'sec_p3', date: d(1), plannedStartMin: 1080, plannedEndMin: 1140, kind: 'productive', reviewStatus: 'done' },
      // Wed
      { id: 'sec_b10', title: 'Inbox Zero & Priority Routing', domainId: 'dom_work', date: d(2), plannedStartMin: 510, plannedEndMin: 600, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b11', title: 'Board Briefing Deck Formatting', domainId: 'dom_work', projectId: 'sec_p1', date: d(2), plannedStartMin: 645, plannedEndMin: 780, kind: 'productive', reviewStatus: 'done' },
      { id: 'sec_b12', title: 'Ad-Hoc Office Interruptions', domainId: 'dom_work', date: d(2), plannedStartMin: 840, plannedEndMin: 915, kind: 'wasted', reviewStatus: 'wasted' },
      { id: 'sec_b13', title: 'Automation Workflow Setup', domainId: 'dom_learning', projectId: 'sec_p2', date: d(2), plannedStartMin: 960, plannedEndMin: 1035, kind: 'productive', reviewStatus: 'done' },
      // Thu
      { id: 'sec_b14', title: 'Executive 1:1 & Weekly Sync Prep', domainId: 'dom_work', projectId: 'sec_p1', date: d(3), plannedStartMin: 510, plannedEndMin: 630, kind: 'productive', reviewStatus: 'pending' },
      { id: 'sec_b15', title: 'Client Hospitality & Catering', domainId: 'dom_work', projectId: 'sec_p1', date: d(3), plannedStartMin: 720, plannedEndMin: 810, kind: 'productive', reviewStatus: 'pending' },
      { id: 'sec_b16', title: 'Family Dinner & Unwind', domainId: 'dom_personal', date: d(3), plannedStartMin: 1110, plannedEndMin: 1215, kind: 'productive', reviewStatus: 'pending' },
      // Fri
      { id: 'sec_b17', title: 'Next-Week Calendar Lock-In', domainId: 'dom_work', date: d(4), plannedStartMin: 540, plannedEndMin: 660, kind: 'productive', reviewStatus: 'pending' },
      { id: 'sec_b18', title: 'Board Pack Final Proofread', domainId: 'dom_work', projectId: 'sec_p1', date: d(4), plannedStartMin: 840, plannedEndMin: 945, kind: 'productive', reviewStatus: 'pending' },
      // Sat
      { id: 'sec_b19', title: 'Morning Yoga & Farmers Market', domainId: 'dom_personal', date: d(5), plannedStartMin: 570, plannedEndMin: 690, kind: 'productive', reviewStatus: 'pending' },
    ];

    return { domains, projects, tasks, blocks };
  }

  // Default: CEO persona
  const domains: LifeDomain[] = [
    { id: 'dom_work', name: 'Leadership & Strategy', color: '#3B6FD8', icon: 'Briefcase', weeklyTargetHours: 36 },
    { id: 'dom_fitness', name: 'Health & Energy', color: '#2D9B78', icon: 'Dumbbell', weeklyTargetHours: 6 },
    { id: 'dom_personal', name: 'Family & Personal', color: '#D98A2B', icon: 'Sparkles', weeklyTargetHours: 10 },
    { id: 'dom_learning', name: 'Reading & Advisory', color: '#7C5CBF', icon: 'BookOpen', weeklyTargetHours: 4 },
  ];

  const projects: Project[] = [
    {
      id: 'ceo_deal',
      domainId: 'dom_work',
      title: 'Apex Corp Enterprise Deal (7 Meetings)',
      description: 'Full 7-meeting client deal journey from initial discovery to signed contract.',
      targetHours: 8,
      deadline: d(4),
      milestones: [
        { id: 'ceo_dm1', title: 'Discovery & Pain Points', completed: true },
        { id: 'ceo_dm2', title: 'Technical Demo & Proposal', completed: true },
        { id: 'ceo_dm3', title: 'Security & Pricing Sign-off', completed: true },
        { id: 'ceo_dm4', title: 'Deal Closed & Handover', completed: true },
      ],
      createdAt: addDays(todayKey, -38),
    },
    {
      id: 'ceo_p1',
      domainId: 'dom_work',
      title: '2027 Growth & Series B Story',
      description: 'Align leadership team, financial model, and investor narrative.',
      targetHours: 26,
      deadline: addDays(todayKey, 14),
      milestones: [
        { id: 'ceo_m1', title: 'Lock 3-year financial model', completed: true },
        { id: 'ceo_m2', title: 'Finalize product vision deck', completed: true },
        { id: 'ceo_m3', title: 'Run 3 partner dry-runs', completed: false },
      ],
      createdAt: addDays(todayKey, -15),
    },
    {
      id: 'ceo_p2',
      domainId: 'dom_work',
      title: 'VP Engineering Hire',
      description: 'Final-stage executive interviews and reference checks.',
      targetHours: 12,
      deadline: addDays(todayKey, 7),
      milestones: [
        { id: 'ceo_m4', title: 'Shortlist top 3 candidates', completed: true },
        { id: 'ceo_m5', title: 'Complete leadership panel', completed: false },
      ],
      createdAt: addDays(todayKey, -10),
    },
    {
      id: 'ceo_p3',
      domainId: 'dom_fitness',
      title: 'Executive Energy & Longevity',
      description: '4 workouts/week + 7.5h sleep consistency.',
      targetHours: 12,
      milestones: [
        { id: 'ceo_m6', title: '4 morning sessions completed', completed: true },
        { id: 'ceo_m7', title: 'Weekend outdoor trail hike', completed: false },
      ],
      createdAt: addDays(todayKey, -12),
    },
  ];

  const tasks: TaskItem[] = [
    { id: 'ceo_t1', projectId: 'ceo_p1', domainId: 'dom_work', title: 'Review Q4 Board Memo Draft', estimatedMinutes: 60, priority: 'high', completed: false, createdAt: todayKey },
    { id: 'ceo_t2', projectId: 'ceo_p2', domainId: 'dom_work', title: 'Call Candidate References', estimatedMinutes: 45, priority: 'high', completed: false, createdAt: todayKey },
    { id: 'ceo_t3', projectId: 'ceo_p3', domainId: 'dom_fitness', title: '45m Rowing & Mobility Session', estimatedMinutes: 45, priority: 'medium', completed: false, createdAt: todayKey },
    { id: 'ceo_t4', domainId: 'dom_personal', title: 'Plan Family Weekend Getaway', estimatedMinutes: 30, priority: 'medium', completed: false, createdAt: todayKey },
  ];

  const blocks: TimeBlock[] = [
    // Mon
    { id: 'ceo_b1', title: 'Morning Strength & Mobility', domainId: 'dom_fitness', projectId: 'ceo_p3', date: d(0), plannedStartMin: 420, plannedEndMin: 480, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b2', title: 'Executive Team Weekly Kickoff', domainId: 'dom_work', projectId: 'ceo_p1', date: d(0), plannedStartMin: 540, plannedEndMin: 660, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b3', title: 'Investor Narrative Deep Work', domainId: 'dom_work', projectId: 'ceo_p1', date: d(0), plannedStartMin: 750, plannedEndMin: 900, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b4', title: 'Unfocused Slack & News Loop', domainId: 'dom_work', date: d(0), plannedStartMin: 930, plannedEndMin: 990, kind: 'wasted', reviewStatus: 'wasted', notes: 'Reactive thread checking between calls' },
    { id: 'ceo_b5', title: 'Family Dinner & Unplugged Evening', domainId: 'dom_personal', date: d(0), plannedStartMin: 1110, plannedEndMin: 1230, kind: 'productive', reviewStatus: 'done' },
    // Tue
    { id: 'ceo_b6', title: 'Product Strategy & Roadmap Review', domainId: 'dom_work', projectId: 'ceo_p1', date: d(1), plannedStartMin: 540, plannedEndMin: 690, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b7', title: 'VP Engineering Final Interview', domainId: 'dom_work', projectId: 'ceo_p2', date: d(1), plannedStartMin: 780, plannedEndMin: 870, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b8', title: 'Customer Advisory Call', domainId: 'dom_work', date: d(1), plannedStartMin: 930, plannedEndMin: 1020, kind: 'productive', reviewStatus: 'overrun', actualStartMin: 930, actualEndMin: 1050 },
    { id: 'ceo_b9', title: 'Evening Run & Podcast', domainId: 'dom_fitness', projectId: 'ceo_p3', date: d(1), plannedStartMin: 1080, plannedEndMin: 1140, kind: 'productive', reviewStatus: 'done' },
    // Wed
    { id: 'ceo_b10', title: 'Deep Strategy: 2027 Plan', domainId: 'dom_work', projectId: 'ceo_p1', date: d(2), plannedStartMin: 510, plannedEndMin: 690, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b11', title: 'Leadership 1:1s (CPO & CFO)', domainId: 'dom_work', date: d(2), plannedStartMin: 780, plannedEndMin: 900, kind: 'productive', reviewStatus: 'done' },
    { id: 'ceo_b12', title: 'Low-Value Status Meeting', domainId: 'dom_work', date: d(2), plannedStartMin: 945, plannedEndMin: 1020, kind: 'wasted', reviewStatus: 'wasted', notes: 'Should have been an async memo' },
    { id: 'ceo_b13', title: 'Industry Reading & Notes', domainId: 'dom_learning', date: d(2), plannedStartMin: 1140, plannedEndMin: 1200, kind: 'productive', reviewStatus: 'done' },
    // Thu
    { id: 'ceo_b14', title: 'Morning Gym Session', domainId: 'dom_fitness', projectId: 'ceo_p3', date: d(3), plannedStartMin: 420, plannedEndMin: 480, kind: 'productive', reviewStatus: 'pending' },
    { id: 'ceo_b15', title: 'Investor Pitch Dry-Run', domainId: 'dom_work', projectId: 'ceo_p1', date: d(3), plannedStartMin: 570, plannedEndMin: 720, kind: 'productive', reviewStatus: 'pending' },
    { id: 'ceo_b16', title: 'Key Enterprise Deal Call', domainId: 'dom_work', date: d(3), plannedStartMin: 840, plannedEndMin: 930, kind: 'productive', reviewStatus: 'pending' },
    // Fri
    { id: 'ceo_b17', title: 'Company All-Hands & Q&A', domainId: 'dom_work', date: d(4), plannedStartMin: 600, plannedEndMin: 690, kind: 'productive', reviewStatus: 'pending' },
    { id: 'ceo_b18', title: 'Weekly Reflection & Next-Week Priorities', domainId: 'dom_learning', date: d(4), plannedStartMin: 900, plannedEndMin: 990, kind: 'productive', reviewStatus: 'pending' },
    // Sat
    { id: 'ceo_b19', title: 'Family Trail Hike & Brunch', domainId: 'dom_personal', projectId: 'ceo_p3', date: d(5), plannedStartMin: 540, plannedEndMin: 720, kind: 'productive', reviewStatus: 'pending' },

    // 7-Meeting Multi-Week Client Deal Journey: Apex Corp Enterprise Deal (36 days from Discovery to Deal Closed)
    {
      id: 'ceo_deal_m1',
      title: 'Apex Corp · Mtg #1: Initial Discovery',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: addDays(d(0), -34),
      plannedStartMin: 600,
      plannedEndMin: 645,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Discovery',
      notes: 'Met VP Ops & IT Lead. Key pain point: 14h/week lost in manual reporting. Confirmed Q4 budget window.',
    },
    {
      id: 'ceo_deal_m2',
      title: 'Apex Corp · Mtg #2: Live Technical Demo',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: addDays(d(0), -28),
      plannedStartMin: 660,
      plannedEndMin: 720,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Demo Passed',
      notes: 'Walked through live 3D workflow & API integration. Team loved UX; requested SSO & audit log details.',
    },
    {
      id: 'ceo_deal_m3',
      title: 'Apex Corp · Mtg #3: Scope & Proposal Review',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: addDays(d(0), -18),
      plannedStartMin: 840,
      plannedEndMin: 915,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Proposal Sent',
      notes: 'Presented 150-seat rollout proposal ($120k ARR). Client asked to phase rollout across 2 regions.',
    },
    {
      id: 'ceo_deal_m4',
      title: 'Apex Corp · Mtg #4: Security & CFO Q&A',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: addDays(d(0), -12),
      plannedStartMin: 600,
      plannedEndMin: 660,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Security Cleared',
      notes: 'Completed SOC2 & data residency Q&A with InfoSec; CFO aligned on 3.4x ROI payback in 6 months.',
    },
    {
      id: 'ceo_deal_m5',
      title: 'Apex Corp · Mtg #5: Pricing & Terms Negotiation',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: addDays(d(0), -5),
      plannedStartMin: 900,
      plannedEndMin: 945,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Terms Agreed',
      notes: 'Agreed on 2-year annual prepay with 8% volume discount and dedicated onboarding sprint.',
    },
    {
      id: 'ceo_deal_m6',
      title: 'Apex Corp · Mtg #6: Legal Redlines & Sign-Off',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: d(1),
      plannedStartMin: 720,
      plannedEndMin: 750,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Ready to Sign',
      notes: 'Cleared final 2 liability redlines with counsel. DocuSign envelope sent for executive signatures.',
    },
    {
      id: 'ceo_deal_m7',
      title: 'Apex Corp · Mtg #7: Deal Closed & Kickoff!',
      domainId: 'dom_work',
      projectId: 'ceo_deal',
      date: d(4),
      plannedStartMin: 750,
      plannedEndMin: 810,
      kind: 'productive',
      reviewStatus: 'done',
      outcome: 'Deal Closed',
      notes: 'Contract signed ($120k ARR)! Introduced Customer Success Lead and locked Week 1 implementation kickoff.',
    },
  ];

  return { domains, projects, tasks, blocks };
}

export function buildSampleDataset(referenceDate: Date = new Date()) {
  return buildPersonaDataset('ceo', referenceDate);
}
