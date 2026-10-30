import React, { useMemo } from "react";
import {
  estimateVolumeAndTonnageFromPhoto,
  type PhotoTriageResult,
} from "@/utils/volumeTriageEngine";

interface PhotoVolumeTriageCardProps {
  photoUrl?: string;
  filename?: string;
  materialType?: string;
  onApplyEstimate?: (recommendedT: number, minT: number, maxT: number) => void;
}

export const PhotoVolumeTriageCard: React.FC<PhotoVolumeTriageCardProps> = ({
  photoUrl,
  filename,
  materialType = "concrete",
  onApplyEstimate,
}) => {
  const triage: PhotoTriageResult = useMemo(() => {
    return estimateVolumeAndTonnageFromPhoto(materialType, { filename });
  }, [materialType, filename]);

  return (
    <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-50/70 via-white to-gray-50/50 p-4 shadow-sm dark:border-emerald-500/30 dark:from-emerald-950/20 dark:via-[#16271e] dark:to-steel-900/60">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3 dark:border-emerald-900/40">
        <div className="flex items-center gap-2.5">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Site pile preview"
              className="size-8 rounded-lg object-cover border border-emerald-300/60 shadow-2xs"
            />
          ) : (
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#164b2d] text-white shadow-2xs">
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
          )}
          <div>
            <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
              AI Triage &amp; Vehicle Sizing
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Ground-truth pile estimation &amp; transport allocation
            </p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-300">
          Indian B2B Ground Truth
        </span>
      </div>

      {/* Main Metric Cards */}
      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Estimated Volume */}
        <div className="rounded-xl border border-gray-200/80 bg-white p-3 shadow-2xs dark:border-steel-800 dark:bg-[#132219]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">
            Estimated Volume
          </span>
          <p className="mt-1 font-archivo text-base sm:text-lg font-bold text-gray-900 dark:text-white">
            ~{triage.volumeM3Min} – {triage.volumeM3Max} m³
          </p>
          <span className="text-[10px] text-gray-500 dark:text-gray-400">
            Visual pile geometry
          </span>
        </div>

        {/* Estimated Tonnage */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 shadow-2xs dark:border-emerald-800/60 dark:bg-emerald-950/30">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            Estimated Weight
          </span>
          <p className="mt-1 font-archivo text-base sm:text-lg font-bold text-[#164b2d] dark:text-emerald-400">
            ~{triage.tonnageMin} – {triage.tonnageMax} Tonnes
          </p>
          <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
            {triage.bulkDensityRange}
          </span>
        </div>

        {/* Recommended Transport */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 shadow-2xs dark:border-amber-800/60 dark:bg-amber-950/30">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Recommended Transport
          </span>
          <p className="mt-1 font-archivo text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200 leading-tight">
            {triage.primaryTransport}
          </p>
          <span className="text-[10px] text-amber-800/70 dark:text-amber-300/70">
            or {triage.alternativeTransport}
          </span>
        </div>
      </div>

      {/* Ground Truth Safety Note */}
      <div className="mt-3 flex items-start gap-2 rounded-xl bg-gray-50 p-2.5 text-[11px] text-gray-600 border border-gray-200/60 dark:bg-steel-900/50 dark:border-steel-800 dark:text-gray-300">
        <span className="shrink-0 text-sm">⚖️</span>
        <div>
          <strong className="font-semibold text-gray-800 dark:text-gray-200">
            Safe AI Usage Policy:
          </strong>{" "}
          Computer Vision alone cannot detect internal void ratios or moisture content.
          This estimate is for vehicle dispatch and fair advance pricing.{" "}
          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
            Final payment is strictly settled on the Dharam Kanta (weighbridge) ticket.
          </span>
        </div>
      </div>

      {/* Action to Apply */}
      {onApplyEstimate && (
        <div className="mt-3 flex items-center justify-between gap-3 pt-2">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Use AI estimate to fill quantity &amp; range:
          </span>
          <button
            type="button"
            onClick={() => onApplyEstimate(triage.recommendedQuantityT, triage.tonnageMin, triage.tonnageMax)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#164b2d] hover:bg-[#123e25] text-white px-3.5 py-1.5 font-bold text-xs shadow-sm transition dark:bg-[#1e5836] dark:hover:bg-[#266e44] cursor-pointer"
          >
            <span>⚡ Apply ~{triage.recommendedQuantityT}t to Listing</span>
          </button>
        </div>
      )}
    </div>
  );
};
