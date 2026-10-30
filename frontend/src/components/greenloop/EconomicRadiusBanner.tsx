import React from "react";
import {
  getEconomicViabilityRule,
  evaluateEconomicViability,
  type EconomicViabilityEvaluation,
} from "@/utils/economicRadius";

interface EconomicRadiusBannerProps {
  materialType?: string;
  userLocation?: string;
  enforceFilter?: boolean;
  onToggleEnforceFilter?: (enforce: boolean) => void;
  unviableCount?: number;
  totalCount?: number;
}

export const EconomicRadiusBanner: React.FC<EconomicRadiusBannerProps> = ({
  materialType,
  enforceFilter = true,
  onToggleEnforceFilter,
  unviableCount = 0,
  totalCount = 0,
}) => {
  const rule = getEconomicViabilityRule(materialType);

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 via-white to-gray-50 p-4 shadow-xs dark:border-emerald-800/40 dark:from-emerald-950/20 dark:via-[#16271e] dark:to-steel-900/40 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[#164b2d] text-white text-xs font-bold shadow-2xs dark:bg-emerald-600">
            {rule.badgeEmoji}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                Economic Viability Radius: {rule.categoryLabel}
              </h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Max Cutoff: {rule.recommendedCutoffKm} km
              </span>
            </div>
            <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 leading-snug">
              {rule.dieselCapExplanation}
            </p>
          </div>
        </div>

        {onToggleEnforceFilter && (
          <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
            <button
              type="button"
              id="toggle-economic-radius-btn"
              onClick={() => onToggleEnforceFilter(!enforceFilter)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                enforceFilter
                  ? "bg-[#164b2d] text-white hover:bg-[#123e25] dark:bg-emerald-600 dark:hover:bg-emerald-700"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-steel-700 dark:bg-steel-800 dark:text-gray-200"
              }`}
            >
              <span>{enforceFilter ? "✓ Radius Filter On" : "Show All Distances"}</span>
              <span className="text-[10px] opacity-80">
                (≤ {rule.recommendedCutoffKm} km)
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Warning if unviable candidates exist */}
      {unviableCount > 0 && enforceFilter && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-2">
          <span className="text-sm shrink-0">⚠️</span>
          <div className="flex-1 leading-snug">
            <span>
              <strong>{unviableCount}{totalCount > 0 ? ` of ${totalCount}` : ""} distant site{unviableCount > 1 ? "s" : ""} hidden:</strong> Transporting {materialType || "this material"} beyond {rule.recommendedCutoffKm} km costs more in diesel than buying virgin material locally.{" "}
            </span>
            {onToggleEnforceFilter && (
              <button
                type="button"
                onClick={() => onToggleEnforceFilter(false)}
                className="underline font-bold hover:text-amber-950 cursor-pointer"
              >
                Click to inspect beyond-radius listings anyway
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface EconomicUnviableCardWarningProps {
  distanceKm: number;
  materialType?: string;
  pricePerT?: number;
}

export const EconomicUnviableCardWarning: React.FC<EconomicUnviableCardWarningProps> = ({
  distanceKm,
  materialType,
  pricePerT,
}) => {
  const evaluation: EconomicViabilityEvaluation = evaluateEconomicViability(
    distanceKm,
    materialType,
    pricePerT
  );

  if (evaluation.status === "viable") return null;

  return (
    <div
      className={`rounded-xl border p-2.5 text-[11px] leading-tight flex items-start gap-2 ${
        evaluation.status === "unviable"
          ? "border-red-200 bg-red-50 text-red-950 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
          : "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
      }`}
    >
      <span className="text-sm shrink-0">{evaluation.badge.emoji}</span>
      <div>
        <p className="font-bold">
          {evaluation.status === "unviable"
            ? "Negative Logistics ROI (Beyond Economic Viability Radius)"
            : "Marginal Distance Warning"}
        </p>
        <p className="mt-0.5 opacity-90">{evaluation.warning}</p>
        <p className="mt-1 font-semibold opacity-80">{evaluation.advice}</p>
      </div>
    </div>
  );
};
