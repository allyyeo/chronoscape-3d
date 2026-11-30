import type { Project, ProjectHealthMetrics, ProjectHealthStatus, TimeBlock } from '../types/models';
import { diffDays, toDateKey } from '../utils/dateUtils';
import { getEffectiveInterval, isWastedBlock } from './timeAudit';

export function computeProjectHealth(
  project: Project,
  allBlocks: TimeBlock[],
  todayKey: string = toDateKey(new Date()),
): ProjectHealthMetrics {
  const projectBlocks = allBlocks.filter(
    (b) => b.projectId === project.id && b.reviewStatus !== 'missed' && !isWastedBlock(b),
  );

  let loggedMinutes = 0;
  let lastActivityDate: string | undefined;

  for (const block of projectBlocks) {
    const eff = getEffectiveInterval(block);
    loggedMinutes += eff.end - eff.start;
    if (!lastActivityDate || block.date > lastActivityDate) {
      lastActivityDate = block.date;
    }
  }

  const loggedHours = Number((loggedMinutes / 60).toFixed(1));
  const milestoneTotal = project.milestones.length;
  const milestoneCompleted = project.milestones.filter((m) => m.completed).length;

  const hoursRatio = project.targetHours > 0 ? Math.min(1, loggedHours / project.targetHours) : 0;
  const milestoneRatio = milestoneTotal > 0 ? milestoneCompleted / milestoneTotal : hoursRatio;

  // Blend milestones (60%) + hours invested (40%) when milestones exist
  const blended = milestoneTotal > 0 ? milestoneRatio * 0.6 + hoursRatio * 0.4 : hoursRatio;
  const progressPercent = Math.round(Math.min(100, blended * 100));

  const daysSinceActivity = lastActivityDate ? Math.max(0, diffDays(lastActivityDate, todayKey)) : null;

  let status: ProjectHealthStatus = 'on_track';
  let statusReason = 'Steady momentum';

  if (progressPercent >= 100 || (milestoneTotal > 0 && milestoneCompleted === milestoneTotal)) {
    status = 'completed';
    statusReason = 'All milestones completed';
  } else if (project.deadline) {
    const daysLeft = diffDays(todayKey, project.deadline);
    if (daysLeft < 0) {
      status = 'at_risk';
      statusReason = `Past deadline by ${Math.abs(daysLeft)}d`;
    } else if (daysLeft <= 5 && progressPercent < 75) {
      status = 'at_risk';
      statusReason = `${daysLeft}d left with ${100 - progressPercent}% remaining`;
    } else if (daysSinceActivity === null || daysSinceActivity >= 7) {
      status = 'stalled';
      statusReason =
        daysSinceActivity === null ? 'No time logged yet' : `No activity in ${daysSinceActivity} days`;
    } else {
      status = 'on_track';
      statusReason = `${daysLeft}d to deadline · Active`;
    }
  } else if (daysSinceActivity === null || daysSinceActivity >= 7) {
    status = 'stalled';
    statusReason =
      daysSinceActivity === null ? 'No time logged yet' : `No activity in ${daysSinceActivity} days`;
  } else {
    status = 'on_track';
    statusReason = daysSinceActivity === 0 ? 'Active today' : `Active ${daysSinceActivity}d ago`;
  }

  return {
    project,
    loggedHours,
    progressPercent,
    milestoneCompleted,
    milestoneTotal,
    lastActivityDate,
    daysSinceActivity,
    status,
    statusReason,
  };
}
