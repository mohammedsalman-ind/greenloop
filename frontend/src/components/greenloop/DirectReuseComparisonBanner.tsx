import React, { useState } from "react";
import {
  calculateDirectReuseEconomicValue,
} from "@/utils/reuseTiers";

interface DirectReuseComparisonBannerProps {
  materialType?: string;
  materialName?: string;
  quantityT?: number;
  pricePerT?: number;
  className?: string;
}

export const DirectReuseComparisonBanner: React.FC<DirectReuseComparisonBannerProps> = ({
  materialType = "steel",
  materialName = "Structural I-Beams",
  quantityT = 20,
  pricePerT,
  className = "",
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const econ = calculateDirectReuseEconomicValue({
    materialType,
    materialName,
    quantityT,
    actualRatePerT: pricePerT,
  });

  const isCatA = econ.tier === "category_a_direct_reuse";

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-all shadow-xs ${
        isCatA
          ? "border-emerald-300 bg-white dark:border-emerald-800/80 dark:bg-[#122218]"
          : "border-gray-200 bg-white dark:border-steel-800 dark:bg-[#15231a]"
      } ${className}`}
    >
      {/* Top Banner Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b ${
          isCatA
            ? "bg-emerald-50/80 border-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-900/40"
            : "bg-gray-50 border-gray-100 dark:bg-steel-800/50 dark:border-steel-700/50"
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs shadow-2xs">
            {econ.tierInfo.badgeEmoji}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                GreenLoop Superpower: Direct Reuse vs. Downcycling
              </h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Moat vs TraceWaste360
              </span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Why crushing structural steel and glass into road filler destroys massive capital.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-xs font-bold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 transition underline underline-offset-2"
        >
          {isExpanded ? "Hide Comparison ▲" : "Inspect Economic Comparison ▼"}
        </button>
      </div>

      {/* Slogan & Core Metric Spotlight */}
      <div className="p-4 sm:p-5">
        <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 via-white to-emerald-50/30 p-3.5 dark:border-emerald-900/60 dark:from-emerald-950/30 dark:via-transparent dark:to-emerald-950/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                Official Category Slogan
              </span>
              <p className="font-archivo text-sm sm:text-base font-extrabold text-[#123620] dark:text-emerald-300 mt-0.5">
                “{econ.tierInfo.slogan}”
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                {econ.downcyclingComparisonMessage}
              </p>
            </div>

            {isCatA && (
              <div className="sm:text-right shrink-0 border-t sm:border-t-0 sm:border-l border-emerald-200 sm:pl-4 pt-2 sm:pt-0 dark:border-emerald-800">
                <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-gray-400 block">
                  Value Retained Above Downcycling
                </span>
                <span className="font-archivo text-lg sm:text-xl font-black text-emerald-700 dark:text-emerald-300">
                  +₹{econ.valueRetainedAboveDowncyclingRupees.toLocaleString("en-IN")}
                </span>
                <p className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-400">
                  {econ.valueRetentionPercentage}% of New Virgin Price
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Deep-Dive Comparison */}
        {isExpanded && (
          <div className="mt-4 pt-4 border-t border-gray-100 dark:border-steel-800 grid gap-3 sm:grid-cols-2 text-xs">
            {/* Column 1: GreenLoop Category A Direct Reuse */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-archivo font-bold text-emerald-950 dark:text-emerald-200">
                  1. GreenLoop Direct Reuse (Category A)
                </span>
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  RECOMMENDED
                </span>
              </div>
              <ul className="space-y-1.5 text-gray-700 dark:text-gray-300 text-[11.5px]">
                <li className="flex items-start gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span><strong>Asset Valuation:</strong> Realizes 60%–75% of virgin market price (₹{econ.directReuseTotalRupees.toLocaleString("en-IN")} total).</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span><strong>Processing:</strong> Zero crushing or remelting. Cleaned, inspected, and shipped directly to the next job site.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span><strong>Embodied Carbon:</strong> Preserves 100% of manufacturing energy (avoids blast furnace CO2 emissions).</span>
                </li>
              </ul>
            </div>

            {/* Column 2: Competitor TraceWaste360 Downcycling */}
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5 dark:border-red-900/60 dark:bg-red-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-archivo font-bold text-red-950 dark:text-red-200">
                  2. TraceWaste360 Downcycling (Category B)
                </span>
                <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  VALUE DESTRUCTION
                </span>
              </div>
              <ul className="space-y-1.5 text-gray-700 dark:text-gray-300 text-[11.5px]">
                <li className="flex items-start gap-1.5">
                  <span className="text-red-600 font-bold">✕</span>
                  <span><strong>Asset Valuation:</strong> Demoted to scrap commodity rate (₹{econ.downcyclingScrapTotalRupees.toLocaleString("en-IN")}), destroying up to 75% of capital.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-red-600 font-bold">✕</span>
                  <span><strong>Processing:</strong> Shreddder / jaw crusher pulverizes beams into aggregate filler or scrap melt.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-red-600 font-bold">✕</span>
                  <span><strong>Embodied Carbon:</strong> Structural geometry and high-tensile rolling energy are completely wiped out.</span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DirectReuseComparisonBanner;

