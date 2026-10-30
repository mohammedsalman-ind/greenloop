/**
 * Rolling 48-Hour Delivery Windows & Live Yard Gate Queue Engine
 * 
 * Replaces rigid hourly/daily gate intake slots that break when heavy dumpers
 * get stuck in traffic jams on Delhi-Meerut Expressway or Western Peripheral Expressway (WPE).
 *
 * Real-world Indian ground truth:
 * - Delhi Traffic Police / CAQM ban heavy dumpers during daytime peak hours.
 * - Heavy salvage transit happens primarily during Night Curfew Windows (11:00 PM – 06:00 AM).
 * - "Rolling 48-Hour Delivery Windows" allow flexible intake across 2 operating days.
 * - Live Yard Gate Queue Status gives real-time visibility (Clear vs Busy vs High Queue).
 */

export type GateStatusType = 'clear' | 'busy' | 'congested';

export interface YardGateQueueStatus {
  status: GateStatusType;
  trucksWaiting: number;
  waitingTrucks?: number; // Ergonomic alias
  estimatedWaitMinutes: number;
  label: string;
  badgeEmoji: string;
  advice: string;
  updatedAt: string;
}

export interface RollingDeliveryWindow {
  windowHours: number; // 48 hours default
  startDate: string; // ISO
  endDate: string; // ISO
  startFormatted: string; // e.g. "12 Nov 2026"
  endFormatted: string; // e.g. "14 Nov 2026"
  windowLabel: string; // "Expected Delivery: 12 Nov – 14 Nov 2026 (Gate Open 24x7 for Night Tipping)"
  hoursRemaining: number;
  isWithinWindow: boolean;
  isNightTippingAllowed: boolean; // 24x7 night tipping supported
  isNightTippingPeak: boolean; // 11:00 PM – 06:00 AM (Delhi NCR curfew window)
  nightTippingAdvice: string;
}

export const GATE_STATUS_PRESETS: Record<GateStatusType, { trucks: number; waitMin: number; label: string; emoji: string; advice: string }> = {
  clear: {
    trucks: 0,
    waitMin: 0,
    label: 'Gate Status: Clear (0 trucks waiting)',
    emoji: '🟢',
    advice: 'Weighbridge & unloading bays empty. Proceed directly to Electronic Weighbridge 1.',
  },
  busy: {
    trucks: 3,
    waitMin: 40,
    label: 'Gate Status: Busy (3 trucks in line, ~40 min wait)',
    emoji: '🟡',
    advice: '3 trucks currently in queue. Moderate turnaround time (~40 mins). Staging bay open.',
  },
  congested: {
    trucks: 7,
    waitMin: 85,
    label: 'Gate Status: High Queue (7 trucks in line, ~85 min wait)',
    emoji: '🔴',
    advice: 'Heavy intake volume. Recommend night tipping window (after 11:00 PM) to avoid idle fuel burn.',
  },
};

/**
 * Calculates a rolling 48-hour delivery window from a given reference date
 */
export function calculateRollingWindow(baseDateInput?: string | Date, windowHours = 48): RollingDeliveryWindow {
  const base = baseDateInput ? new Date(baseDateInput) : new Date();
  const start = isNaN(base.getTime()) ? new Date() : new Date(base);
  
  // End date is exactly windowHours ahead
  const end = new Date(start.getTime() + windowHours * 60 * 60 * 1000);
  const now = new Date();

  const currentHour = now.getHours();
  // Delhi-NCR heavy truck window: 11:00 PM to 06:00 AM
  const isNightTippingPeak = currentHour >= 23 || currentHour < 6;

  const msRemaining = end.getTime() - now.getTime();
  const hoursRemaining = Math.max(0, Math.round(msRemaining / (1000 * 60 * 60)));
  const isWithinWindow = now >= start && now <= end;

  const startFormatted = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const endFormatted = end.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  return {
    windowHours,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    startFormatted,
    endFormatted,
    windowLabel: `Expected Delivery: ${startFormatted} – ${endFormatted} (Gate Open 24x7 for Night Tipping)`,
    hoursRemaining,
    isWithinWindow,
    isNightTippingAllowed: true,
    isNightTippingPeak,
    nightTippingAdvice: isNightTippingPeak
      ? '🌙 Night Curfew Open (11:00 PM – 06:00 AM): Optimal transit window. No Delhi Traffic Police restrictions.'
      : '☀️ Daytime Hours: Heavy dumpers subject to CAQM / Traffic Police highway restrictions. Off-peak window: 11:00 PM – 06:00 AM.',
  };
}

/**
 * Resolves or builds a live Yard Gate Queue Status
 */
export function resolveGateQueueStatus(overrides?: Partial<YardGateQueueStatus> & { waitingTrucks?: number }): YardGateQueueStatus {
  const status: GateStatusType = overrides?.status || 'clear';
  const preset = GATE_STATUS_PRESETS[status] || GATE_STATUS_PRESETS.clear;

  const trucksWaiting = overrides?.trucksWaiting !== undefined
    ? overrides.trucksWaiting
    : overrides?.waitingTrucks !== undefined
    ? overrides.waitingTrucks
    : preset.trucks;
  const estimatedWaitMinutes = overrides?.estimatedWaitMinutes !== undefined ? overrides.estimatedWaitMinutes : preset.waitMin;

  let dynamicLabel = preset.label;
  if (trucksWaiting === 0) {
    dynamicLabel = 'Gate Status: Clear (0 trucks waiting)';
  } else {
    dynamicLabel = `Gate Status: ${status === 'congested' ? 'High Queue' : 'Busy'} (${trucksWaiting} trucks in line, ~${estimatedWaitMinutes} min wait)`;
  }

  return {
    status,
    trucksWaiting,
    waitingTrucks: trucksWaiting,
    estimatedWaitMinutes,
    label: overrides?.label || dynamicLabel,
    badgeEmoji: preset.emoji,
    advice: overrides?.advice || preset.advice,
    updatedAt: overrides?.updatedAt || new Date().toISOString(),
  };
}
