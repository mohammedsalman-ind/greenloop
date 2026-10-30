import React from "react";
import {
  evaluateEconomicViability,
  getEconomicViabilityRule,
  type EconomicViabilityEvaluation,
} from "@/utils/economicRadius";

interface EconomicViabilityBadgeProps {
  materialType?: string;
  distanceKm?: number;
  pricePerT?: number;
  compact?: boolean;
}

export const EconomicViabilityBadge: React.FC<EconomicViabilityBadgeProps> = ({
  materialType,
  distanceKm,
  pricePerT,
  compact = false,
}) => {
  if (distanceKm === undefined) {
    const rule = getEconomicViabilityRule(materialType);
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
        title={rule.dieselCapExplanation}
      >
        <span>{rule.badgeEmoji}</span>
        <span>
          Viable Radius: ≤ {rule.recommendedCutoffKm} km
          {rule.category === "nationwide" ? " (All-India)" : ""}
        </span>
      </span>
    );
  }

  const evaluation: EconomicViabilityEvaluation = evaluateEconomicViability(
    distanceKm,
    materialType,
    pricePerT
  );

  const colorStyles = {
    emerald:
      "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    blue:
      "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    amber:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    red:
      "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  }[evaluation.badge.color];

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${colorStyles}`}
        title={evaluation.advice}
      >
        <span>{evaluation.badge.emoji}</span>
        <span>{evaluation.badge.label}</span>
      </span>
    );
  }

  return (
    <div className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold border ${colorStyles}`}>
      <span className="text-sm">{evaluation.badge.emoji}</span>
      <div>
        <span className="font-bold">{evaluation.badge.label}</span>
        {evaluation.freightValueRatioPct > 0 && (
          <span className="text-[10px] opacity-75 ms-1.5">
            (Diesel freight ~{evaluation.freightValueRatioPct}% of value)
          </span>
        )}
      </div>
    </div>
  );
};

