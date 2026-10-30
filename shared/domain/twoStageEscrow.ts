/**
 * Two-Stage Escrow & Gate Unloading Inspection Engine (Indian Ground Truth)
 *
 * Real-world Indian Salvage Problem: "The Bait & Switch"
 * - In Indian scrap and salvage markets, the #1 fear of buyers is quality cheating:
 *   - The seller displays pristine, straight 16mm TMT rebar on top (first 1 foot).
 *   - The bottom 8 tonnes is rusted 6mm twisted wire coils, broken concrete, or wet mud to pump weighbridge tonnage.
 * - Solution: Two-Stage Escrow Release:
 *   - Milestone A (30% Released): When gross/tare weight is verified on the Dharam Kanta slip.
 *     Covers transit mobilization and haulier expenses.
 *   - Milestone B (70% Held): Released ONLY after the truck dumps the load and the yard supervisor
 *     inspects sub-surface quality: [ ✓ Quality Matches Listing ].
 *   - Contamination / Fraud Penalty: If sub-surface mud or inferior scrap is detected, supervisor
 *     snaps 1 photo and auto-deducts a penalty or freezes the 70% in dispute before the truck leaves.
 */

export interface TwoStageEscrowBreakdown {
  totalAmount: number;
  milestoneAAmount: number; // 30% on weighbridge slip
  milestoneBAmount: number; // 70% on tipping inspection
  milestoneAPercent: number;
  milestoneBPercent: number;
}

export function calculateTwoStageEscrow(totalAmount: number): TwoStageEscrowBreakdown {
  const total = Math.max(0, Math.round(totalAmount));
  const milestoneA = Math.round(total * 0.30);
  const milestoneB = total - milestoneA;

  return {
    totalAmount: total,
    milestoneAAmount: milestoneA,
    milestoneBAmount: milestoneB,
    milestoneAPercent: 30,
    milestoneBPercent: 70,
  };
}

export interface ContaminationPenaltyResult {
  penaltyPct: number;
  penaltyAmount: number;
  refundToBuyer: number;
  releasedToSeller: number;
  remainingHeldAmount: number;
  isFullRejection: boolean;
  notes: string;
}

/**
 * Calculates financial adjustment when contamination or bait-and-switch is detected
 * during gate tipping inspection.
 */
export function calculateContaminationPenalty(
  milestoneBAmount: number,
  penaltyPct: number,
  reason: string = "Sub-surface contamination detected upon tipping"
): ContaminationPenaltyResult {
  const validPct = Math.min(100, Math.max(0, Number(penaltyPct) || 0));
  const penaltyAmount = Math.round(milestoneBAmount * (validPct / 100));
  const releasedToSeller = milestoneBAmount - penaltyAmount;
  const isFullRejection = validPct >= 100;

  return {
    penaltyPct: validPct,
    penaltyAmount,
    refundToBuyer: penaltyAmount,
    releasedToSeller: isFullRejection ? 0 : releasedToSeller,
    remainingHeldAmount: isFullRejection ? milestoneBAmount : 0,
    isFullRejection,
    notes: `${reason} (${validPct}% deduction applied to Gate Unloading Escrow)`,
  };
}

export const CONTAMINATION_PRESETS = [
  {
    id: "minor_moisture_mud",
    label: "Wet Mud / Slag Sediment",
    penaltyPct: 15,
    description: "Excess moisture or base mud slurry mixed in to inflate weighbridge tonnage.",
  },
  {
    id: "mixed_debris",
    label: "Mixed Demolition Rubble",
    penaltyPct: 30,
    description: "Sub-surface contains broken bricks, mortar chunks, or unseparated plaster.",
  },
  {
    id: "severe_inferior_grade",
    label: "Severe Bait & Switch (Inferior Grade)",
    penaltyPct: 50,
    description: "Top layer was structural Grade A; bottom 70% is heavily rusted, twisted wire scrap.",
  },
  {
    id: "full_rejection",
    label: "Complete Fraud (Full Rejection)",
    penaltyPct: 100,
    description: "Completely unusable material or wrong consignment. Truck detained at gate.",
  },
];

