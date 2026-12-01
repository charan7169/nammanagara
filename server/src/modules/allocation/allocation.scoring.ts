import { Priority, VehicleType, WasteCategory } from '../../types';

export interface AllocationCandidate {
  unitId: string;
  unitCode: string;
  driverId: string;
  vehicleId: string;
  vehicleType: VehicleType;
  capacityKg: number | null;
  distanceMeters: number | null;
  pendingWorkload: number;
  remainingShiftMinutes: number | null;
}

export interface ScoredCandidate {
  candidate: AllocationCandidate;
  score: number;
  estimatedMinutes: number;
}

export const MAX_PENDING_TASKS_PER_UNIT = 5;
export const MAX_TASK_DURATION_MINUTES = 12 * 60; // 12 hours max per driver

const HEAVY_WASTE_CATEGORIES = new Set<string>([
  WasteCategory.BULK,
  WasteCategory.CONSTRUCTION,
]);

export function computeComplaintPriorityScore(
  priority: string,
  createdAt: Date,
  now = new Date()
): number {
  const base =
    priority === Priority.URGENT
      ? 100
      : priority === Priority.HIGH
        ? 75
        : priority === Priority.MEDIUM
          ? 50
          : 25;

  const ageMinutes = Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / 60000));
  const ageBonus = Math.min(25, Math.floor(ageMinutes / 30));
  return base + ageBonus;
}

export function computeSlaDeadlines(priority: string, now = new Date()): {
  assignmentDeadline: Date;
  arrivalDeadline: Date;
  completionDeadline: Date;
} {
  const hours =
    priority === Priority.URGENT
      ? 2
      : priority === Priority.HIGH
        ? 4
        : priority === Priority.MEDIUM
          ? 8
          : 24;

  const assignmentDeadline = new Date(now.getTime() + 15 * 60000);
  const arrivalDeadline = new Date(now.getTime() + Math.round(hours * 0.5 * 3600000));
  const completionDeadline = new Date(now.getTime() + hours * 3600000);
  return { assignmentDeadline, arrivalDeadline, completionDeadline };
}

export interface TimeAttackTarget {
  tier: 'small' | 'medium' | 'heavy_hazardous';
  targetMinutes: number;
  targetSeconds: number;
  deadlineAt: Date;
  remainingSeconds: number;
  potentialBonusPoints: number;
  disposalWindowMinutes: number;
  timerPaused?: boolean;
  collaboratorCount?: number;
  requiresCollaboration?: boolean;
}

const HAZARDOUS_OR_HEAVY = new Set<string>([
  WasteCategory.HAZARDOUS,
  WasteCategory.E_WASTE,
  WasteCategory.CONSTRUCTION,
  WasteCategory.BULK,
]);

/**
 * Intelligent mathematical Time Attack calculator based on waste category,
 * complaint priority, and distance to collection site:
 * - Small / low: ~1 hour (+ travel buffer) -> 25 bonus pts
 * - Medium: ~5 hours (+ travel buffer) -> 50 bonus pts
 * - Hard / Hazardous / Urgent: 24–48 hours (1–2 days) -> 100–150 bonus pts
 */
