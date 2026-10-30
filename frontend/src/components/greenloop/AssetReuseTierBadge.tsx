import React from "react";
import {
  classifyAssetReuseCategory,
  type AssetReuseTier,
  type AssetReuseTierInfo,
} from "@/utils/reuseTiers";

interface AssetReuseTierBadgeProps {
  material?: {
    type?: string;
    name?: string;
    condition?: string;
    specifications?: Record<string, string>;
    specificationBadges?: string[];
    grade?: string;
    reusable?: boolean;
    dimensions?: string;
  };
  tier?: AssetReuseTier;
  compact?: boolean;
  showSlogan?: boolean;
  showValueBenchmark?: boolean;
  className?: string;
}

export const AssetReuseTierBadge: React.FC<AssetReuseTierBadgeProps> = ({
  material,
  tier,
  compact = false,
  showSlogan = false,
  showValueBenchmark = false,
  className = "",
}) => {
  const info: AssetReuseTierInfo = tier
    ? classifyAssetReuseCategory({ type: tier === "category_a_direct_reuse" ? "steel" : "concrete" })
    : classifyAssetReuseCategory(material || {});

  const isCatA = info.tier === "category_a_direct_reuse";

  if (compact) {
    return (
      <span
        title={info.slogan}
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold tracking-tight transition-colors shadow-2xs ${
          isCatA
            ? "border border-emerald-500/30 bg-emerald-100/90 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/80 dark:text-emerald-200"
            : "border border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
        } ${className}`}
      >
        <span>{info.badgeEmoji}</span>
        <span>{isCatA ? "Cat A: Direct Reuse" : "Cat B: Recycled Aggregate"}</span>
      </span>
    );
  }

  return (
    <div
      className={`rounded-xl border p-3 transition-all ${
        isCatA
          ? "border-emerald-300/80 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-white dark:border-emerald-800/70 dark:from-emerald-950/40 dark:via-emerald-950/20 dark:to-transparent"
          : "border-slate-200 bg-gradient-to-r from-slate-50 via-gray-50/60 to-white dark:border-slate-800 dark:from-slate-900/40 dark:via-slate-900/20 dark:to-transparent"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-white shadow-2xs dark:bg-black/40 text-base">
            {info.badgeEmoji}
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                {info.name}
              </span>
              <span
                className={`rounded px-1.5 py-0.2 text-[9px] font-bold tracking-wider ${
                  isCatA
                    ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black"
                    : "bg-slate-700 text-white dark:bg-slate-600"
                }`}
              >
                {isCatA ? "HIGH VALUE (60–75% VIRGIN)" : "BULK SCRAP COMMODITY"}
              </span>
            </div>
            {showSlogan && (
              <p
                className={`text-[11px] font-semibold mt-0.5 ${
                  isCatA
                    ? "text-emerald-800 dark:text-emerald-300"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                “{info.slogan}”
              </p>
            )}
          </div>
        </div>

        {showValueBenchmark && (
          <div className="text-right shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block">
              Value Benchmark
            </span>
            <span
              className={`font-archivo text-xs sm:text-sm font-bold ${
                isCatA ? "text-emerald-700 dark:text-emerald-300" : "text-slate-700 dark:text-slate-300"
              }`}
            >
              {info.valueBenchmark}
            </span>
          </div>
        )}
      </div>

      {!showSlogan && (
        <p className="mt-1.5 text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
          {info.description}
        </p>
      )}
    </div>
  );
};

export default AssetReuseTierBadge;

