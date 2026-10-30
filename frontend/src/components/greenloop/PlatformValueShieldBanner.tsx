import React, { useState } from "react";
import {
  generatePlatformMoat,
  detectPlatformLeakage,
  type PlatformMoatRecord,
} from "@/utils/platformMoat";
import { PlatformValueShieldModal } from "./PlatformValueShieldModal";

interface PlatformValueShieldBannerProps {
  bookingId?: string;
  totalOrderValue?: number;
  materialType?: string;
  materialName?: string;
  tonnes?: number;
  currentMessageInput?: string;
}

export const PlatformValueShieldBanner: React.FC<PlatformValueShieldBannerProps> = ({
  bookingId = "BK-4482",
  totalOrderValue = 50000,
  materialType = "steel",
  materialName = "16mm TMT Structural Rebar",
  tonnes = 10,
  currentMessageInput = "",
}) => {
  const [showModal, setShowModal] = useState(false);
  const [dismissedLeakAlert, setDismissedLeakAlert] = useState(false);

  const moatRecord: PlatformMoatRecord = generatePlatformMoat({
    bookingId,
    totalOrderValue,
    materialType,
    materialName,
    quantityTonnes: tonnes,
  });

  const leakageDetection = detectPlatformLeakage(currentMessageInput);

  return (
    <>
      {/* 1. Real-time Leakage Detection Alert (Triggers when user types phone or cash bypass) */}
      {leakageDetection.hasLeakageIntent && !dismissedLeakAlert && (
        <div className="mb-2 rounded-xl border border-amber-400 bg-amber-50 p-2.5 sm:p-3 text-xs shadow-xs dark:border-amber-700/80 dark:bg-amber-950/40 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <span className="text-base shrink-0">⚠️</span>
              <div>
                <strong className="text-amber-950 dark:text-amber-200 block font-bold">
                  Platform Disintermediation Warning
                </strong>
                <p className="text-amber-900/90 dark:text-amber-300 mt-0.5 leading-snug">
                  {leakageDetection.advisoryMessage}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(true)}
                    className="rounded-lg bg-amber-900 text-white hover:bg-amber-950 px-2.5 py-1 text-[11px] font-bold shadow-2xs transition dark:bg-amber-600 dark:hover:bg-amber-500"
                  >
                    Compare: GreenLoop 2% vs Cash Deal →
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedLeakAlert(true)}
                    className="text-[11px] text-amber-800 underline dark:text-amber-300"
                  >
                    I understand the risks
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedLeakAlert(true)}
              className="text-amber-700 hover:text-amber-900 dark:text-amber-400 p-1"
              aria-label="Dismiss alert"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* 2. Permanent Value Shield Ribbon Badge (Tells users WHY they stay on GreenLoop) */}
      <div className="mb-2 rounded-xl border border-emerald-500/20 bg-emerald-50/60 p-2 sm:p-2.5 text-xs dark:border-emerald-800/40 dark:bg-emerald-950/20 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex size-5 items-center justify-center rounded-md bg-[#123e25] text-white text-[10px] font-extrabold dark:bg-emerald-600">
              🛡️
            </span>
            <span className="font-bold text-[#123e25] dark:text-emerald-300 text-[11px] sm:text-xs">
              Protected by GreenLoop 2% Shield:
            </span>

            {/* Moat 1: Insurance */}
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
              <span>🚚</span>
              <span>₹{(totalOrderValue / 100000).toFixed(1)}L Cargo Insured (Digit)</span>
            </span>

            {/* Moat 2: ESG Building Certificate */}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200">
              <span>📜</span>
              <span>MCD Building Permit OC Clearance</span>
            </span>

            {/* Moat 3: Escrow */}
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              <span>🔒</span>
              <span>100% Escrow Payout Guarantee</span>
            </span>
          </div>

          <button
            type="button"
            id="view-platform-shield-btn"
            onClick={() => setShowModal(true)}
            className="rounded-lg border border-emerald-600/30 bg-white hover:bg-emerald-50 text-emerald-800 px-2.5 py-1 text-[11px] font-bold shadow-2xs transition dark:border-emerald-700 dark:bg-steel-800 dark:text-emerald-300 dark:hover:bg-steel-700 cursor-pointer ms-auto"
          >
            Why 2% Beats Cash Deals ▾
          </button>
        </div>
      </div>

      {/* Pop-up Deep-Dive Modal */}
      <PlatformValueShieldModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        moatRecord={moatRecord}
      />
    </>
  );
};