export function computeTimeAttackTarget(
  wasteCategory: string,
  priority: string,
  distanceMeters: number | null,
  startedAt: Date,
  now = new Date(),
  collaboratorCount = 1
): TimeAttackTarget {
  const travelBufferMinutes = distanceMeters
    ? Math.min(30, Math.max(0, Math.round(distanceMeters / 300)))
    : 0;

  let tier: TimeAttackTarget['tier'] = 'medium';
  let baseMinutes = 5 * 60;
  let potentialBonusPoints = 50;
  let disposalWindowMinutes = 45;

  if (HAZARDOUS_OR_HEAVY.has(wasteCategory) || priority === Priority.URGENT || priority === Priority.HIGH) {
    tier = 'heavy_hazardous';
    const isTwoDay =
      wasteCategory === WasteCategory.HAZARDOUS ||
      wasteCategory === WasteCategory.E_WASTE ||
      priority === Priority.URGENT;
    baseMinutes = isTwoDay ? 48 * 60 : 24 * 60;
    potentialBonusPoints = isTwoDay ? 150 : 100;
    disposalWindowMinutes = 60;
  } else if (priority === Priority.LOW) {
    tier = 'small';
    baseMinutes = 60;
    potentialBonusPoints = 25;
    disposalWindowMinutes = 30;
  }

  const rawMinutes = baseMinutes + travelBufferMinutes;
  const requiresCollaboration = rawMinutes > MAX_TASK_DURATION_MINUTES;
  const effectiveCollaborators = Math.max(1, collaboratorCount);
  const targetMinutes =
    requiresCollaboration && effectiveCollaborators > 1
      ? Math.min(MAX_TASK_DURATION_MINUTES, Math.ceil(rawMinutes / effectiveCollaborators))
      : rawMinutes;
  const targetSeconds = targetMinutes * 60;
  const deadlineAt = new Date(startedAt.getTime() + targetSeconds * 1000);
  const remainingSeconds = Math.max(
    0,
    Math.floor((deadlineAt.getTime() - now.getTime()) / 1000)
  );

  return {
    tier,
    targetMinutes,
    targetSeconds,
    deadlineAt,
    remainingSeconds,
    potentialBonusPoints,
    disposalWindowMinutes,
    collaboratorCount: effectiveCollaborators,
    requiresCollaboration,
  };
}

export function scoreAllocationCandidate(
  candidate: AllocationCandidate,
  wasteCategory: string,
  priority: string
): ScoredCandidate | null {
  if (candidate.pendingWorkload >= MAX_PENDING_TASKS_PER_UNIT) {
    return null;
  }

  if (candidate.remainingShiftMinutes !== null && candidate.remainingShiftMinutes < 15) {
    return null;
  }

  const distanceKm =
    candidate.distanceMeters !== null ? candidate.distanceMeters / 1000 : 3.0;
  const estimatedMinutes = Math.max(5, Math.round((distanceKm / 20) * 60));

  // Distance score: max 45 pts (closer units score higher)
  const distanceScore = Math.max(0, 45 - distanceKm * 5);

  // Workload score: max 30 pts (idle units score highest)
  const workloadScore = Math.max(0, 30 - candidate.pendingWorkload * 6);

  // Vehicle compatibility score: max 15 pts
  let vehicleScore = 8;
  if (HEAVY_WASTE_CATEGORIES.has(wasteCategory)) {
    if (
      candidate.vehicleType === VehicleType.TIPPER ||
      candidate.vehicleType === VehicleType.COMPACTOR
    ) {
      vehicleScore = 15;
    } else if (candidate.vehicleType === VehicleType.MINI_TRUCK) {
      vehicleScore = 12;
    } else {
      vehicleScore = 3;
    }
  } else if (
    priority === Priority.URGENT &&
    candidate.capacityKg !== null &&
    candidate.capacityKg >= 1000
  ) {
    vehicleScore = 13;
  }

  // Shift margin score: max 10 pts
  let shiftScore = 6;
  if (candidate.remainingShiftMinutes !== null) {
    shiftScore = candidate.remainingShiftMinutes >= estimatedMinutes + 30 ? 10 : 4;
  }

  const totalScore = Number(
    (distanceScore + workloadScore + vehicleScore + shiftScore).toFixed(2)
  );

  return {
    candidate,
    score: totalScore,
    estimatedMinutes,
  };
}

export function selectRankedCandidates(
  candidates: AllocationCandidate[],
  wasteCategory: string,
  priority: string
): ScoredCandidate[] {
  return candidates
    .map((c) => scoreAllocationCandidate(c, wasteCategory, priority))
    .filter((item): item is ScoredCandidate => item !== null)
    .sort((a, b) => {
      if (a.candidate.pendingWorkload !== b.candidate.pendingWorkload) {
        return a.candidate.pendingWorkload - b.candidate.pendingWorkload;
      }
      return b.score - a.score;
    });
}

export function selectBestCandidate(
  candidates: AllocationCandidate[],
  wasteCategory: string,
  priority: string
): ScoredCandidate | null {
  return selectRankedCandidates(candidates, wasteCategory, priority)[0] ?? null;
}
